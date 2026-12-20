# Kontrak API Halika.Clo

> Disepakati di Minggu 1 oleh tim Full-Stack, Gen AI, dan Data Science (Side Quest: "Menyepakati kontrak API atau format data sebelum pengembangan").
> Ubah dokumen ini lebih dulu **sebelum** mengubah kode jika ada perubahan kontrak.

## 1. Arsitektur singkat

```
Browser (React, Vite)  --Axios-->  Backend Express (/api/v1)  --HTTP-->  API Model Gen AI (FastAPI/Flask)
                                         |                    \--HTTP-->  LLM API proprietary (opsional)
                                         v
                                       MySQL
```

- Frontend **tidak pernah** memanggil API model atau LLM secara langsung. URL & API key hanya ada di `.env` backend.
- Format respons backend selalu:

```json
{ "status": "success", "message": "...", "data": { } }
{ "status": "fail",    "message": "Pesan yang bisa dibaca pengguna", "errors": [ { "field": "price", "message": "..." } ] }
```

| Kode      | Arti                                      |
| --------- | ----------------------------------------- |
| 200 / 201 | Berhasil                                  |
| 400       | Input tidak valid (validasi Joi)          |
| 401       | Belum login / token tidak valid           |
| 404       | Data tidak ditemukan                      |
| 409       | Data bentrok (mis. nama produk sudah ada) |
| 429       | Terlalu banyak permintaan                 |
| 500       | Kesalahan server                          |

---

## 2. Kontrak Backend ↔ API Model (tanggung jawab Gen AI)

### `POST {ML_API_URL}/predict-intent`

Request:

```json
{ "text": "aruna linen dress ukuran M masih ada?" }
```

Response 200:

```json
{ "intent": "tanya_stok", "confidence": 0.91 }
```

Field opsional yang boleh ditambahkan tim Gen AI (backend akan memakainya bila ada):

```json
{ "intent": "tanya_stok", "confidence": 0.91, "entities": { "size": "M", "color": null } }
```

Label intent (minimal 4, wajib persis seperti ini — huruf kecil, snake_case):

| Intent                     | Contoh pertanyaan                               |
| -------------------------- | ----------------------------------------------- |
| `tanya_stok`               | "Aruna dress M masih ready?"                    |
| `tanya_ukuran`             | "Senja blouse ada size XL?"                     |
| `tanya_warna_bahan`        | "Kirana floral bahannya apa?", "Warna apa aja?" |
| `di_luar_konteks`          | "Siapa presiden Indonesia?"                     |
| `sapaan` _(opsional)_      | "Halo kak"                                      |
| `rekomendasi` _(opsional)_ | "Ada dress warna sage?"                         |

Error:

- `422` jika `text` kosong → backend sudah memvalidasi lebih dulu, jadi seharusnya tidak terjadi.
- Timeout backend: `ML_API_TIMEOUT_MS` (default 5000 ms). Jika timeout/error, backend memakai **klasifikasi cadangan berbasis kata kunci** dan mencatat `intent_source = "fallback"`.

Untuk pengembangan sebelum model siap, jalankan mock: `node tools/mock-ml-api.js` (port 8000).

---

## 3. Endpoint Backend (dipakai Frontend)

Base URL: `{VITE_API_BASE_URL}` = `https://<backend>/api/v1`

### Publik

| Method | Endpoint            | Keterangan                                                                                                                         |
| ------ | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/health`           | Cek server & database                                                                                                              |
| GET    | `/products`         | Katalog. Query: `search`, `category`, `size`, `color`, `inStock=true`, `sort=newest\|price_asc\|price_desc\|name`, `page`, `limit` |
| GET    | `/products/filters` | Daftar kategori, ukuran, warna untuk filter                                                                                        |
| GET    | `/products/:slug`   | Detail produk + varian stok                                                                                                        |
| POST   | `/chat`             | Kirim pertanyaan ke chatbot                                                                                                        |

`POST /chat` request:

```json
{ "message": "aruna linen dress M masih ada?", "sessionId": "c1a2b3..." }
```

Response:

```json
{
  "status": "success",
  "data": {
    "reply": "Aruna Linen Dress ukuran M masih tersedia: Oatmeal 6 pcs, Dusty Pink 3 pcs.",
    "intent": "tanya_stok",
    "confidence": 0.91,
    "intentSource": "model",
    "llmUsed": false,
    "products": [{ "id": 1, "name": "Aruna Linen Dress", "slug": "aruna-linen-dress", "price": 489000, "imageUrl": "...", "totalStock": 15 }]
  }
}
```

### Admin (header `Authorization: Bearer <token>`)

| Method | Endpoint                                  | Keterangan                                     |
| ------ | ----------------------------------------- | ---------------------------------------------- |
| POST   | `/auth/login`                             | `{ email, password }` → `{ token, user }`      |
| GET    | `/auth/me`                                | Profil admin yang login                        |
| GET    | `/admin/products`                         | Semua produk (termasuk nonaktif)               |
| POST   | `/products`                               | Tambah produk + varian                         |
| PUT    | `/products/:id`                           | Ubah produk + varian                           |
| DELETE | `/products/:id`                           | Hapus produk                                   |
| PATCH  | `/products/:id/variants/:variantId/stock` | `{ stock }` ubah stok cepat                    |
| GET    | `/chat/logs`                              | Riwayat chat. Query: `intent`, `page`, `limit` |
| GET    | `/analytics/summary`                      | Ringkasan dashboard restock                    |

### GET `/analytics/summary`

Endpoint untuk mengambil ringkasan stok dan aktivitas chatbot pada Dashboard Admin.

**Autentikasi**

Wajib menggunakan header:

`Authorization: Bearer <token>`

Hanya admin terautentikasi yang dapat mengakses endpoint ini.

**Query Parameter**

| Parameter | Tipe    | Wajib | Keterangan                                             |
| --------- | ------- | ----- | ------------------------------------------------------ |
| `days`    | Integer | Tidak | Periode laporan: 7, 30, atau 90 hari. Default 30 hari. |

Contoh request:

`GET /analytics/summary?days=30`

Base URL lengkap lokal:

`http://localhost:5000/api/v1/analytics/summary?days=30`

