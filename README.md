# Halika.Clo — Platform E-Commerce dengan Chatbot dan Dashboard Restock

> Capstone Project Asah 2026 led by Dicoding supported by GoTo · Tim **A26-CS057** · UMKM: **Halika.Clo** (fashion wanita)

Website responsif untuk Halika.Clo yang menyatukan **katalog produk dengan stok terpusat**, **halaman admin** untuk owner/co-owner, **chatbot** yang menjawab pertanyaan stok/ukuran/warna/bahan dari data stok asli, dan **dashboard restock** (produk paling sering ditanyakan dan stok menipis).

Hasil capstone adalah **prototype (MVP)** untuk demonstrasi dan validasi, belum untuk operasional penuh.

| Tautan                       | Alamat                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------------- |
| 🌐 Website                   | https://halika-clo-frontend.onrender.com/                                                       |
| 🔌 API backend               | https://halika-clo-backend.onrender.com//api/v1/health                                          |
| 📘 Dokumentasi backend       | [backend/README.md](backend/README.md)                                                      |
| 🤖 API model intent          | [ISI TIM GEN AI: tautan layanan model]                                                      |
| 📦 File model (Google Drive) | [ISI TIM GEN AI: tautan Drive] (akses lihat dan unduh untuk capstone@student.devacademy.id) |
| 📊 Dokumentasi data | [data-science/README.md](data-science/README.md) |


Akun admin demo **tidak ditulis di sini**. Akses diberikan kepada asesor melalui kanal terbatas.

---

## 1. Masalah dan peran solusi

- Stok dicatat manual di Google Sheets dan Excel yang sulit disamakan → **stok terpusat** di database PostgreSQL, dikelola dari halaman admin.
- Pertanyaan pelanggan (ukuran, warna, bahan, ketersediaan) dibalas manual oleh owner dan sering terlambat saat live TikTok → **chatbot** menjawab dari data stok terbaru dan menolak pertanyaan di luar konteks toko.
- Owner sulit melihat produk yang perlu di-restock → **dashboard** menampilkan analisis dari riwayat pertanyaan dan data stok.

Pengguna sasaran: calon pelanggan (mencari dan memilih produk) serta owner dan co-owner sebagai admin.

> Catatan: Project Plan menuliskan MySQL, tetapi tim memakai **PostgreSQL** pada implementasi akhir.

## 2. Arsitektur (decoupled)

```
┌────────────────────┐   Axios (REST)   ┌──────────────────────┐   HTTP   ┌──────────────────────────┐
│ frontend/          │ ───────────────▶ │ Backend (Express)    │ ───────▶ │ Layanan model (FastAPI)  │
│ React + Vite       │                  │ /api/v1              │          │ tim Gen AI               │
│ Tailwind + shadcn  │ ◀─────────────── │ PostgreSQL           │ ◀─────── │                          │
└────────────────────┘                  └──────────────────────┘          └──────────────────────────┘
```

Frontend **tidak memanggil layanan model secara langsung**. Hanya backend yang berkomunikasi dengan layanan model, sehingga URL dan kunci akses tetap berada di sisi server.

Kontrak antara backend dan layanan model:
1. Endpoint: alamat API yang disediakan AI, misalnya /analyze dan /answer.
2. HTTP Method: jenis permintaan, seperti GET atau POST.
3. Request: format data yang dikirim Backend ke AI, misalnya pesan pengguna dan informasi konteks.
4. Response: format hasil yang dikembalikan AI, misalnya intent, tingkat kepercayaan, hasil ekstraksi produk, dan jawaban.
5. Autentikasi: mekanisme pengamanan komunikasi menggunakan API Key melalui header X-API-Key.

### Alur chatbot

Alur chatbot dimulai dengan validasi pesan pengguna oleh backend, kemudian sistem menyiapkan konteks informasi produk, varian, ukuran, warna, dan stok dari database PostgreSQL. Backend telah menyiapkan mekanisme komunikasi dengan layanan AI untuk analisis intent dan penyusunan jawaban. Jika layanan AI tidak tersedia, sistem memberikan respons fallback. Pesan pengguna dan respons chatbot, termasuk fallback, disimpan sebagai riwayat percakapan yang dapat dipantau admin.

## 3. Teknologi

| Bagian       | Teknologi                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------- |
| Frontend     | React 19, Vite (module bundler), Tailwind CSS, shadcn/ui + Radix UI, React Router, Axios                |
| Backend      | Node.js 22+, Express 4, Prisma ORM 7 (adapter PostgreSQL), autentikasi JWT dengan peran Owner dan Admin |
| Database     | PostgreSQL                                                                                              |
| Model intent |                                                     |

