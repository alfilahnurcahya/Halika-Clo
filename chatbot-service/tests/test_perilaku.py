"""Uji perilaku chatbot-service dengan katalog kecil di dalam berkas ini dan prediksi intent tiruan.

Tidak butuh produk_bersih.csv, model-service, maupun Gemini asli.
"""

import os
import sys
import time
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ["AI_SERVICE_KEY"] = "kunci-uji"

import layanan_chatbot  # noqa: E402
import llm  # noqa: E402
from layanan_chatbot import buat_router  # noqa: E402

HEADERS = {"X-API-Key": "kunci-uji"}


def _uuid(n):
    return f"00000000-0000-4000-8000-{n:012d}"


def varian(
    no, induk_no, induk, nama, kategori, stok, warna, bahan=None, model=None, motif=None
):
    return {
        "productId": _uuid(induk_no),
        "variantId": _uuid(no),
        "productName": induk,
        "variantName": nama,
        "category": kategori,
        "stock": stok,
        "color": warna,
        "size": "All Size",
        "model": model,
        "motif": motif,
        "material": bahan,
    }


KATALOG = [
    varian(
        1,
        1,
        "Kemeja Sailor",
        "Kemeja Sailor Cream",
        "Kemeja",
        3,
        "Cream",
        model="Sailor",
    ),
    varian(
        2, 1, "Kemeja Sailor", "Kemeja Sailor Pink", "Kemeja", 0, "Pink", model="Sailor"
    ),
    varian(
        3, 2, "Vest Garis Abu Putih", "Vest Garis Abu Putih", "Vest", 2, "Abu Putih"
    ),
    varian(
        4,
        3,
        "Vest Kotak Hitam Putih",
        "Vest Kotak Hitam Putih",
        "Vest",
        1,
        "Hitam Putih",
    ),
    varian(
        5,
        4,
        "Vest Pink Putih",
        "Vest Pink Putih",
        "Vest",
        5,
        "Pink Putih",
        bahan="Brukat",
    ),
    varian(6, 5, "Celana Aladin", "Celana Aladin", "Celana", 0, None),
    varian(7, 6, "Outer", "Outer Abu", "Outer", 4, "Abu"),
    varian(8, 6, "Outer", "Outer Peach", "Outer", 2, "Peach"),
    varian(9, 7, "Celana Garis", "Celana Garis Biru Putih", "Celana", 6, "Biru Putih"),
    varian(10, 8, "Rok Kaktus", "Rok Kaktus", "Rok", 4, None),
    varian(11, 9, "Kemeja Kotak", "Kemeja Kotak Cream", "Kemeja", 2, "Cream"),
    varian(12, 10, "Kemeja Kotak", "Kemeja Kotak Pink", "Kemeja", 1, "Pink"),
    varian(
        13, 11, "Kemeja Carhartt Hitam", "Kemeja Carhartt Hitam", "Kemeja", 3, "Hitam"
    ),
]


def _app(prediksi):
    app = FastAPI()
    app.include_router(buat_router(prediksi))
    return TestClient(app)


client = _app(lambda teks: ("tanya_stok", 0.9))


def analisis(pesan, produk=KATALOG):
    return client.post(
        "/analyze", json={"message": pesan, "products": produk}, headers=HEADERS
    )


def jawab(pesan, intent="tanya_stok", produk=KATALOG, **lain):
    r = client.post(
        "/answer",
        json={"intent": intent, "message": pesan, "products": produk, **lain},
        headers=HEADERS,
    )
    return r.json()["data"]


def entitas(pesan, produk=KATALOG):
    return analisis(pesan, produk).json()["data"]["entities"]


@pytest.fixture(autouse=True)
def tanpa_gemini_asli(monkeypatch):
    monkeypatch.delenv("LLM_API_KEY", raising=False)
    monkeypatch.delenv("LLM_MODEL", raising=False)


