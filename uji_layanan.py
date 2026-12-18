"""Menguji /health, /predict, /analyze, /answer dengan payload berformat kontrak.

Jalankan dari folder model-service:   python uji_layanan.py
Persiapan: python -m pip install -r requirements.txt
Butuh di folder yang sama: model_intent.joblib (model final dari Gheron) dan produk_bersih.csv.
Aplikasi yang diuji: main.py (atau isi APP_MODULE).
Tidak memanggil Gemini asli walau .env berisi key, jadi tidak memakai kuota.
"""
import importlib
import logging
import os
import sys
import traceback
from unittest import mock

logging.disable(logging.CRITICAL)  # pesan peringatan dari kode yang sengaja diuji tidak perlu tampil
FOLDER = os.path.dirname(os.path.abspath(__file__))
os.environ["AI_SERVICE_KEY"] = "kunci-uji"
sys.path.insert(0, FOLDER)

try:
    import joblib
    from fastapi.testclient import TestClient
except ImportError as err:
    sys.exit(f"Paket belum terpasang ({err}). Jalankan dulu: python -m pip install -r requirements.txt")

if not os.path.exists(os.path.join(FOLDER, "model_intent.joblib")):
    sys.exit("model_intent.joblib tidak ada di folder ini. Ambil dari branch ai-model milik Gheron.")

import ekstraksi  # noqa: E402

KUNCI = {"X-API-Key": "kunci-uji"}
HASIL = []

# model dimuat sekali walau banyak request
with mock.patch("joblib.load", wraps=joblib.load) as muat:
    NAMA_APP = os.getenv("APP_MODULE") or ("main" if os.path.exists(os.path.join(FOLDER, "main.py")) else "main_contoh")
    app = importlib.import_module(NAMA_APP).app
    JUMLAH_MUAT = muat.call_count
klien = TestClient(app)
# .env dibaca saat chatbot.py diimpor. Kunci Gemini dihapus SETELAH itu supaya uji tidak memanggil Gemini asli.
os.environ.pop("LLM_API_KEY", None)
os.environ.pop("LLM_MODEL", None)


def katalog():
    """Seluruh produk dari produk_bersih.csv dalam format payload kontrak."""
    produk = ekstraksi.muat_produk_csv(os.path.join(os.path.dirname(os.path.abspath(__file__)), "produk_bersih.csv"))
    return [{"productId": p["id"], "name": p["nama"], "category": p["jenis"], "stock": p["stok"], "color": p["warna"],
             "model": p["model"], "motif": p["motif"], "material": p["bahan"], "size": p["ukuran"]} for p in produk]


def varian(pid, nama, kategori, stok, warna, **lain):
    return {"productId": pid, "name": nama, "category": kategori, "stock": stok, "color": warna, "model": None,
            "motif": None, "material": None, "size": "All Size", **lain}


def analisis(pesan, produk=None, kunci=KUNCI):
    return klien.post("/analyze", json={"message": pesan, "products": katalog() if produk is None else produk}, headers=kunci)


def jawab(intent, pesan, produk=None, **lain):
    return klien.post("/answer", json={"intent": intent, "message": pesan,
                                       "products": katalog() if produk is None else produk, **lain}, headers=KUNCI)


def uji(fungsi):
    try:
        fungsi()
        HASIL.append((fungsi.__name__, True, ""))
    except Exception:
        HASIL.append((fungsi.__name__, False, traceback.format_exc(limit=2)))
    return fungsi


@uji
def model_dimuat_sekali():
    klien.post("/predict", json={"text": "ada ukuran M nggak?"}, headers=KUNCI)
    analisis("kemeja sailor cream ada?")
    assert JUMLAH_MUAT == 1, f"model dimuat {JUMLAH_MUAT} kali"


@uji
def health_tanpa_kunci():
    assert klien.get("/health").json() == {"status": "ok"}


@uji
def predict_butuh_kunci():
    assert klien.post("/predict", json={"text": "halo"}).status_code == 401
    r = klien.post("/predict", json={"text": "Ada ukuran M nggak?"}, headers=KUNCI)
    assert r.status_code == 200 and r.json()["intent"] == "tanya_ukuran" and 0 <= r.json()["confidence"] <= 1


@uji
def analyze_tanpa_kunci_ditolak():
    for kunci in ({}, {"X-API-Key": "salah"}):
        r = analisis("halo", kunci=kunci)
        assert r.status_code == 401 and r.json() == {
            "success": False, "error": {"code": "UNAUTHORIZED", "message": "API key salah atau tidak ada."}}


@uji
def request_tidak_valid_ditolak():
    badan = [{"message": "", "products": []}, {"message": "   ", "products": []}, {"message": "a" * 501, "products": []},
             {"message": "halo"}, {"products": []},
             {"message": "halo", "products": [varian("P1", "Rok A", "Rok", -1, None)]},
             {"message": "halo", "products": [varian("P1", "Rok A", "Rok", 1, None), varian("P1", "Rok B", "Rok", 1, None)]}]
    for b in badan:
        r = klien.post("/analyze", json=b, headers=KUNCI)
        assert r.status_code == 422 and r.json()["error"]["code"] == "INVALID_REQUEST" and r.json()["success"] is False, b
    assert klien.post("/analyze", content="bukan json", headers=KUNCI).status_code == 422
    assert klien.post("/answer", json={"intent": "ngawur", "message": "halo", "products": []}, headers=KUNCI).status_code == 422


