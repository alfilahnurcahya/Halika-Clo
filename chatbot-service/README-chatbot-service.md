# Halika.Clo — chatbot-service

Service ini menyediakan `GET /health`, `POST /analyze`, dan `POST /answer`. Endpoint `/predict` berada di service Gheron (`model-service`) dan dipanggil oleh `chatbot.py` melalui HTTP.

## Konfigurasi

Salin `env.example` menjadi `.env`, lalu isi:

- `MODEL_API_URL`: URL dasar deployment `model-service`, tanpa akhiran `/predict`. Kosong = `/analyze` menjawab 503 `MODEL_UNAVAILABLE`.
- `MODEL_API_KEY`: API key yang sama dengan konfigurasi Gheron; dikirim sebagai header `X-API-Key` ke `/predict`.
- `AI_SERVICE_KEY`: API key untuk request Backend ke `/analyze` dan `/answer`.
- `LLM_API_KEY`, `LLM_MODEL`, `LLM_TIMEOUT`: konfigurasi Gemini. Kegagalan Gemini menggunakan template.

Ambang confidence (0.35) ada di `config.py`, bukan di `.env`.

`MODEL_API_KEY` dan `AI_SERVICE_KEY` memiliki tujuan berbeda. Jangan commit `.env`.

## Menjalankan service

```bash
python -m pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000   # hosting: --port $PORT
```

Backend memanggil `/analyze` dan `/answer`. Frontend tidak memanggil service ini secara langsung.

## Pengujian

```bash
python -m pip install -r requirements-dev.txt
pytest -q
```

Atau jalankan `python uji_layanan.py`.

Pengujian kontrak menggunakan prediksi intent tiruan agar tidak membutuhkan deployment `model-service` maupun API Gemini.

## Pengujian lokal berbasis CSV

`chatbot_lokal.py` dan `uji_ekstraksi.py` hanya untuk pengujian lokal. Keduanya dapat menggunakan `produk_bersih.csv` dengan header V2. Data CSV dan `.env` tidak disertakan dalam repository.