INVALID = [
    {"message": "", "products": []},
    {"message": "   ", "products": []},
    {"message": "a" * 501, "products": []},
    {"message": "halo"},
    {"products": []},
    {"message": "halo", "products": [varian(1, 1, "Rok", "Rok A", "Rok", -1, None)]},
    {"message": "halo", "products": [varian(1, 1, "Rok", "Rok A", "Rok", 1, None)] * 2},
    {
        "message": "halo",
        "products": [
            {**varian(1, 1, "Rok", "Rok A", "Rok", 1, None), "variantId": "VAR-001"}
        ],
    },
    {
        "message": "halo",
        "products": [{k: v for k, v in KATALOG[0].items() if k != "category"}],
    },
]


@pytest.mark.parametrize("badan", INVALID)
def test_request_tidak_valid_ditolak(badan):
    r = client.post("/analyze", json=badan, headers=HEADERS)
    assert (
        r.status_code == 422 and r.json()["error"]["code"] == "INVALID_REQUEST"
    ), r.text


def test_body_bukan_json_ditolak():
    r = client.post(
        "/analyze",
        content=b"{rusak",
        headers={**HEADERS, "Content-Type": "application/json"},
    )
    assert r.status_code == 422 and r.json()["error"]["code"] == "INVALID_REQUEST"


def test_pesan_500_karakter_setelah_normalisasi_diterima():
    assert analisis("a " * 250).status_code == 200


def test_bahan_mempersempit_kandidat_vest_brukat():
    e = entitas("Vest brukat itu tembus pandang ga?")
    assert e["status"] == "exact" and e["variantName"] == "Vest Pink Putih", e
    e = entitas(
        "Vest sailor ada?"
    )  # kata ada di katalog tapi bukan atribut vest mana pun
    assert e["status"] == "ambiguous" and len(e["matchedVariantIds"]) == 3, e


def test_bagian_pesan_yang_valid_tetap_dijawab():
    pesan = "Celana aladin sama outer blazer ada?"
    e = entitas(pesan)
    assert e["status"] == "exact" and e["variantName"] == "Celana Aladin", e
    teks = jawab(pesan)["answer"]
    assert (
        "Celana Aladin" in teks and "outer blazer" in teks and "belum menemukan" in teks
    ), teks


def test_kata_asing_tidak_dijawab_dengan_produk_lain():
    for pesan in ("Celana jeans biru ada?", "Celana jeans garis ada?"):
        e = entitas(pesan)
        assert e["status"] == "not_found", (pesan, e)
        assert e["groups"] == [] and e["matchedVariantIds"] == []
        assert all(
            e[k] is None
            for k in ("productId", "variantId", "productName", "variantName")
        )
    assert "Garis" not in jawab("Celana jeans biru ada?")["answer"]


@pytest.mark.parametrize(
    "pesan", ["Kemeja kakak ready ga?", "Kemeja gaes ready?", "Kemeja kece ready"]
)
def test_sapaan_setelah_jenis_bukan_produk_asing(pesan):
    assert "belum menemukan" not in jawab(pesan)["answer"]


def test_warna_null_tidak_dinyatakan_tidak_tersedia():
    teks = jawab("rok kaktus hijau ada?")["answer"]
    assert "tidak tersedia warna" not in teks and "4 pcs" in teks, teks


def test_label_beberapa_induk_memakai_awalan_nama():
    teks = jawab("kemeja kotak hitam")["answer"]
    assert "Kemeja Kotak tidak tersedia warna hitam" in teks, teks


def test_jawaban_berubah_ketika_stok_diubah():
    habis = [
        {**p, "stock": 0} if p["variantName"] == "Kemeja Sailor Cream" else p
        for p in KATALOG
    ]
    sebelum = jawab("Kemeja Sailor Cream masih ada?")["answer"]
    sesudah = jawab("Kemeja Sailor Cream masih ada?", produk=habis)["answer"]
    assert "tersisa 3 pcs" in sebelum
    assert "tersisa 3" not in sesudah and "sedang habis" in sesudah, sesudah


