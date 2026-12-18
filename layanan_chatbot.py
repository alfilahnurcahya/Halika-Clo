"""Endpoint /analyze dan /answer untuk service AI, mengikuti KONTRAK_API.

Dipasang ke FastAPI yang sama dengan /predict, jadi model intent cukup dimuat sekali:
    app.include_router(buat_router(prediksi))
dengan prediksi(teks) -> (intent, confidence) milik main.py.

Header X-API-Key wajib di /analyze dan /answer. Nilainya dibaca dari AI_SERVICE_KEY (jangan masuk repo).
"""
import logging
import os
import secrets
from typing import Literal, Optional

from fastapi import APIRouter, Header, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator

from chatbot import (BATAS_KEYAKINAN, PESAN_KLARIFIKASI, SALAM_PEMBUKA, jawab_luar_konteks, koreksi_intent,
                     rapikan_llm, subtipe_luar_konteks, susun_jawaban)
from ekstraksi import _nilai, ekstrak, status_produk

logger = logging.getLogger("layanan")

MAKS_PANJANG_PESAN = 500
NAMA_STATUS_ENTITAS = "status"  # nama field di entities


class ModelGagal(Exception):
    pass


# bentuk request

class ProdukIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    productId: str = Field(min_length=1)
    name: str = Field(min_length=1)
    category: str = Field(min_length=1)
    stock: int = Field(ge=0)
    color: Optional[str] = None
    model: Optional[str] = None
    motif: Optional[str] = None
    material: Optional[str] = None
    size: Optional[str] = None
    parentId: Optional[str] = None  # opsional: ID produk induk di database. Hanya memengaruhi groups, bukan isi jawaban


class _DenganKatalog(BaseModel):
    model_config = ConfigDict(extra="ignore")
    message: str
    products: list[ProdukIn]

    @field_validator("message")
    @classmethod
    def _cek_pesan(cls, v):
        if not v.strip():
            raise ValueError("pesan tidak boleh kosong")
        if len(v) > MAKS_PANJANG_PESAN:
            raise ValueError(f"pesan maksimal {MAKS_PANJANG_PESAN} karakter")
        return v

    @field_validator("products")
    @classmethod
    def _cek_id_unik(cls, v):
        ids = [p.productId for p in v]
        if len(ids) != len(set(ids)):
            raise ValueError("productId harus unik")
        return v


class AnalyzeIn(_DenganKatalog):
    pass


class AnswerIn(_DenganKatalog):
    intent: Literal["tanya_stok", "tanya_ukuran", "tanya_warna_bahan", "luar_konteks"]
    isFirstMessage: bool = False  # agar salam hanya di pesan pertama


def petakan_produk(p):
    """Objek produk dari kontrak -> dict yang dipakai ekstraksi.py dan chatbot.py."""
    return {
        "id": p.productId, "nama": p.name.strip(), "jenis": p.category.strip(),
        "model": _nilai(p.model), "motif": _nilai(p.motif), "warna": _nilai(p.color),
        "ukuran": _nilai(p.size), "bahan": _nilai(p.material), "harga": 0, "stok": p.stock,
        "induk": _nilai(p.parentId),
    }


# isi /analyze dan /answer

def _analisis(prediksi, masukan):
    produk = [petakan_produk(p) for p in masukan.products]
    e = ekstrak(masukan.message, produk)
    try:
        intent_model, keyakinan = prediksi(masukan.message)
    except Exception as err:
        raise ModelGagal(str(err)) from err
    intent, koreksi = koreksi_intent(intent_model, e, keyakinan)
    perlu_klarifikasi = koreksi is None and keyakinan < BATAS_KEYAKINAN

    subtipe, jawaban = None, None
    if perlu_klarifikasi:
        jawaban = PESAN_KLARIFIKASI
    elif intent == "luar_konteks":
        subtipe, jawaban = subtipe_luar_konteks(e), jawab_luar_konteks(e)

    status = status_produk(e)
    tepat = e["grup"][0][0] if status == "exact" else None
    return {
        "intent": intent,
        "intentModel": intent_model,
        "confidence": round(float(keyakinan), 4),
        "needsClarification": perlu_klarifikasi,
        "correction": koreksi,
        "subtype": subtipe,
        "entities": {
            NAMA_STATUS_ENTITAS: status,
            "productId": tepat["id"] if tepat else None,
            "productName": tepat["nama"] if tepat else None,
            "groups": e["keluarga"],
            "colors": e["warna"],
            "sizes": e["ukuran"],
        },
        "answer": jawaban,
    }


