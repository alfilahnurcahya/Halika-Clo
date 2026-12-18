"""Chatbot Halika.Clo.

Alur: minta intent ke API model, cari produk yang disebut pelanggan, lalu susun jawaban
dari data produk. LLM hanya merapikan bahasa jawaban, dan selalu ada jawaban cadangan
dari template. Fungsi yang dipanggil backend: chatbot(pesan), hasilnya dict.

Coba lokal:  python chatbot.py --tes   atau   python chatbot.py
"""
import json
import logging
import os
import re
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as BatasWaktu

from dotenv import load_dotenv

from ekstraksi import ekstrak as _ekstrak
from ekstraksi import kata_warna, kunci_keluarga, muat_produk_csv, nama_dasar

load_dotenv()
logger = logging.getLogger("chatbot")

MODEL_API_URL = os.getenv("MODEL_API_URL")                      
MODEL_API_TIMEOUT = float(os.getenv("MODEL_API_TIMEOUT", "5"))  # dalam detik
LLM_TIMEOUT = float(os.getenv("LLM_TIMEOUT", "8"))              # dalam detik, batas waktu chatbot menunggu hasil Gemini
LLM_SDK_TIMEOUT_MS = 10000                                      # dalam milidetik, API Gemini menolak batas
DATA_PRODUK = os.getenv("DATA_PRODUK", "produk_bersih.csv")     # jangan di-commit

# ambang keyakinan: dibaca dari config.py dari model-service
try:
    from config import AMBANG_CONFIDENCE as BATAS_KEYAKINAN
except ImportError:
    BATAS_KEYAKINAN = float(os.getenv("AMBANG_CONFIDENCE", "0.35"))
# aturan tanpa_penanda hanya dipakai bila keyakinan model di bawah angka ini. Kosong = selalu dipakai.
_batas = os.getenv("TANPA_PENANDA_MAKS_CONFIDENCE")
TANPA_PENANDA_MAKS_CONFIDENCE = float(_batas) if _batas else None

# sama dengan kolom label di dataset (bukan "di_luar_konteks")
INTENT_VALID = {"tanya_stok", "tanya_ukuran", "tanya_warna_bahan", "luar_konteks"}

# isian model yang tidak berarti bagi pelanggan (pengisi data dummy), tidak disebut di jawaban
MODEL_DUMMY = {"basic"}
# salam hanya untuk pesan pertama di satu ruang obrolan
SALAM_PEMBUKA = "Halo kak! "

PESAN_KOSONG = "Pesan tidak boleh kosong."
PESAN_LAYANAN_ERROR = "Maaf kak, layanan sedang bermasalah. Coba lagi sebentar ya, atau tanya langsung ke admin."
PESAN_KLARIFIKASI = "Maaf kak, bisa dijelaskan lagi pertanyaannya?"


def ambil_produk():
    """Satu-satunya tempat data produk dibaca. Sekarang dari CSV untuk uji lokal.
    Nanti diganti query PostgreSQL di setiap request, bentuk dict-nya tetap sama."""
    if not os.path.exists(DATA_PRODUK):
        raise FileNotFoundError(f"{DATA_PRODUK} tidak ditemukan. Atur DATA_PRODUK di .env")
    return muat_produk_csv(DATA_PRODUK)


def ekstrak(pesan, produk=None):
    return _ekstrak(pesan, produk if produk is not None else ambil_produk())


# intent dari API model

class ModelTidakTersedia(Exception):
    pass


def prediksi_intent(pesan):
    """Return (intent, keyakinan). Kalau API mati, timeout, atau formatnya salah -> ModelTidakTersedia."""
    if not MODEL_API_URL:
        raise ModelTidakTersedia("MODEL_API_URL belum diatur di .env")
    req = urllib.request.Request(
        MODEL_API_URL.rstrip("/") + "/predict",
        data=json.dumps({"text": pesan}).encode("utf-8"),
        headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=MODEL_API_TIMEOUT) as r:
            data = json.load(r)
        intent = data["intent"]
        keyakinan = float(data["confidence"])
        if intent not in INTENT_VALID or not 0 <= keyakinan <= 1:
            raise ValueError(f"respons tidak valid: {data}")
    except Exception as err:
        raise ModelTidakTersedia(f"API model gagal: {err}") from None
    return intent, keyakinan