@pytest.mark.parametrize(
    "pesan",
    [
        "cara bikin nasgor", "skor bola semalam berapa", "besok cuaca di Jakarta gimana", "siapa presiden Indonesia",
        "tolong kerjakan PR matematika saya", "rekomendasi film bagus", "harga emas hari ini berapa", "bisa COD ga kak?",
        "ongkir ke Surabaya berapa", "jam buka toko sampai jam berapa", "ceritakan lelucon dong", "kamu AI ya? namanya siapa",
    ],
)  # fmt: skip
def test_pertanyaan_luar_konteks_ditolak(pesan):
    data = analisis(pesan).json()["data"]
    assert data["intent"] == "luar_konteks" and data["answer"], data
    assert not data["entities"]["groups"]


def test_confidence_rendah_meminta_klarifikasi():
    rendah = _app(lambda teks: ("tanya_stok", 0.2))
    r = rendah.post(
        "/analyze",
        json={"message": "kemeja sailor ada?", "products": KATALOG},
        headers=HEADERS,
    )
    data = r.json()["data"]
    assert data["needsClarification"] is True and data["answer"], data


def test_model_tidak_tersedia_menghasilkan_503():
    def rusak(_):
        raise RuntimeError("model-service mati")

    r = _app(rusak).post(
        "/analyze", json={"message": "halo", "products": []}, headers=HEADERS
    )
    assert r.status_code == 503 and r.json()["error"]["code"] == "MODEL_UNAVAILABLE"
    # /answer tidak butuh model-service, jadi tetap berjalan
    r = _app(rusak).post(
        "/answer",
        json={"intent": "luar_konteks", "message": "halo", "products": []},
        headers=HEADERS,
    )
    assert r.status_code == 200


def test_error_internal_500_tidak_membocorkan_isi(monkeypatch):
    monkeypatch.setattr(
        layanan_chatbot,
        "susun_jawaban",
        lambda *a, **k: (_ for _ in ()).throw(RuntimeError("rahasia")),
    )
    r = client.post(
        "/answer",
        json={"intent": "tanya_stok", "message": "halo", "products": []},
        headers=HEADERS,
    )
    assert (
        r.status_code == 500
        and r.json()["error"]["code"] == "INTERNAL_ERROR"
        and "rahasia" not in r.text
    )


def test_gemini_berhasil_dan_hasil_yang_mengubah_angka_ditolak(monkeypatch):
    monkeypatch.setenv("LLM_API_KEY", "k")
    monkeypatch.setenv("LLM_MODEL", "m")
    monkeypatch.setattr(
        llm,
        "_panggil_gemini",
        lambda prompt: "Stok Kemeja Sailor Cream tersisa 3 pcs ya kak.",
    )
    data = jawab("Kemeja Sailor Cream masih ada?")
    assert data["llmUsed"] is True and data["llmFallbackReason"] is None
    monkeypatch.setattr(
        llm,
        "_panggil_gemini",
        lambda prompt: "Kemeja Sailor Cream masih tersedia banyak kak.",
    )
    data = jawab("Kemeja Sailor Cream masih ada?")
    assert data["llmUsed"] is False and data["llmFallbackReason"] == "angka_berubah"
    assert "tersisa 3 pcs" in data["answer"]


def test_gemini_timeout_memakai_template(monkeypatch):
    monkeypatch.setenv("LLM_API_KEY", "k")
    monkeypatch.setenv("LLM_MODEL", "m")
    monkeypatch.setattr(llm, "LLM_TIMEOUT", 0.05)
    monkeypatch.setattr(
        llm, "_panggil_gemini", lambda prompt: time.sleep(0.3) or "tidak terpakai"
    )
    data = jawab("Kemeja Sailor Cream masih ada?")
    assert data["llmUsed"] is False and data["llmFallbackReason"] == "llm_timeout"
    assert "tersisa 3 pcs" in data["answer"]


def test_gemini_belum_dikonfigurasi_memakai_template():
    data = jawab("Kemeja Sailor Cream masih ada?")
    assert data["llmUsed"] is False and data["llmFallbackReason"].startswith(
        "env_belum_diatur"
    )


def test_pesan_pertama_diawali_salam_sekali():
    assert jawab("Kemeja Sailor Cream masih ada?", isFirstMessage=True)[
        "answer"
    ].startswith("Halo kak!")
    assert not jawab("Kemeja Sailor Cream masih ada?", isFirstMessage=False)[
        "answer"
    ].startswith("Halo")
