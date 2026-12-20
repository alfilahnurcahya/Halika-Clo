"""Endpoint /analyze dan /answer pada chatbot-service.

Prediksi intent diperoleh melalui callback yang memanggil model-service.
Header X-API-Key untuk Backend dibaca dari AI_SERVICE_KEY.
"""

import logging
import os
import secrets

from uuid import UUID
from typing import Literal, Optional

from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator

from aturan_intent import BATAS_KEYAKINAN, koreksi_intent, subtipe_luar_konteks
from jawaban import PESAN_KLARIFIKASI, SALAM_PEMBUKA, jawab_luar_konteks, susun_jawaban
from llm import rapikan_llm
from ekstraksi import nilai_aman, ekstrak, status_produk

logger = logging.getLogger("layanan")

MAKS_PANJANG_PESAN = 500


class ModelGagal(Exception):
    pass


class ProdukIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    productId: UUID
    productName: str = Field(min_length=1)
    variantId: UUID
    variantName: str = Field(min_length=1)
    category: Optional[str] = Field(...)
    stock: int = Field(ge=0)
    color: Optional[str] = Field(...)
    size: Optional[str] = Field(...)
    model: Optional[str] = Field(...)
    motif: Optional[str] = Field(...)
    material: Optional[str] = Field(...)


class _DenganKatalog(BaseModel):
    model_config = ConfigDict(extra="ignore")
    message: str
    products: list[ProdukIn]

    @field_validator("message")
    @classmethod
    def _cek_pesan(cls, v):
        v = " ".join(v.split())  # normalisasi whitespace (kontrak bagian 4)
        if not v:
            raise ValueError("pesan tidak boleh kosong")
        if len(v) > MAKS_PANJANG_PESAN:
            raise ValueError(f"pesan maksimal {MAKS_PANJANG_PESAN} karakter")
        return v

    @field_validator("products")
    @classmethod
    def _cek_id_varian_unik(cls, v):
        ids = [p.variantId for p in v]
        if len(ids) != len(set(ids)):
            raise ValueError("variantId harus unik")
        return v


class AnalyzeIn(_DenganKatalog):
    pass


class AnswerIn(_DenganKatalog):
    intent: Literal["tanya_stok", "tanya_ukuran", "tanya_warna_bahan", "luar_konteks"]
    isFirstMessage: bool = False  # agar salam hanya di pesan pertama


def petakan_produk(p):
    return {
        "id": str(p.variantId),
        "product_id": str(p.productId),
        "nama": p.variantName.strip(),
        "nama_induk": p.productName.strip(),
        "jenis": nilai_aman(p.category),
        "model": nilai_aman(p.model),
        "motif": nilai_aman(p.motif),
        "warna": nilai_aman(p.color),
        "ukuran": nilai_aman(p.size),
        "bahan": nilai_aman(p.material),
        "harga": 0,
        "stok": p.stock,
    }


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
    # Identitas sudah ditentukan oleh ekstraksi sesuai aturan kontrak:
    # exact -> keduanya terisi | ambiguous -> product_id hanya jika satu induk |
    # multiple dan not_found -> keduanya None
    product_id = e["product_id"]
    variant_id = e["variant_id"]

    return {
        "intent": intent,
        "intentModel": intent_model,
        "confidence": float(keyakinan),
        "needsClarification": perlu_klarifikasi,
        "correction": koreksi,
        "subtype": subtipe,
        "entities": {
            "status": status,
            "productId": product_id,
            "variantId": variant_id,
            "productName": e["product_name"],
            "variantName": e["variant_name"],
            # Satu kelompok per produk yang disebut pelanggan, berisi semua varian aktif
            # dari produk induk tersebut (kontrak bagian 5)
            "groups": e["keluarga"],
            # Kandidat yang cocok langsung, bukan seluruh varian dalam kelompok
            "matchedVariantIds": e["matched_variant_ids"],
            "colors": e["warna"],
            "sizes": e["ukuran"],
        },
        "answer": jawaban,
    }


def _jawaban(masukan):
    produk = [petakan_produk(p) for p in masukan.products]
    teks, kata_wajib = susun_jawaban(
        masukan.intent, ekstrak(masukan.message, produk), produk
    )
    if not kata_wajib:  # jawaban template langsung, Gemini tidak dipanggil
        return {
            "answer": teks,
            "llmUsed": False,
            "llmFallbackReason": "template_langsung",
        }
    if masukan.isFirstMessage:
        teks = SALAM_PEMBUKA + teks
    jawaban, alasan = rapikan_llm(teks, kata_wajib, ada_salam=masukan.isFirstMessage)
    return {"answer": jawaban, "llmUsed": alasan is None, "llmFallbackReason": alasan}


def _galat(http, kode, pesan):
    return JSONResponse(
        status_code=http,
        content={"success": False, "error": {"code": kode, "message": pesan}},
    )


def _periksa_kunci(kunci_masuk):
    """Return None kalau kunci benar, selain itu response error."""
    kunci = os.getenv("AI_SERVICE_KEY")
    if not kunci:
        logger.error("AI_SERVICE_KEY belum diatur di server")
        return _galat(500, "INTERNAL_ERROR", "Konfigurasi server belum lengkap.")
    if not kunci_masuk or not secrets.compare_digest(kunci_masuk, kunci):
        return _galat(401, "UNAUTHORIZED", "API key salah atau tidak ada.")
    return None


def _ringkas(err):
    return "; ".join(
        f"{'.'.join(str(x) for x in e['loc'])}: {e['msg']}" for e in err.errors()[:3]
    )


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
        return _galat(
            422, "INVALID_REQUEST", "Format request tidak valid: " + _ringkas(err)
        )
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