# pola kata untuk pertanyaan di luar konteks

RE_DETAIL_UKURAN = re.compile(r"\b(cm|kg|bb|tb|lingkar|panjang|lebar|muat|kebesaran|kekecilan|"
                              r"kepanjangan|jumbo|anak|badan|tinggi)\b")
RE_SIFAT_KAIN = re.compile(r"\b(adem|tebal|tebel|tipis|nerawang|tembus|gerah|kusut|melar|lembut|panas)\b")
RE_TANYA_BAHAN = re.compile(r"\b(bahan|kain)\b")
RE_RESTOCK = re.compile(r"\b(restock|kapan)\b")
RE_ADMIN = re.compile(
    r"\b(ongkir|cod|diskon|retur|tukar|resi|kirim|bayar|pembayaran|alamat|toko|nego|reseller|"
    r"dropship|pesan|order|pesanan|komplain|keluhan|kecewa|rusak|cacat)\b"
    r"|\b(ig|instagram|tiktok)\s+nya\b"
    r"|\b(jam (buka|tutup|operasional)|buka jam|tutup jam|(buka|tutup) sampai jam)\b")
RE_HARGA = re.compile(r"\b(harga|berapaan|price list|pricelist|rb|ribu|duit|promo|satuan)\b")
# kalimat yang juga menanyakan stok/ukuran/warna/bahan tidak dianggap pertanyaan harga
RE_TANYA_PRODUK = re.compile(r"\b(stok|ready|tersedia|sisa|habis|kosong|ukuran|size|warna|bahan|kain|muat)\b")

# sapaan dihitung kalau ada di awal kalimat ('malam kak'), bukan di tengah ('skor bola tadi malam')
SALAM_KUAT = {"halo", "hallo", "hai", "hi", "permisi", "assalamualaikum", "selamat"}
SALAM_WAKTU = {"pagi", "siang", "sore", "malam"}
UCAPAN = {"oke", "ok", "sip", "noted", "siap", "baik", "mantap"}
PANGGILAN = {"kak", "kakak", "admin", "p", "ka"}
# kata yang menandakan pertanyaan harga itu tentang toko ini ('harganya berapa kak'), bukan 'harga emas'
KATA_RUJUKAN_TOKO = {"kak", "min", "admin", "baju", "produk", "barang"}


def _sapaan(kata):
    if not kata:
        return False
    awal = kata[0]
    if awal in SALAM_KUAT:
        return len(kata) <= 8
    if awal in SALAM_WAKTU:
        return len(kata) <= 3 or (kata[1] in PANGGILAN and len(kata) <= 8)
    if awal in UCAPAN:
        return len(kata) <= 4
    return False


def subtipe_luar_konteks(e):
    """sapaan, toko_tak_didukung, off_topic, atau tidak_jelas (sama dengan kolom subtipe di dataset)."""
    t = e["teks"]
    kata = t.split()
    if "terima kasih" in t:
        return "sapaan"
    # urusan toko: kata kunci toko/kirim/bayar, menyebut produk, atau kata harga + kata rujukan toko
    if RE_ADMIN.search(t) or e["grup"] or (RE_HARGA.search(t) and set(kata) & KATA_RUJUKAN_TOKO):
        return "toko_tak_didukung"
    if _sapaan(kata) or (kata and set(kata) <= PANGGILAN):
        return "sapaan"
    if len(kata) <= 1:
        return "tidak_jelas"
    return "off_topic"


# Kata penanda tiap intent produk. Kalau pelanggan tidak menyebut produk, ukuran, atau warna, dan tidak ada penanda dari intent mana pun, kalimat itu dianggap di luar konteks. 
# Model kadang yakin tapi salah untuk pertanyaan umum ("skor bola semalam berapa" ditebak tanya_ukuran).
# Kalau ada penanda dari intent lain, kalimat dibiarkan supaya batas keyakinan yang menentukan.
CUE_INTENT = {
    "tanya_stok": re.compile(
        r"\b(stok|ready|tersedia|sisa|habis|kosong|ada|masih|restock|kapan|tinggal|bisa|order|pesan|po)\b"),
    "tanya_ukuran": re.compile(
        r"\b(ukuran|size|muat|cm|kg|bb|tb|lingkar|panjang|lebar|kebesaran|kekecilan|kepanjangan|jumbo|"
        r"badan|tinggi|longgar|ngepas|pas|besar|kecil|sempit|all|fit)\b|\bmelar"),
    "tanya_warna_bahan": re.compile(
        r"\b(warna|bahan|kain|motif|model|katun|adem|tebal|tebel|tipis|nerawang|tembus|gerah|lembut|panas|"
        r"jenis|material)\b|\b(kusut|molor|cuci|luntur|susut|pudar|melar)\w*"),
}