def _jawaban(masukan):
    produk = [petakan_produk(p) for p in masukan.products]
    teks, kata_wajib = susun_jawaban(masukan.intent, ekstrak(masukan.message, produk))
    if not kata_wajib:  # tidak lewat LLM
        return {"answer": teks, "llmUsed": False, "llmFallbackReason": None}
    if masukan.isFirstMessage:
        teks = SALAM_PEMBUKA + teks
    jawaban, alasan = rapikan_llm(teks, kata_wajib, ada_salam=masukan.isFirstMessage)
    return {"answer": jawaban, "llmUsed": alasan is None, "llmFallbackReason": alasan}


# autentikasi dan pembungkus

def _galat(http, kode, pesan):
    return JSONResponse(status_code=http, content={"success": False, "error": {"code": kode, "message": pesan}})


def _periksa_kunci(kunci_masuk):
    """Return None kalau kunci benar, selain itu response error."""
    kunci = os.getenv("AI_SERVICE_KEY")
    if not kunci:
        logger.error("AI_SERVICE_KEY belum diatur di server")
        return _galat(500, "INTERNAL_ERROR", "Konfigurasi server belum lengkap.")
    if not kunci_masuk or not secrets.compare_digest(kunci_masuk, kunci):
        return _galat(401, "UNAUTHORIZED", "API key salah atau tidak ada.")
    return None


def periksa_kunci(x_api_key: Optional[str] = Header(None)):
    """Dependency untuk /predict (bentuk error bawaan FastAPI, sesuai kontrak)."""
    kunci = os.getenv("AI_SERVICE_KEY")
    if not kunci:
        raise HTTPException(status_code=500, detail="AI_SERVICE_KEY belum diatur di server")
    if not x_api_key or not secrets.compare_digest(x_api_key, kunci):
        raise HTTPException(status_code=401, detail="API key salah atau tidak ada")


def _ringkas(err):
    return "; ".join(f"{'.'.join(str(x) for x in e['loc'])}: {e['msg']}" for e in err.errors()[:3])


async def _tangani(request, skema, kerja):
    salah = _periksa_kunci(request.headers.get("x-api-key"))
    if salah:
        return salah
    try:
        data = await request.json()
    except Exception:
        return _galat(422, "INVALID_REQUEST", "Body harus berupa JSON.")
    try:
        masukan = skema.model_validate(data)
    except ValidationError as err:
        return _galat(422, "INVALID_REQUEST", "Format request tidak valid: " + _ringkas(err))
    try:
        hasil = await run_in_threadpool(kerja, masukan)
    except ModelGagal as err:
        logger.error("Model intent tidak tersedia: %s", err)
        return _galat(503, "MODEL_UNAVAILABLE", "Model intent tidak tersedia.")
    except Exception:
        logger.exception("Kesalahan internal")
        return _galat(500, "INTERNAL_ERROR", "Terjadi kesalahan internal.")
    return {"success": True, "data": hasil}


def buat_router(prediksi):
    router = APIRouter()

    @router.post("/analyze")
    async def analyze(request: Request):
        return await _tangani(request, AnalyzeIn, lambda m: _analisis(prediksi, m))

    @router.post("/answer")
    async def answer(request: Request):
        return await _tangani(request, AnswerIn, _jawaban)

    return router
