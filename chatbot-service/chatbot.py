"""Klien HTTP untuk mengambil prediksi intent dari model-service."""

import json
import os
import urllib.request

from dotenv import load_dotenv

load_dotenv()
MODEL_API_URL = os.getenv("MODEL_API_URL")
MODEL_API_TIMEOUT = float(os.getenv("MODEL_API_TIMEOUT", "3"))

# Label intent yang diterima dari model-service.
INTENT_VALID = {"tanya_stok", "tanya_ukuran", "tanya_warna_bahan", "luar_konteks"}

PESAN_KOSONG = "Pesan tidak boleh kosong."
PESAN_LAYANAN_ERROR = "Maaf kak, layanan sedang bermasalah. Coba lagi sebentar ya, atau tanya langsung ke admin."


class ModelTidakTersedia(Exception):
    pass


def prediksi_intent(pesan):
    """Return (intent, keyakinan). Kalau API mati, timeout, atau formatnya salah -> ModelTidakTersedia."""
    if not MODEL_API_URL:
        raise ModelTidakTersedia("MODEL_API_URL belum diatur di .env")
    req = urllib.request.Request(
        MODEL_API_URL.rstrip("/") + "/predict",
        data=json.dumps({"text": pesan}).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "X-API-Key": os.getenv("MODEL_API_KEY", ""),
        },
        method="POST",
    )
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