RE_BERAPA = re.compile(r"\bberapa\b")


def koreksi_intent(intent, e, confidence=None):
    """Aturan pengaman di atas hasil model, berlaku apa pun tebakan modelnya.
    Return (intent, alasan): alasan harga, layanan_toko, atau tanpa_penanda kalau aturan
    menetapkan luar_konteks, selain itu None dan intent dari model dipakai."""
    t = e["teks"]
    ada_penanda = any(cue.search(t) for cue in CUE_INTENT.values())
    # harga ada di katalog, jadi pertanyaan harga dijawab sebagai luar konteks
    if RE_HARGA.search(t) and not RE_TANYA_PRODUK.search(t):
        return "luar_konteks", "harga"
    if RE_BERAPA.search(t) and e["grup"] and not ada_penanda and not RE_TANYA_PRODUK.search(t):
        return "luar_konteks", "harga"  # 'rok kaktus brp'
    # urusan toko (cod, ongkir, dst.) tanpa menyebut produk
    if RE_ADMIN.search(t) and not e["grup"]:
        return "luar_konteks", "layanan_toko"
    # tidak ada produk, ukuran, warna, maupun kata penanda produk
    if not (e["grup"] or e["ukuran"] or e["warna"]) and not ada_penanda:
        if TANPA_PENANDA_MAKS_CONFIDENCE is None or confidence is None or confidence < TANPA_PENANDA_MAKS_CONFIDENCE:
            return "luar_konteks", "tanpa_penanda"
    return intent, None


# jawaban dari template

def _satu_nama_dasar(k):
    """True kalau semua varian di grup k berasal dari satu produk induk (hanya beda warna)."""
    return len({kunci_keluarga(p) for p in k}) == 1


def rekomendasi(p, produk, n=2):
    sisa = [q for q in produk if q["id"] != p["id"] and q["stok"] > 0]
    sejenis = [q for q in sisa if q["jenis"] == p["jenis"]]
    return [q["nama"] for q in (sejenis or sisa)[:n]]


def _sisa_keluarga(p, produk):
    """Varian lain dari produk yang sama yang stoknya masih ada."""
    return [q for q in produk if q["id"] != p["id"] and kunci_keluarga(q) == kunci_keluarga(p) and q["stok"] > 0]


def _sebut_warna(daftar, maks=4):
    warna = [q["warna"] for q in daftar if q["warna"]]
    if len(warna) > maks:
        return ", ".join(warna[:maks]) + f", dan {len(warna) - maks} warna lainnya"
    if len(warna) > 1:
        return ", ".join(warna[:-1]) + " dan " + warna[-1]
    return "".join(warna)


def jawab_luar_konteks(e):
    sub = subtipe_luar_konteks(e)
    if sub == "sapaan":
        if "terima kasih" in e["teks"]:
            return "Sama-sama kak, senang bisa membantu!"
        return "Halo kak! Mau tanya stok, ukuran, warna, atau bahan produk yang mana?"
    if sub == "toko_tak_didukung":
        return ("Untuk hal itu kakak bisa langsung tanya admin Halika.Clo ya. "
                "Aku bisa bantu cek stok, ukuran, warna, dan bahan produk.")
    if sub == "tidak_jelas":
        return "Maaf kak, bisa dijelaskan lagi pertanyaannya?"
    return ("Maaf kak, aku hanya bisa membantu soal produk Halika.Clo "
            "seperti stok, ukuran, warna, dan bahan.")