@uji
def skenario_a_produk_ditemukan():
    r = analisis("Kemeja sailor cream masih ada?").json()["data"]
    assert r["intent"] == "tanya_stok" and r["answer"] is None and r["correction"] is None
    e = r["entities"]
    assert e["status"] == "exact" and e["productId"] == "P016" and e["productName"] == "Kemeja Sailor Cream"
    assert sorted(e["groups"][0]) == ["P015", "P016", "P017", "P063"], e["groups"]
    assert e["colors"] == ["cream"] and e["sizes"] == []
    a = jawab("tanya_stok", "Kemeja sailor cream masih ada?").json()["data"]
    assert a["answer"].startswith("Stok Kemeja Sailor Cream tersisa") and a["llmUsed"] is False


@uji
def skenario_b_stok_kosong_dengan_varian_lain():
    produk = [varian("P015", "Kemeja Sailor Coklat", "Kemeja", 0, "Coklat"), varian("P016", "Kemeja Sailor Cream", "Kemeja", 3, "Cream")]
    r = jawab("tanya_stok", "Kemeja sailor coklat ada?", produk).json()["data"]
    assert r["answer"] == "Mohon maaf kak, Kemeja Sailor warna Coklat saat ini sedang kosong. Warna Cream masih tersedia ya kak.", r["answer"]


@uji
def skenario_c_ambigu():
    r = analisis("Outer-nya ready?").json()["data"]
    e = r["entities"]
    assert e["status"] == "ambiguous" and e["productId"] is None and e["productName"] is None
    assert sorted(e["groups"][0]) == ["P039", "P040", "P041"]
    assert "warna" in jawab(r["intent"], "Outer-nya ready?").json()["data"]["answer"]


@uji
def dua_produk_disebut_multiple():
    e = analisis("celana aladin sama outer cream ada?").json()["data"]["entities"]
    assert e["status"] == "multiple" and e["productId"] is None and len(e["groups"]) == 2


@uji
def produk_tidak_ada_not_found():
    e = analisis("gaun pesta merah ada?").json()["data"]["entities"]
    assert e["status"] == "not_found" and e["groups"] == []


@uji
def skenario_d_luar_konteks():
    r = analisis("Bisa COD?").json()["data"]
    assert r["intent"] == "luar_konteks" and r["correction"] == "layanan_toko" and r["subtype"] == "toko_tak_didukung"
    assert r["needsClarification"] is False and "admin" in r["answer"]


@uji
def skenario_e_confidence_rendah():
    r = analisis("kosong ga nih?").json()["data"]
    assert r["confidence"] < 0.35 and r["needsClarification"] is True and r["correction"] is None
    assert r["answer"] == "Maaf kak, bisa dijelaskan lagi pertanyaannya?" and r["subtype"] is None


@uji
def koreksi_harga():
    for pesan in ("Harga rok kaktus berapa", "rok kaktus brp"):
        r = analisis(pesan).json()["data"]
        assert r["intent"] == "luar_konteks" and r["correction"] == "harga" and r["needsClarification"] is False, pesan
        assert "admin" in r["answer"]
    r = analisis("Panjang celana aladin berapa cm?").json()["data"]
    assert r["correction"] is None, "pertanyaan ukuran tidak boleh dibelokkan"


@uji
def koreksi_tanpa_penanda():
    r = analisis("apa itu inflasi").json()["data"]
    assert r["intent"] == "luar_konteks" and r["correction"] == "tanpa_penanda" and r["subtype"] == "off_topic"
    assert "produk Halika.Clo" in r["answer"]


@uji
def sapaan_dan_off_topic_dijawab_langsung():
    r = analisis("Halo kak").json()["data"]
    assert r["intent"] == "luar_konteks" and r["subtype"] == "sapaan" and r["answer"].startswith("Halo kak")


@uji
def katalog_kosong_diproses():
    r = analisis("kemeja sailor cream ada?", produk=[]).json()
    assert r["success"] is True and r["data"]["entities"]["status"] == "not_found" and r["data"]["entities"]["groups"] == []
    a = jawab("tanya_stok", "kemeja sailor cream ada?", produk=[]).json()["data"]["answer"]
    assert "belum ada produk" in a, a


@uji
def isian_null_dijawab_belum_tercatat():
    produk = [varian("P1", "Rok Polos Hitam", "Rok", 5, "Hitam", size=None, material="Belum ditentukan")]
    assert "belum tercatat" in jawab("tanya_ukuran", "rok polos hitam ukurannya apa", produk).json()["data"]["answer"]
    assert "bahan belum tercatat" in jawab("tanya_warna_bahan", "bahan rok polos hitam apa", produk).json()["data"]["answer"]


