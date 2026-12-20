"""Integrasi Gemini untuk merapikan jawaban template tanpa mengubah fakta."""

import logging
import os
import re
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as BatasWaktu

from dotenv import load_dotenv

load_dotenv()
logger = logging.getLogger("chatbot.llm")
LLM_TIMEOUT = float(os.getenv("LLM_TIMEOUT", "8"))
LLM_SDK_TIMEOUT_MS = 10000

SALAM_LLM = (
    "halo",
    "hai",
    "selamat pagi",
    "selamat siang",
    "selamat sore",
    "selamat malam",
)
FRASA_TAMBAHAN = (
    "ada yang bisa dibantu",
    "ada yang dapat dibantu",
    "ada lagi yang ingin ditanyakan",
    "mau tanya apa lagi",
    "silakan hubungi admin",
)

PENANDA_MAKNA = [
    ("habis", "kosong"),
    ("tidak", "belum", "tak", "bukan", "nggak", "gak"),
    ("hanya", "cuma", "saja"),
]


def _kata(teks):
    return set(re.findall(r"\w+", teks.lower()))


def periksa_hasil_llm(jawaban, hasil, kata_wajib):
    """Return None kalau hasil LLM aman dipakai, kalau tidak return alasan penolakannya."""
    # Tolak salam tambahan jika jawaban asli tidak mengandung salam.
    salam = SALAM_LLM

    asli_lower = jawaban.lower()
    hasil_lower = hasil.lower()

    ada_salam_asli = any(s in asli_lower for s in salam)
    ada_salam_hasil = any(s in hasil_lower for s in salam)

    if not ada_salam_asli and ada_salam_hasil:
        return "salam_tambahan"

    # Tolak penawaran bantuan atau pertanyaan tambahan.
    if any(frasa in hasil_lower for frasa in FRASA_TAMBAHAN):
        if not any(frasa in asli_lower for frasa in FRASA_TAMBAHAN):
            return "informasi_tambahan"
    if not hasil or len(hasil) > 3 * len(jawaban) + 50:
        return "hasil_kosong_atau_terlalu_panjang"
    if set(re.findall(r"\d+", jawaban)) != set(re.findall(r"\d+", hasil)):
        return "angka_berubah"
    hilang = [k for k in kata_wajib if k.lower() not in hasil.lower()]
    if hilang:
        return f"kata_wajib_hilang: {hilang}"
    asli, baru = _kata(jawaban), _kata(hasil)
    for grup in PENANDA_MAKNA:
        if bool(asli & set(grup)) != bool(baru & set(grup)):
            return f"makna_berubah: {grup[0]}"
    return None


_pool = ThreadPoolExecutor(max_workers=4)


_klien = {}


def _ambil_klien():
    """Satu klien dipakai berulang supaya koneksi ke Gemini tidak dibuat ulang di tiap jawaban."""
    from google import genai
    from google.genai import types

    kunci = os.environ["LLM_API_KEY"]
    if kunci not in _klien:
        _klien.clear()
        _klien[kunci] = genai.Client(
            api_key=kunci, http_options=types.HttpOptions(timeout=LLM_SDK_TIMEOUT_MS)
        )  # batas waktu HTTP SDK Gemini dalam milidetik
    return _klien[kunci]


def _panggil_gemini(prompt):
    client = _ambil_klien()
    respons = client.models.generate_content(
        model=os.environ["LLM_MODEL"], contents=prompt
    )
    return " ".join((respons.text or "").split())


def rapikan_llm(jawaban, kata_wajib, ada_salam=False):
    """LLM hanya merapikan bahasa. Return (teks, alasan_fallback).
    alasan_fallback None berarti hasil LLM dipakai, selain itu teks adalah template asli.
    Panggilan dijalankan di thread supaya kita bisa berhenti menunggu setelah LLM_TIMEOUT detik.
    """
    if ada_salam:
        aturan_salam = "Jawaban sudah diawali salam, pertahankan satu kali saja dan jangan menambah salam lain."
    else:
        aturan_salam = "Jangan menambah salam pembuka seperti halo atau hai karena percakapan sudah berjalan."
    prompt = (
        "Tugasmu hanya menyunting gaya bahasa jawaban chatbot toko baju "
        "agar terdengar alami, ramah, dan singkat dalam bahasa Indonesia. "
        "Pertahankan seluruh informasi dari jawaban asli.\n\n"
        "ATURAN WAJIB:\n"
        "1. Jangan mengubah angka atau jumlah stok.\n"
        "2. Jangan mengubah nama produk, ukuran, warna, model, atau bahan.\n"
        "3. Jangan mengubah status tersedia, habis, kosong, tidak tersedia, "
        "atau belum tersedia.\n"
        "4. Jangan menghapus atau mengubah makna kata tidak, belum, dan hanya, "
        "dan jangan menambahkan kata hanya, cuma, atau saja yang tidak ada pada jawaban asli.\n"
        "5. Jangan menambahkan informasi yang tidak ada pada jawaban asli.\n"
        "6. Jangan menambahkan pertanyaan, penawaran bantuan, atau promosi.\n"
        "7. Jangan mengubah jawaban menjadi lebih panjang dari yang diperlukan.\n"
        "8. Keluarkan hanya hasil penyuntingan, tanpa penjelasan tambahan.\n\n"
        f"{aturan_salam}\n\n"
        f"Jawaban asli: {jawaban}"
    )
    try:
        hasil = _pool.submit(_panggil_gemini, prompt).result(timeout=LLM_TIMEOUT)
    except KeyError as err:
        logger.warning("LLM tidak dipakai, %s belum diatur di .env", err)
        return jawaban, f"env_belum_diatur: {err}"
    except BatasWaktu:
        logger.warning(
            "LLM belum menjawab setelah %s detik, pakai template", LLM_TIMEOUT
        )
        return jawaban, "llm_timeout"
    except Exception as err:
        logger.warning("LLM gagal (%s), pakai template: %s", type(err).__name__, err)
        return jawaban, f"llm_error: {type(err).__name__}"
    alasan = periksa_hasil_llm(jawaban, hasil, kata_wajib)
    if alasan:
        logger.warning("Hasil LLM ditolak (%s), pakai template", alasan)
        return jawaban, alasan
    return hasil, None