def minta_produk(e):
    """Tidak ada produk yang dikenali. Daftar produk tidak disebut karena bisa panjang dan berubah."""
    if e["warna"]:
        w = e["warna"][0]
        if w in kata_warna(e["_produk"]):
            return f"Warna {w} untuk produk yang mana ya kak? Sebutkan nama produknya.", []
        return f"Maaf kak, saat ini belum ada produk warna {w}.", []
    return "Produk apa yang ingin kakak tanyakan? Sebutkan nama produknya ya.", []


def klarifikasi(k):
    if _satu_nama_dasar(k) and all(p["warna"] for p in k):
        return f"{nama_dasar(k[0])} yang warna apa kak?"
    jenis = {p["jenis"] for p in k}
    if len(jenis) == 1:
        return f"{jenis.pop()} yang mana ya kak? Boleh sebutkan motif atau warnanya."
    return "Maksud kakak produk yang mana ya? Boleh sebutkan nama lengkap produknya."


def jawab_stok(p, e):
    nama = p["nama"]
    if RE_RESTOCK.search(e["teks"]):
        kondisi = "sedang habis" if p["stok"] == 0 else f"tersisa {p['stok']} pcs"
        return (f"Jadwal restock {nama} belum tercatat, stok saat ini {kondisi}. "
                "Untuk kepastian restock, kakak bisa tanya admin ya."), [nama]
    if p["stok"] == 0:
        sisa = _sisa_keluarga(p, e["_produk"])
        if sisa and p["warna"]:  # warna lain di produk yang sama masih ada
            dasar = nama_dasar(p)
            teks = (f"Mohon maaf kak, {dasar} warna {p['warna']} saat ini sedang kosong. "
                    f"Warna {_sebut_warna(sisa)} masih tersedia ya kak.")
            wajib = [dasar, p["warna"]] + [q["warna"] for q in sisa[:4] if q["warna"]]
            return teks, wajib
        saran = rekomendasi(p, e["_produk"])
        tambahan = f" Kakak bisa lihat {' atau '.join(saran)}." if saran else ""
        return f"Stok {nama} sedang habis.{tambahan}", [nama]
    catatan = f" Produk ini {p['ukuran']}." if e["ukuran"] and p["ukuran"] else ""
    return f"Stok {nama} tersisa {p['stok']} pcs.{catatan}", [nama]


def jawab_stok_keluarga(k, e):
    """Pertanyaan umum tanpa warna, misalnya 'kemeja sailor ada min?'. k berisi semua varian."""
    dasar = nama_dasar(k[0])
    if RE_RESTOCK.search(e["teks"]):
        return (f"Jadwal restock {dasar} belum tercatat. "
                "Untuk kepastian restock, kakak bisa tanya admin ya."), [dasar]
    ada = [p for p in k if p["stok"] > 0]
    if not ada:
        saran = rekomendasi(k[0], e["_produk"])
        tambahan = f" Kakak bisa lihat {' atau '.join(saran)}." if saran else ""
        return f"Mohon maaf kak, {dasar} sedang habis semua.{tambahan}", [dasar]
    return f"Ada kak! {dasar} masih tersedia. Kakak mau warna yang mana?", [dasar]


def jawab_ukuran(p, e):
    nama, ukuran = p["nama"], p["ukuran"]
    if not ukuran:
        return f"Ukuran {nama} belum tercatat, kakak bisa tanya admin ya.", [nama]
    if e["ukuran"]:
        t = f"{nama} hanya tersedia dalam ukuran {ukuran}, tidak ada ukuran {', '.join(e['ukuran'])}."
    else:
        t = f"{nama} tersedia dalam ukuran {ukuran}."
    if RE_DETAIL_UKURAN.search(e["teks"]):
        t += " Detail ukuran (cm / rekomendasi berat badan) belum tersedia, kakak bisa tanya admin ya."
    return t, [nama]