### Checklist teknis

Rincian status dan bukti per item ada pada **Project Brief, bagian 4**. Ringkasan dari sisi Full-stack:

**Main Quest Full-stack:** satu masalah UMKM yang jelas · minimal 2 fitur utama · respons sesuai input pengguna · umpan balik atas aksi · panduan penggunaan (bagian 6 di bawah) · dapat dibuka di browser dan ponsel tanpa menjalankan kode lokal.

**Side Quest Full-stack yang dikerjakan:** arsitektur decoupled via Axios · Vite · Tailwind CSS dengan shadcn/ui dan Radix UI · RESTful API Express dengan prefix `/api/v1` · penyimpanan persisten PostgreSQL (Prisma) · [ISI ALFILAH: validasi skema dan riwayat inferensi Gen AI, hanya jika memang sudah ada].

### Keputusan desain UI

Palet **ivory–cream–cokelat–rose** dipilih agar sesuai dengan citra butik busana perempuan yang hangat dan elegan. **Playfair Display** dipakai untuk judul agar terasa seperti butik, dan **DM Sans** untuk teks agar mudah dibaca di layar ponsel. Halaman keranjang, checkout, dan akun customer tidak dibangun karena pembayaran di luar cakupan proyek; pemesanan diarahkan ke **WhatsApp**.

## 4. Struktur repository

```
frontend/
└── src/
    ├── components/ui/    komponen shadcn (Radix UI)
    ├── components/       layout, chat, admin, katalog
    ├── pages/            Home, Catalog, ProductDetail, About, admin/*
    ├── lib/api.js        instance Axios dan wrapper endpoint
    └── context/          AuthContext (login admin)
backend/
├── prisma/               schema dan migration PostgreSQL
├── scripts/              bootstrap Owner dan pengaturan peran admin
├── src/                  server, routes, controllers, services, repositories, validators
├── tests/
└── README.md             dokumentasi backend (instalasi, environment, migration, API)
```


## 5. Menjalankan secara lokal

Prasyarat: Node.js 22+ (backend) dan PostgreSQL.

**Backend:** langkah lengkap (environment, migration, pembuatan akun Owner, dan menjalankan server) ada di [`backend/README.md`](backend/README.md). Ringkasnya: instal dependency dengan `npm ci`, buat Prisma Client dengan `npm run prisma:generate`, terapkan migration, buat akun Owner dengan `node scripts/create-admin.js`, lalu `npm start`. Server berjalan di port **5000** (`http://localhost:5000/api/v1/health`). Variabel `CORS_ORIGINS` di backend harus memuat alamat frontend, misalnya `http://localhost:5173`. [CEK ALFILAH: pastikan langkah migration dan data awal produk sudah tepat.]

**Frontend** (terminal baru):

```bash
cd frontend
copy .env.example .env      # Windows. macOS/Linux: cp .env.example .env
npm install
npm run dev                 # http://localhost:5173
```

Isi `frontend/.env` (jangan di-commit, berisi nilai milik tim):

```
VITE_API_BASE_URL=http://localhost:5000/api/v1
VITE_WHATSAPP_NUMBER=         # format 62xxxxxxxxxxx, tanpa tanda +
VITE_TIKTOK_URL=
```

Nilai `VITE_*` terbaca hanya saat Vite dijalankan, jadi restart `npm run dev` setelah mengubah `.env`. Nilai ini ikut tertanam di hasil build, sehingga **jangan memasukkan kunci rahasia**.

### Model intent

[ISI TIM GEN AI: cara mengunduh dan menjalankan model.]

### Data
Data bersih produk dan penjualan ada di `data-science/data_bersih/` (`produk_bersih.csv`, `penjualan_bersih.csv`). Proses pengolahan lengkap ada di `data-science/notebook/Notebook_Halika_Clo.ipynb`.

Data awal untuk database ada di `backend/prisma/seed-data/halika-clo-seed-data.json` dan dimuat oleh `backend/prisma/seed.js`. Seed ini hanya untuk development, jangan dijalankan pada database production.

## 6. Panduan penggunaan

### Untuk pelanggan