**Definisi Metrik**

| Field                      | Sumber dan definisi                                                    |
| -------------------------- | ---------------------------------------------------------------------- |
| `periodDays`               | Periode laporan yang dipilih.                                          |
| `lowStockThreshold`        | Batas stok rendah, default 5 pcs.                                      |
| `stock.activeProducts`     | Jumlah produk dengan status ACTIVE.                                    |
| `stock.totalStock`         | Total stok dari seluruh varian aktif milik produk ACTIVE.              |
| `stock.lowStockVariants`   | Jumlah varian aktif dengan stok 1–5 pcs.                               |
| `stock.outOfStockVariants` | Jumlah varian aktif dengan stok 0.                                     |
| `chat.totalChats`          | Jumlah ChatSession yang dibuat selama periode laporan.                 |
| `chat.avgResponseMs`       | Rata-rata responseTimeMs pada pesan USER, nilai NULL diabaikan.        |
| `chat.outOfContext`        | Jumlah pesan USER dengan intent `luar_konteks` atau `di_luar_konteks`. |
| `chat.fallbackCount`       | Jumlah pesan ASSISTANT dengan llmFallbackReason tidak NULL.            |

**Definisi Array Response**

| Field             | Isi                                                                                                                              |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `restockPriority` | Maksimal 5 produk dengan varian stok rendah atau habis, diurutkan menurut jumlah pertanyaan dan stok terendah.                   |
| `topAsked`        | Maksimal 5 produk yang paling sering ditanyakan berdasarkan productId pada pesan USER.                                           |
| `intents`         | Jumlah pesan USER berdasarkan intent yang tidak NULL.                                                                            |
| `lowStock`        | Daftar varian aktif milik produk ACTIVE dengan stok 0–5 pcs.                                                                     |
| `chatsPerDay`     | Jumlah sesi chat per hari selama 7 hari kalender terakhir di zona waktu Asia/Jakarta. Tanggal tanpa chat tetap memiliki count 0. |
| `insights`        | Saat ini bernilai NULL karena integrasi insight Data Science belum tersedia.                                                     |

**Contoh Response Berhasil**

```json
{
  "success": true,
  "message": "Analytics summary retrieved successfully.",
  "data": {
    "periodDays": 30,
    "lowStockThreshold": 5,
    "stock": {
      "activeProducts": 0,
      "totalStock": 0,
      "lowStockVariants": 0,
      "outOfStockVariants": 0
    },
    "chat": {
      "totalChats": 0,
      "avgResponseMs": 0,
      "outOfContext": 0,
      "fallbackCount": 0
    },
    "restockPriority": [],
    "topAsked": [],
    "intents": [],
    "lowStock": [],
    "chatsPerDay": [],
    "insights": null
  }
}
```

Nilai di atas merupakan contoh ketika belum ada data yang memenuhi metrik.

**Struktur Elemen Array**

`restockPriority`:

- `productId`
- `name`
- `reason`

`topAsked`:

- `productId`
- `name`
- `askCount`

`intents`:

- `intent`
- `count`

`lowStock`:

- `variantId`
- `productId`
- `name`
- `size`
- `color`
- `stock`

`chatsPerDay`:

- `day` dengan format `YYYY-MM-DD`
- `count`

**Kemungkinan HTTP Error**

| HTTP Status | Keterangan                                                      |
| ----------- | --------------------------------------------------------------- |
| 400         | Parameter days tidak valid; hanya 7, 30, atau 90 yang diterima. |
| 401         | Token tidak tersedia atau tidak valid.                          |
| 403         | Pengguna tidak memiliki hak akses admin.                        |
| 500         | Terjadi kesalahan internal saat mengambil data analytics.       |

Body `POST/PUT /products`:

```json
{
  "name": "Aruna Linen Dress",
  "category": "Dress",
  "description": "Dress linen ...",
  "material": "Linen",
  "price": 489000,
  "imageUrl": "https://...",
  "isActive": true,
  "variants": [{ "size": "M", "color": "Oatmeal", "stock": 6 }]
}
```

---

## 4. Kontrak data dari tim Data Science

1. **Data produk bersih** → format CSV `products_clean.csv` (`name, category, material, price, description`) dan `variants_clean.csv` (`product_name, size, color, stock`). Diimpor ke MySQL oleh Full-Stack (lihat `backend/scripts/import-csv.js`).
2. **Dataset intent** → `intent_dataset.csv` dengan kolom `text, intent, source` (`source` = `real` / `dummy`). Dipakai tim Gen AI.
3. **Insight & rekomendasi untuk dashboard** → `backend/src/data/insights.json`:

```json
{
  "generatedAt": "2026-12-05",
  "dataSource": "Pembukuan Halika.Clo Okt–Nov 2026 (sudah dibersihkan) + riwayat chat",
  "insights": [{ "title": "Dress paling sering ditanyakan", "detail": "...", "recommendation": "..." }]
}
```