def jawab_ukuran_umum(e):
    """Pertanyaan ukuran tanpa menyebut produk. Jawabannya diambil dari ukuran semua produk."""
    ukuran_toko = list(dict.fromkeys(p["ukuran"] for p in e["_produk"] if p["ukuran"]))
    if not ukuran_toko:
        return "Info ukuran belum tercatat, kakak bisa tanya admin ya.", []
    if len(ukuran_toko) == 1:
        t = f"Semua produk Halika.Clo ukurannya {ukuran_toko[0]}, kak."
        tidak_ada = [u for u in e["ukuran"] if u not in {x.upper() for x in ukuran_toko}]
        if tidak_ada:
            t = f"Semua produk Halika.Clo ukurannya {ukuran_toko[0]}, jadi tidak ada ukuran {', '.join(tidak_ada)} kak."
    else:
        t = (f"Ukuran di Halika.Clo berbeda-beda tiap produk ({', '.join(ukuran_toko)}). "
             "Kakak mau tanya produk yang mana?")
    if RE_DETAIL_UKURAN.search(e["teks"]):
        t += " Detail ukuran (cm / rekomendasi berat badan) belum tersedia, kakak bisa tanya admin ya."
    return t, ukuran_toko


def jawab_warna_bahan(k, e):
    """Return (teks, kata_wajib), atau None kalau harus minta klarifikasi."""
    if e["warna_tak_ada"]:
        ada = list(dict.fromkeys(p["warna"] for p in k if p["warna"]))
        jenis = nama_dasar(k[0]) if _satu_nama_dasar(k) else k[0]["jenis"]
        t = f"{jenis} tidak tersedia warna {', '.join(e['warna_tak_ada'])}."
        if ada:
            t += f" Warna yang ada: {', '.join(ada)}."
        return t, [jenis]
    if len(k) > 1:
        if not _satu_nama_dasar(k) or not all(p["warna"] for p in k):
            return None  # beda produk, minta klarifikasi
        dasar = nama_dasar(k[0])
        t = f"{dasar} ada dalam warna {', '.join(p['warna'] for p in k)}."
        habis = [p["warna"] for p in k if p["stok"] == 0]
        if habis:
            t += f" Yang sedang habis: {', '.join(habis)}."
        return t, [dasar]
    p = k[0]
    rinci = [f"warna {p['warna']}" if p["warna"] else "warna belum tercatat"]
    if p["motif"]:
        rinci.append("bermotif" if p["motif"].lower() == "motif" else f"motif {p['motif']}")
    if p["model"] and p["model"].lower() not in MODEL_DUMMY:
        rinci.append(f"model {p['model']}")
    rinci.append(f"bahan {p['bahan']}" if p["bahan"] else "bahan belum tercatat")
    t = f"{p['nama']}: {', '.join(rinci)}."
    if (RE_TANYA_BAHAN.search(e["teks"]) and not p["bahan"]) or RE_SIFAT_KAIN.search(e["teks"]):
        t += " Info bahan dan sifat kainnya belum tercatat, kakak bisa tanya admin ya."
    return t, [p["nama"]]


def jawab_satu_grup(intent, k, e):
    if e["warna_tak_ada"] and intent in ("tanya_stok", "tanya_ukuran"):
        dasar = nama_dasar(k[0]) if _satu_nama_dasar(k) else k[0]["jenis"]
        ada = [p for p in k if p["stok"] > 0 and p["warna"]]
        t = f"Mohon maaf kak, {dasar} tidak tersedia warna {', '.join(e['warna_tak_ada'])}."
        if ada:
            t += f" Warna yang masih ada: {_sebut_warna(ada)}."
        return t, [dasar]
    if intent == "tanya_warna_bahan":
        hasil = jawab_warna_bahan(k, e)
        if hasil:
            return hasil
    elif len(k) == 1:
        if intent == "tanya_stok":
            return jawab_stok(k[0], e)
        return jawab_ukuran(k[0], e)
    elif intent == "tanya_stok" and _satu_nama_dasar(k):
        return jawab_stok_keluarga(k, e)
    return klarifikasi(k), []


def susun_jawaban(intent, e):
    """Return (teks, kata_wajib). kata_wajib dipakai untuk memeriksa hasil LLM."""
    if intent == "luar_konteks":
        return jawab_luar_konteks(e), []
    if not e["_produk"]:
        return "Maaf kak, saat ini belum ada produk yang tersedia di katalog.", []
    if not e["grup"]:
        if intent == "tanya_ukuran":
            return jawab_ukuran_umum(e)
        return minta_produk(e)
    teks, wajib = [], []
    for k in e["grup"]:
        t, w = jawab_satu_grup(intent, k, e)
        teks.append(t)
        wajib += w
    return " ".join(teks), wajib


