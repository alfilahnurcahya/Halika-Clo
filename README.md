# Halika.Clo — Platform E-Commerce dengan Chatbot dan Dashboard Restock

> Capstone Project Asah 2026 led by Dicoding supported by GoTo · Tim **A26-CS057** · UMKM: **Halika.Clo** (fashion wanita)

Website responsif untuk Halika.Clo yang menyatukan **katalog produk dengan stok terpusat**, **halaman admin** untuk owner/co-owner, **chatbot** yang menjawab pertanyaan stok/ukuran/warna/bahan dari data stok asli, dan **dashboard restock** (produk paling sering ditanyakan dan stok menipis).

Hasil capstone adalah **prototype (MVP)** untuk demonstrasi dan validasi, belum untuk operasional penuh.

| Tautan                       | Alamat                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------------- |
| 🌐 Website                   | [ISI SETELAH DEPLOY: tautan frontend]                                                       |
| 🔌 API backend               | [ISI SETELAH DEPLOY: tautan backend]/api/v1/health                                          |
| 📘 Dokumentasi backend       | [backend/README.md](backend/README.md)                                                      |
| 🤖 API model intent          | [ISI TIM GEN AI: tautan layanan model]                                                      |
| 📦 File model (Google Drive) | [ISI TIM GEN AI: tautan Drive] (akses lihat dan unduh untuk capstone@student.devacademy.id) |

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

Kontrak antara backend dan layanan model: [ISI: tautan ke Kontrak API Model Intent].

### Alur chatbot

[ISI ALFILAH dan TIM GEN AI: ringkas alur sebenarnya, misalnya validasi pesan, klasifikasi intent, penyusunan jawaban dari data stok, penanganan layanan model mati, penyimpanan riwayat. Tulis hanya yang benar-benar diimplementasikan.]

## 3. Teknologi

| Bagian       | Teknologi                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------- |
| Frontend     | React 19, Vite (module bundler), Tailwind CSS, shadcn/ui + Radix UI, React Router, Axios                |
| Backend      | Node.js 22+, Express 4, Prisma ORM 7 (adapter PostgreSQL), autentikasi JWT dengan peran Owner dan Admin |
| Database     | PostgreSQL                                                                                              |
| Model intent | [ISI TIM GEN AI: bahasa, library, framework serving]                                                    |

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

[CEK ALFILAH: sesuaikan jika struktur setelah branch digabung ke main berbeda.]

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

[ISI TIM DATA SCIENCE dan ALFILAH: cara memuat data bersih ke database.]

## 6. Panduan penggunaan

> Tangkapan layar ditambahkan pada setiap langkah setelah aplikasi online.

### Untuk pelanggan

1. Buka website: [tautan]. Bisa dari komputer maupun ponsel.
2. **Melihat produk:** buka menu **Koleksi**. Gunakan kotak pencarian, kategori, dan filter untuk mempersempit pilihan. [TANGKAPAN LAYAR]
3. **Melihat detail:** klik produk. Pilih **warna** dan **ukuran**; ketersediaan stok tampil di bawahnya. [TANGKAPAN LAYAR]
4. **Bertanya ke chatbot:** klik tombol **Tanya Halika**, lalu tulis pertanyaan, misalnya _"Apakah ukuran M untuk blus linen warna putih masih tersedia?"_. Chatbot menjawab berdasarkan stok terbaru. Pertanyaan di luar topik toko akan ditolak dengan sopan. [TANGKAPAN LAYAR]
5. **Memesan:** klik **Pesan via WhatsApp**. Pesan berisi nama produk, warna, dan ukuran akan terisi otomatis, dan pembayaran dilakukan melalui WhatsApp bersama penjual. [TANGKAPAN LAYAR]

### Untuk admin (owner dan co-owner)

1. Buka `[tautan website]/admin`, lalu login dengan akun admin. (Akun diminta melalui kanal terbatas.) [TANGKAPAN LAYAR]
2. **Mengelola produk dan stok:** [ISI sesuai menu admin yang ada]. Setelah disimpan, muncul pesan berhasil dan stok yang tampil di katalog serta jawaban chatbot ikut berubah. [TANGKAPAN LAYAR]
3. **Membaca dashboard:** [ISI sesuai tampilan]. Dashboard menunjukkan produk yang paling sering ditanyakan dan produk dengan stok menipis. [TANGKAPAN LAYAR]

### Arti pesan yang mungkin muncul

| Pesan                             | Artinya                                   | Yang dilakukan                                                        |
| --------------------------------- | ----------------------------------------- | --------------------------------------------------------------------- |
| Data gagal dimuat                 | Website tidak berhasil menghubungi server | Coba muat ulang beberapa saat lagi; jika berulang, hubungi pengelola. |
| [ISI pesan login gagal]           | [ISI]                                     | [ISI]                                                                 |
| [ISI pesan simpan berhasil/gagal] | [ISI]                                     | [ISI]                                                                 |

## 7. Pengujian

Catatan pengujian: [ISI: tautan Google Sheets pengujian]. Ringkasan hasil ada pada Project Brief, bagian 5.

## 8. Sumber data dan aset

- [ISI TIM DATA SCIENCE: sumber, jenis (primer UMKM / publik / dummy), dan izin penggunaan setiap dataset.]
- Data produk contoh yang berlabel dummy tidak merepresentasikan data operasional Halika.Clo.
- Foto produk: [ISI: sumber dan izin. Foto placeholder dari Unsplash (Unsplash License) harus diganti foto Halika.Clo yang sudah diizinkan owner, atau dicantumkan jika masih dipakai.]
- Nomor WhatsApp dan akun TikTok yang tampil di website digunakan atas izin owner. [KONFIRMASI DULU DENGAN OWNER]

## 9. Tim

| Nama                       | Learning path          | Tanggung jawab                                                                                                                                     |
| -------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Zelta Mylya Suwondo        | Full-stack (Front-End) | Katalog, detail produk, pencarian dan filter, umpan balik aksi, tampilan dashboard, desain UI                                                      |
| Alfilah Nurcahya           | Full-stack (Back-End)  | Autentikasi Owner/Admin, manajemen produk, varian, dan stok, REST API, database PostgreSQL [ISI: integrasi model dan deploy bila sudah dikerjakan] |
| Mochammad Gheron Shaquille | Gen AI                 | [ISI]                                                                                                                                              |
| Angelia Salsabila          | Gen AI                 | [ISI]                                                                                                                                              |
| Nita Rahmawati             | Data Science           | [ISI]                                                                                                                                              |
| Daffa Taufiqulhafizh       | Data Science           | [ISI]                                                                                                                                              |