1. Buka website: [tautan]. Bisa dari komputer maupun ponsel.
2. **Melihat produk:** buka menu **Koleksi**. Gunakan kotak pencarian, kategori, dan filter untuk mempersempit pilihan. 
3. **Melihat detail:** klik produk. Pilih **warna** dan **ukuran**; ketersediaan stok tampil di bawahnya. 
4. **Bertanya ke chatbot:** klik tombol **Tanya Halika**, lalu tulis pertanyaan, misalnya *"Apakah ukuran M untuk blus linen warna putih masih tersedia?"*. Chatbot menjawab berdasarkan stok terbaru. Pertanyaan di luar topik toko akan ditolak dengan sopan. 
5. **Memesan:** klik **Pesan via WhatsApp**. Pesan berisi nama produk, warna, dan ukuran akan terisi otomatis, dan pembayaran dilakukan melalui WhatsApp bersama penjual. 

### Untuk admin (owner dan co-owner)
1. Buka `https://halika-clo-frontend.onrender.com/admin`, lalu login dengan akun admin. (Akun diminta melalui kanal terbatas.) 
2. **Mengelola produk dan stok:** [ISI sesuai menu admin yang ada]. Setelah disimpan, muncul pesan berhasil dan stok yang tampil di katalog serta jawaban chatbot ikut berubah. 
3. **Membaca dashboard:** [ISI sesuai tampilan]. Dashboard menunjukkan produk yang paling sering ditanyakan dan produk dengan stok menipis.

### Arti pesan yang mungkin muncul
| Pesan | Artinya | Yang dilakukan |
|---|---|---|
| Data gagal dimuat | Website tidak berhasil menghubungi server | Muat ulang halaman beberapa saat lagi; jika berulang, hubungi pengelola. |
| Email atau password salah | Email atau password yang diisi tidak cocok | Periksa tulisannya lalu coba lagi. Jika lupa, minta bantuan pengelola. |
| Selamat datang, [nama admin] | Login berhasil | Lanjutkan ke Dashboard. |
| Produk berhasil ditambahkan | Produk baru sudah tersimpan | Cek produknya di daftar "Produk & Stok" dan di katalog toko. |

## 7. Pengujian

Pengujian dilakukan secara manual pada aplikasi yang sudah online. Skenario, hasil, dan bukti pengujian dirangkum pada Project Brief, bagian 5 (Ringkasan Pengujian dan Evaluasi).

## 8. Sumber data dan aset

* Data pembukuan produk dan penjualan berasal dari pemilik Halika.Clo dengan izin pemilik (`Data_Mentah_HALIKA_CLO.xlsx`), lalu diolah menjadi 63 produk dan 86 transaksi bersih.
* Sebagian atribut produk (model, motif, warna, bahan; 110 sel) diisi data dummy dan ditandai pada kolom `*_dummy`. Batas minimum stok 3 adalah asumsi tim.
* Riwayat pertanyaan pelanggan (100 baris) adalah data dummy, sehingga analisis "produk paling sering ditanyakan" belum menggambarkan perilaku pelanggan sebenarnya.
* Dataset intent chatbot: 237 pertanyaan (179 latih, 58 uji) dengan 4 label.
* Rincian dan keterbatasan data: [data-science/README.md](data-science/README.md)

## 9. Tim

| Nama                       | Learning path          | Tanggung jawab                                                                                                                                     |
| -------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Zelta Mylya Suwondo        | Full-stack (Front-End) | Katalog, detail produk, pencarian dan filter, umpan balik aksi, tampilan dashboard, desain UI                                                      |
| Alfilah Nurcahya           | Full-stack (Back-End)  | Autentikasi Owner/Admin, manajemen produk, varian, dan stok, REST API, database PostgreSQL [ISI: integrasi model dan deploy bila sudah dikerjakan] |
| Mochammad Gheron Shaquille | Gen AI                 | Model klasifikasi intent buatan sendiri (preprocessing, perbandingan model dengan F1-score), REST API serving model, README Gen AI                                                                                                                                               |
| Angelia Salsabila          | Gen AI                 | Ekstraksi produk, logika jawaban chatbot dari data stok dan penolakan di luar konteks, fitur generatif perapi jawaban dengan jawaban cadangan, penyimpanan riwayat chat                                                                                                                                              |
| Nita Rahmawati             | Data Science           | Pengolahan data (gathering, assessing, cleaning), analisis stok menipis dan produk sering ditanyakan                                                                                                                                              |
| Daffa Taufiqulhafizh       | Data Science           | Dataset intent berlabel, penyediaan data untuk tim lain, kamus data                                                                                                                                              |