# LLM untuk merapikan bahasa

# Kalau kata-kata ini ada di jawaban asli tapi hilang di hasil LLM (atau sebaliknya), berarti LLM mengubah isi jawaban, misalnya 'stok habis' jadi 'masih tersedia'.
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
    salam = ("halo", "hai", "selamat pagi", "selamat siang",
             "selamat sore", "selamat malam")

    asli_lower = jawaban.lower()
    hasil_lower = hasil.lower()

    ada_salam_asli = any(s in asli_lower for s in salam)
    ada_salam_hasil = any(s in hasil_lower for s in salam)

    if not ada_salam_asli and ada_salam_hasil:
        return "salam_tambahan"

    # Tolak penawaran bantuan atau pertanyaan tambahan.
    frasa_tambahan = (
        "ada yang bisa dibantu",
        "ada yang dapat dibantu",
        "ada lagi yang ingin ditanyakan",
        "mau tanya apa lagi",
        "silakan hubungi admin",
    )

    if any(frasa in hasil_lower for frasa in frasa_tambahan):
        if not any(frasa in asli_lower for frasa in frasa_tambahan):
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
        _klien[kunci] = genai.Client(api_key=kunci,
                                     http_options=types.HttpOptions(timeout=LLM_SDK_TIMEOUT_MS))  # batas waktu HTTP SDK Gemini dalam milidetik
    return _klien[kunci]


def _panggil_gemini(prompt):
    client = _ambil_klien()
    respons = client.models.generate_content(model=os.environ["LLM_MODEL"], contents=prompt)
    return " ".join((respons.text or "").split())


def rapikan_llm(jawaban, kata_wajib, ada_salam=False):
    """LLM hanya merapikan bahasa. Return (teks, alasan_fallback).
    alasan_fallback None berarti hasil LLM dipakai, selain itu teks adalah template asli.
    Panggilan dijalankan di thread supaya kita bisa berhenti menunggu setelah LLM_TIMEOUT detik."""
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
        "4. Jangan menghapus atau mengubah makna kata tidak, belum, dan hanya.\n"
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
        logger.warning("LLM belum menjawab setelah %s detik, pakai template", LLM_TIMEOUT)
        return jawaban, "llm_timeout"
    except Exception as err:
        logger.warning("LLM gagal (%s), pakai template: %s", type(err).__name__, err)
        return jawaban, f"llm_error: {type(err).__name__}"
    alasan = periksa_hasil_llm(jawaban, hasil, kata_wajib)
    if alasan:
        logger.warning("Hasil LLM ditolak (%s), pakai template", alasan)
        return jawaban, alasan
    return hasil, None


# hasil untuk backend

def _balasan(jawaban, status="ok", intent=None, keyakinan=None, id_produk=None,
             llm_dipakai=False, llm_fallback=None, intent_dikoreksi=None, detail=None):
    """Bentuk hasil chatbot untuk backend. Semua nilainya bisa langsung dijadikan JSON."""
    return {
        "jawaban": jawaban,                    # teks untuk pelanggan
        "status": status,                      # ok, pesan_kosong, perlu_klarifikasi, atau layanan_error
        "intent": intent,                      # None kalau pesan kosong atau layanan error
        "keyakinan": keyakinan,
        "id_produk": id_produk,                # terisi kalau pelanggan menyebut tepat satu produk
        "intent_dikoreksi": intent_dikoreksi,  # alasan kalau intent ditetapkan aturan, bukan model
        "llm_dipakai": llm_dipakai,            # True kalau jawaban dirapikan LLM
        "llm_fallback": llm_fallback,          # alasan kalau LLM dicoba tapi pakai template
        "waktu_ms": 0,                         # diisi di chatbot()
        "detail": detail,                      # untuk log, jangan ditampilkan ke pelanggan
    }


