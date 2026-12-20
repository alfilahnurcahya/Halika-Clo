"""Alur chatbot berbasis CSV untuk pengujian lokal; bukan entry point produksi."""

import logging
import os
import sys
import time

from dotenv import load_dotenv

from aturan_intent import BATAS_KEYAKINAN, koreksi_intent, subtipe_luar_konteks
from chatbot import (
    PESAN_KOSONG,
    PESAN_LAYANAN_ERROR,
    ModelTidakTersedia,
    prediksi_intent,
)
from jawaban import PESAN_KLARIFIKASI, SALAM_PEMBUKA, susun_jawaban
from llm import rapikan_llm
from ekstraksi import ekstrak, muat_produk_csv

load_dotenv()
logger = logging.getLogger("chatbot_lokal")
DATA_PRODUK = os.getenv("DATA_PRODUK", "produk_bersih.csv")


def ambil_produk():
    if not os.path.exists(DATA_PRODUK):
        raise FileNotFoundError(
            f"{DATA_PRODUK} tidak ditemukan. Atur DATA_PRODUK di .env"
        )
    return muat_produk_csv(DATA_PRODUK)


def ekstrak_dari_csv(pesan, produk=None):
    return ekstrak(pesan, produk if produk is not None else ambil_produk())


# hasil untuk backend


def _balasan(
    jawaban,
    status="ok",
    intent=None,
    keyakinan=None,
    product_id=None,
    variant_id=None,
    llm_dipakai=False,
    llm_fallback=None,
    intent_dikoreksi=None,
    detail=None,
):
    """Bentuk hasil chatbot untuk backend. Semua nilainya bisa langsung dijadikan JSON."""
    return {
        "jawaban": jawaban,
        "status": status,  # ok, pesan_kosong, perlu_klarifikasi, atau layanan_error
        "intent": intent,
        "keyakinan": keyakinan,
        "product_id": product_id,
        "variant_id": variant_id,
        "intent_dikoreksi": intent_dikoreksi,
        "llm_dipakai": llm_dipakai,
        "llm_fallback": llm_fallback,
        "waktu_ms": 0,
        "detail": detail,  # detail internal untuk log.
    }


def _proses(pesan, intent, keyakinan, pesan_pertama):
    if not pesan or not pesan.strip():
        return _balasan(PESAN_KOSONG, status="pesan_kosong")
    if intent is None:
        try:
            intent, keyakinan = prediksi_intent(pesan)
        except ModelTidakTersedia as err:
            logger.error("Intent gagal: %s", err)
            return _balasan(
                PESAN_LAYANAN_ERROR, status="layanan_error", detail=str(err)
            )
    elif keyakinan is None:
        keyakinan = 1.0
    produk = ambil_produk()
    e = ekstrak(pesan, produk)
    intent, koreksi = koreksi_intent(intent, e, keyakinan)
    info = {
        "intent": intent,
        "keyakinan": keyakinan,
        "product_id": e["product_id"],
        "variant_id": e["variant_id"],
    }
    # intent yang dikoreksi aturan sudah pasti, jadi tidak perlu minta pelanggan memperjelas
    if koreksi is None and keyakinan < BATAS_KEYAKINAN:
        return _balasan(PESAN_KLARIFIKASI, status="perlu_klarifikasi", **info)
    teks, kata_wajib = susun_jawaban(intent, e, produk)
    if not kata_wajib:
        return _balasan(teks, **info)
    if pesan_pertama:
        teks = SALAM_PEMBUKA + teks
    jawaban, alasan = rapikan_llm(teks, kata_wajib, ada_salam=pesan_pertama)
    return _balasan(jawaban, llm_dipakai=(alasan is None), llm_fallback=alasan, **info)


def chatbot(pesan, intent=None, keyakinan=None, pesan_pertama=False):
    """Dipanggil backend. intent dan keyakinan boleh diisi untuk uji tanpa API model.
    pesan_pertama True untuk pesan pertama di satu ruang obrolan (jawaban produk diawali salam).
    """
    mulai = time.perf_counter()
    hasil = _proses(pesan, intent, keyakinan, pesan_pertama)
    hasil["waktu_ms"] = round((time.perf_counter() - mulai) * 1000)
    return hasil


# uji lokal


def jalankan_tes():
    tes = [
        "cara bikin nasgor",
        "outernya ada warna apa aja?",
        "ukuran apa aja kemeja sailor kotak orange",
        "hmm",
        "   ",
        "baju mana yang cocok buat ke pantai",
        "baju mana ada yang ada warna kuningnya",
        "kemeja sailor kotak ada dalam ukuran xxl gak",
        "kak warna peach ada",
        "kemeja sailor kotak orange masih ada kak?",
        "Ready ukuran L kemeja sailor kotak orange?",
        "kemeja sailor kotak ada warna apa aja",
        "Harga kemeja sailor kotak orange berapa kak?",
        "Bisa COD ga?",
        "Halo kak",
        "Makasih ya kak",
        "Kapan restock celana aladin?",
        "celana aladin masih ada?",
        "Bahan kemeja motif hitam apa?",
        "Panjang celana aladin berapa cm?",
        "Bahan atasan polos cream tebel ga?",
        "kemejanya ready ga",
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
            sub = (
                f" ({subtipe_luar_konteks(e)})" if h["intent"] == "luar_konteks" else ""
            )
            print(
                f"[debug] intent={h['intent']}{sub} ({h['keyakinan']:.2f}) koreksi={h['intent_dikoreksi']} "
                f"| product_id={h['product_id']} variant_id={h['variant_id']} | grup={e['grup_produk']} | ukuran={e['ukuran']} "
                f"| warna={e['warna']} | llm={h['llm_dipakai']} fallback={h['llm_fallback']} | {h['waktu_ms']} ms"
            )
        print("Bot:", h["jawaban"])


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    if "--tes" in sys.argv:
        jalankan_tes()
    else:
        mode_interaktif()