@uji
def groups_memakai_parent_id_bila_ada():
    produk = [varian("A", "Kemeja Lurik Cream", "Kemeja", 2, "Cream", parentId="induk-1"),
              varian("B", "Kemeja Lurik Pink Soft", "Kemeja", 2, "Pink Soft", parentId="induk-1"),
              varian("C", "Kemeja Lurik Hijau", "Kemeja", 2, "Hijau", parentId="induk-2")]
    e = analisis("kemeja lurik cream ada?", produk).json()["data"]["entities"]
    assert e["status"] == "exact" and e["productId"] == "A" and e["groups"] == [["A", "B"]], e
    tanpa = [{k: v for k, v in p.items() if k != "parentId"} for p in produk]
    e = analisis("kemeja lurik cream ada?", tanpa).json()["data"]["entities"]
    assert e["groups"] == [["A", "B", "C"]], "tanpa parentId, keluarga dari nama tanpa warna"


@uji
def parent_id_hanya_memengaruhi_groups_bukan_jawaban():
    """Di database, tiap warna Outer adalah induk sendiri. groups mengikuti induk, jawaban tetap menyebut warna lain."""
    outer = [varian("P039", "Outer Abu", "Outer", 0, "Abu", parentId="u1"),
             varian("P040", "Outer Peach", "Outer", 3, "Peach", parentId="u2"),
             varian("P041", "Outer Tosca", "Outer", 2, "Tosca", parentId="u3")]
    e = analisis("outer abu ready?", outer).json()["data"]["entities"]
    assert e["status"] == "exact" and e["productId"] == "P039" and e["groups"] == [["P039"]], e
    assert jawab("tanya_stok", "outer abu ready?", outer).json()["data"]["answer"] == \
        "Mohon maaf kak, Outer warna Abu saat ini sedang kosong. Warna Peach dan Tosca masih tersedia ya kak."
    e = analisis("outernya ready?", outer).json()["data"]["entities"]
    assert e["status"] == "ambiguous" and sorted(e["groups"][0]) == ["P039", "P040", "P041"], e
    assert "warna" in jawab("tanya_stok", "outernya ready?", outer).json()["data"]["answer"]


@uji
def salam_hanya_di_pesan_pertama():
    produk = [varian("P1", "Rok Kaktus", "Rok", 4, "Hijau")]
    pertama = jawab("tanya_stok", "rok kaktus ada?", produk, isFirstMessage=True).json()["data"]["answer"]
    lanjut = jawab("tanya_stok", "rok kaktus ada?", produk).json()["data"]["answer"]
    assert pertama == "Halo kak! Stok Rok Kaktus tersisa 4 pcs.", pertama
    assert lanjut == "Stok Rok Kaktus tersisa 4 pcs.", lanjut


@uji
def llm_berhasil_dan_fallback_tercatat():
    produk = [varian("P1", "Rok Kaktus", "Rok", 4, "Hijau")]
    with mock.patch("chatbot._panggil_gemini", return_value="Stok Rok Kaktus tersisa 4 pcs ya kak."):
        os.environ["LLM_API_KEY"], os.environ["LLM_MODEL"] = "k", "m"
        r = jawab("tanya_stok", "rok kaktus ada?", produk).json()["data"]
        assert r["llmUsed"] is True and r["llmFallbackReason"] is None and r["answer"].endswith("ya kak.")
        with mock.patch("chatbot._panggil_gemini", return_value="Rok Kaktus masih tersedia banyak kak."):
            r = jawab("tanya_stok", "rok kaktus ada?", produk).json()["data"]
            assert r["llmUsed"] is False and r["llmFallbackReason"] == "angka_berubah" and "tersisa 4 pcs" in r["answer"]
    os.environ.pop("LLM_API_KEY"), os.environ.pop("LLM_MODEL")
    r = jawab("tanya_stok", "rok kaktus ada?", produk).json()["data"]
    assert r["llmUsed"] is False and r["llmFallbackReason"].startswith("env_belum_diatur")


@uji
def model_gagal_503_dan_error_internal_500():
    from fastapi import FastAPI
    from layanan_chatbot import buat_router

    def rusak(_):
        raise RuntimeError("model hilang")
    kecil = TestClient(FastAPI())
    kecil.app.include_router(buat_router(rusak))
    r = kecil.post("/analyze", json={"message": "halo", "products": []}, headers=KUNCI)
    assert r.status_code == 503 and r.json()["error"]["code"] == "MODEL_UNAVAILABLE"
    with mock.patch("layanan_chatbot.susun_jawaban", side_effect=RuntimeError("bug")):
        r = jawab("tanya_stok", "halo")
        assert r.status_code == 500 and r.json()["error"]["code"] == "INTERNAL_ERROR"
        assert "bug" not in r.text, "isi error internal tidak boleh bocor ke klien"


if __name__ == "__main__":
    gagal = [h for h in HASIL if not h[1]]
    for nama, ok, catatan in HASIL:
        print(("LOLOS " if ok else "GAGAL ") + nama + ("" if ok else "\n" + catatan))
    print(f"\n{len(HASIL) - len(gagal)} dari {len(HASIL)} uji lolos")
    sys.exit(1 if gagal else 0)