def _proses(pesan, intent, keyakinan, pesan_pertama):
    if not pesan or not pesan.strip():
        return _balasan(PESAN_KOSONG, status="pesan_kosong")
    if intent is None:
        try:
            intent, keyakinan = prediksi_intent(pesan)
        except ModelTidakTersedia as err:
            logger.error("Intent gagal: %s", err)
            return _balasan(PESAN_LAYANAN_ERROR, status="layanan_error", detail=str(err))
    elif keyakinan is None:
        keyakinan = 1.0
    e = ekstrak(pesan)
    intent, koreksi = koreksi_intent(intent, e, keyakinan)
    info = {"intent": intent, "keyakinan": round(float(keyakinan), 4),
            "id_produk": e["id_produk"], "intent_dikoreksi": koreksi}
    # intent yang dikoreksi aturan sudah pasti, jadi tidak perlu minta pelanggan memperjelas
    if koreksi is None and keyakinan < BATAS_KEYAKINAN:
        return _balasan(PESAN_KLARIFIKASI, status="perlu_klarifikasi", **info)
    teks, kata_wajib = susun_jawaban(intent, e)
    if not kata_wajib:
        return _balasan(teks, **info)
    if pesan_pertama:
        teks = SALAM_PEMBUKA + teks
    jawaban, alasan = rapikan_llm(teks, kata_wajib, ada_salam=pesan_pertama)
    return _balasan(jawaban, llm_dipakai=(alasan is None), llm_fallback=alasan, **info)


def chatbot(pesan, intent=None, keyakinan=None, pesan_pertama=False):
    """Dipanggil backend. intent dan keyakinan boleh diisi untuk uji tanpa API model.
    pesan_pertama True untuk pesan pertama di satu ruang obrolan (jawaban produk diawali salam)."""
    mulai = time.perf_counter()
    hasil = _proses(pesan, intent, keyakinan, pesan_pertama)
    hasil["waktu_ms"] = round((time.perf_counter() - mulai) * 1000)
    return hasil


# uji lokal

def jalankan_tes():
    tes = [
        "cara bikin nasgor", "outernya ada warna apa aja?", "ukuran apa aja kemeja sailor kotak orange",
        "hmm", "   ", "baju mana yang cocok buat ke pantai", "baju mana ada yang ada warna kuningnya",
        "kemeja sailor kotak ada dalam ukuran xxl gak", "kak warna peach ada", "kemeja sailor kotak orange masih ada kak?",
        "Ready ukuran L kemeja sailor kotak orange?", "kemeja sailor kotak ada warna apa aja",
        "Harga kemeja sailor kotak orange berapa kak?", "Bisa COD ga?", "Halo kak", "Makasih ya kak",
        "Kapan restock celana aladin?", "celana aladin masih ada?", "Bahan kemeja motif hitam apa?",
        "Panjang celana aladin berapa cm?", "Bahan atasan polos cream tebel ga?", "kemejanya ready ga",
    ]
    for pesan in tes:
        try:
            h = chatbot(pesan)
        except FileNotFoundError as err:
            print(f"[!] {err}")
            return
        if h["status"] == "layanan_error":
            print(f"[!] {h['detail']}")
            return
        k = "-" if h["keyakinan"] is None else f"{h['keyakinan']:.2f}"
        print(f"> {pesan!r}  [{h['intent'] or '-'} {k}]")
        print(h["jawaban"], "\n")


def mode_interaktif():
    print("Ketik pertanyaan. Ketik 'keluar' untuk berhenti.")
    pertama = True
    while True:
        pesan = input("\nKamu: ")
        if pesan.strip().lower() == "keluar":
            break
        try:
            h = chatbot(pesan, pesan_pertama=pertama)
        except FileNotFoundError as err:
            print(f"\n[!] {err}")
            return
        if h["status"] == "layanan_error":
            print(f"\n[!] {h['detail']}")
            return
        pertama = False
        if h["intent"]:
            e = ekstrak(pesan)
            sub = f" ({subtipe_luar_konteks(e)})" if h["intent"] == "luar_konteks" else ""
            print(f"[debug] intent={h['intent']}{sub} ({h['keyakinan']:.2f}) koreksi={h['intent_dikoreksi']} "
                  f"| id_produk={h['id_produk']} | grup={e['grup_produk']} | ukuran={e['ukuran']} "
                  f"| warna={e['warna']} | llm={h['llm_dipakai']} fallback={h['llm_fallback']} | {h['waktu_ms']} ms")
        print("Bot:", h["jawaban"])


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    if "--tes" in sys.argv:
        jalankan_tes()
    else:
        mode_interaktif()
