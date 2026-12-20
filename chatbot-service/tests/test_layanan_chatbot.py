import os
import sys
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from layanan_chatbot import buat_router

os.environ["AI_SERVICE_KEY"] = "kunci-uji"

PRODUCT_ID = "11111111-1111-4111-8111-111111111111"
VARIANT_CREAM = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1"
VARIANT_PINK = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2"


def varian(variant_id, name, color, stock):
    return {
        "productId": PRODUCT_ID,
        "variantId": variant_id,
        "productName": "Kemeja Sailor",
        "variantName": name,
        "category": "Kemeja",
        "stock": stock,
        "color": color,
        "size": "All Size",
        "model": "Sailor",
        "motif": None,
        "material": None,
    }


CATALOG = [
    varian(VARIANT_CREAM, "Kemeja Sailor Cream", "Cream", 3),
    varian(VARIANT_PINK, "Kemeja Sailor Pink", "Pink", 0),
]


def prediksi(teks):
    return "tanya_stok", 0.495


app = FastAPI()
app.include_router(buat_router(prediksi))
client = TestClient(app)
HEADERS = {"X-API-Key": "kunci-uji"}


def test_analyze_mengembalikan_confidence_mentah_dan_uuid_exact():
    response = client.post(
        "/analyze",
        json={"message": "Kemeja Sailor Cream masih ada?", "products": CATALOG},
        headers=HEADERS,
    )

    assert response.status_code == 200
    data = response.json()["data"]
    assert data["confidence"] == 0.495
    assert data["entities"]["status"] == "exact"
    assert data["entities"]["productId"] == PRODUCT_ID
    assert data["entities"]["variantId"] == VARIANT_CREAM
    assert data["entities"]["groups"] == [[VARIANT_CREAM, VARIANT_PINK]]
    assert data["entities"]["matchedVariantIds"] == [VARIANT_CREAM]


def test_analyze_ambiguous_mempertahankan_product_id_induk():
    response = client.post(
        "/analyze",
        json={"message": "Kemeja Sailor ada?", "products": CATALOG},
        headers=HEADERS,
    )

    assert response.status_code == 200
    entities = response.json()["data"]["entities"]
    assert entities["status"] == "ambiguous"
    assert entities["productId"] == PRODUCT_ID
    assert entities["variantId"] is None
    assert entities["variantName"] is None


def test_katalog_kosong_menghasilkan_not_found():
    response = client.post(
        "/analyze",
        json={"message": "Kemeja Sailor ada?", "products": []},
        headers=HEADERS,
    )

    assert response.status_code == 200
    entities = response.json()["data"]["entities"]
    assert entities["status"] == "not_found"
    assert entities["groups"] == []
    assert entities["matchedVariantIds"] == []
    assert entities["productId"] is None
    assert entities["variantId"] is None


def test_variant_id_duplikat_ditolak():
    duplicate = [CATALOG[0], {**CATALOG[1], "variantId": VARIANT_CREAM}]
    response = client.post(
        "/analyze", json={"message": "halo", "products": duplicate}, headers=HEADERS
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "INVALID_REQUEST"


def test_product_id_boleh_berulang():
    response = client.post(
        "/analyze",
        json={"message": "Kemeja Sailor Cream ada?", "products": CATALOG},
        headers=HEADERS,
    )
    assert response.status_code == 200


def test_api_key_diperlukan():
    response = client.post("/analyze", json={"message": "halo", "products": []})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHORIZED"


def test_message_dibatasi_500_karakter():
    response = client.post(
        "/analyze", json={"message": "x" * 501, "products": []}, headers=HEADERS
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "INVALID_REQUEST"


def test_answer_mengembalikan_template_jika_llm_tidak_tersedia(monkeypatch):
    def gagal(*args, **kwargs):
        return args[0], "llm_timeout"

    monkeypatch.setattr("layanan_chatbot.rapikan_llm", gagal)
    response = client.post(
        "/answer",
        json={
            "intent": "tanya_stok",
            "message": "Kemeja Sailor Cream masih ada?",
            "isFirstMessage": False,
            "products": CATALOG,
        },
        headers=HEADERS,
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert "tersisa 3 pcs" in data["answer"]
    assert data["llmUsed"] is False
    assert data["llmFallbackReason"] == "llm_timeout"


def test_prediksi_intent_mengirim_teks_asli_dan_model_api_key(monkeypatch):
    import json
    import chatbot

    monkeypatch.setattr(chatbot, "MODEL_API_URL", "https://model.example")
    monkeypatch.setattr(chatbot, "MODEL_API_TIMEOUT", 5)
    monkeypatch.setenv("MODEL_API_KEY", "key-model-uji")

    class FakeResponse:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def read(self):
            return json.dumps({"intent": "tanya_stok", "confidence": 0.495}).encode()

    captured = {}

    def fake_urlopen(request, timeout):
        captured["request"] = request
        captured["timeout"] = timeout
        return FakeResponse()

    monkeypatch.setattr(chatbot.urllib.request, "urlopen", fake_urlopen)
    assert chatbot.prediksi_intent("Kemeja Sailor Cream READY?") == (
        "tanya_stok",
        0.495,
    )
    request = captured["request"]
    assert request.get_header("X-api-key") == "key-model-uji"
    assert json.loads(request.data) == {"text": "Kemeja Sailor Cream READY?"}
