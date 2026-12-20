# Halika.Clo: Pengolahan Data dan Analisis Bisnis

Folder ini berisi data mentah, data bersih, data dictionary, dan notebook pengolahan data untuk **Halika.Clo**, UMKM fashion wanita di Jatiasih, Bekasi. Pekerjaan ini adalah bagian Data Science dari Capstone Project **Asah 2026 (Dicoding x GoTo)**, tim **A26-CS057 "Lembaga yang Penting Kelar"**.

Capstone tim membangun website katalog dengan chatbot dan dashboard admin untuk Halika.Clo. Bagian data di folder ini menyiapkan data produk dan penjualan yang bersih, lalu menjawab dua pertanyaan bisnis:

1. Produk apa yang stoknya menipis atau habis?
2. Produk apa yang paling sering ditanyakan pelanggan?

> **Penting:** sebagian atribut produk dan seluruh riwayat pertanyaan pelanggan adalah **data dummy**. Lihat bagian [Keterbatasan Data](#keterbatasan-data) sebelum memakai hasilnya.

## Struktur Folder

```
data-science/
├── dataset/
│   ├── Data_Mentah_HALIKA_CLO.xlsx
│   ├── dataset_riwayat_pertanyaan_katalog.csv
│   └── halikaclo_intent_dataset.xlsx
├── data_bersih/
│   ├── Data_Bersih_HALIKA_CLO.xlsx
│   ├── produk_bersih.csv
│   ├── penjualan_bersih.csv
│   ├── pemetaan_nama_produk.csv
│   ├── log_pengisian_dummy.csv
│   ├── koreksi_terkonfirmasi.csv
│   ├── ringkasan.csv
│   ├── stok_menipis.csv
│   ├── produk_sering_ditanyakan.csv
│   └── varian_sering_ditanyakan.csv
├── data_dictionary/
│   ├── Data_Dictionary_HALIKA_CLO.docx
│   └── Data_Dictionary_HALIKA_CLO.pdf
└── notebook/
    └── Notebook_Halika_Clo.ipynb
```

## Isi Data

### `dataset/`

| File | Isi |
|---|---|
| `Data_Mentah_HALIKA_CLO.xlsx` | Data pembukuan dari pemilik. Sheet `Data_Produk` (produk, qty, terjual, stok, harga) dan `Data_Penjualan` (transaksi). Menjadi sumber notebook. |
| `dataset_riwayat_pertanyaan_katalog.csv` | Riwayat percakapan chatbot katalog, 100 baris, 18 kolom. **Data dummy** (ID berawalan `DUMMY-`), periode 1 sampai 20 Desember 2026, dengan 3 jenis pertanyaan (`tanya_stok`, `tanya_ukuran`, `tanya_warna_bahan`). |
| `halikaclo_intent_dataset.xlsx` | Dataset untuk model intent chatbot. Sheet `Label_Intent` berisi definisi, contoh, dan aturan pelabelan. Sheet `Dataset_Intent` berisi 237 pertanyaan (179 latih, 58 uji) dengan 4 label: `tanya_stok`, `tanya_ukuran`, `tanya_warna_bahan`, `luar_konteks`. |

### `data_bersih/`

`Data_Bersih_HALIKA_CLO.xlsx` memiliki 6 sheet dan masing-masing punya file CSV dengan isi yang sama.

| Sheet Excel | File CSV | Baris | Isi |
|---|---|---|---|
| `Produk_Bersih` | `produk_bersih.csv` | 63 | Tabel produk (18 kolom): `id_produk`, `nama_produk`, `jenis`, `model`, `motif`, `warna`, `ukuran`, `bahan`, `harga`, `qty`, `terjual`, `stok`, `batas_minimum_stok`, dan kolom penanda `*_dummy`. |
| `Penjualan_Bersih` | `penjualan_bersih.csv` | 86 | Transaksi: `id_transaksi`, `id_produk`, `nama_produk`, `jumlah`, `harga_satuan`, `total_harga`. |
| `Pemetaan_Produk` | `pemetaan_nama_produk.csv` | 100 | Pemetaan `nama_lama` ke `nama_baru` beserta `sumber` (Data_Produk atau Data_Penjualan). |
| `Log_Pengisian_Dummy` | `log_pengisian_dummy.csv` | 173 | Catatan setiap sel yang diisi dummy: nilai asli, nilai pengisian, dasar, dan status konfirmasi. |
| `Ringkasan` | `ringkasan.csv` | | Ringkasan jumlah data dan daftar hal yang belum terkonfirmasi pemilik. |
| `Koreksi_Terkonfirmasi` | `koreksi_terkonfirmasi.csv` | 1 | Koreksi nilai yang sudah dikonfirmasi. |

File hasil analisis (bukan sheet Excel):

| File | Isi |
|---|---|
| `stok_menipis.csv` | Produk berstatus Habis atau Menipis (42 produk). |
| `produk_sering_ditanyakan.csv` | Peringkat produk berdasarkan jumlah pertanyaan, dengan rincian per jenis pertanyaan. |
| `varian_sering_ditanyakan.csv` | Peringkat varian produk berdasarkan jumlah pertanyaan. |

### `data_dictionary/`

Penjelasan tiap sheet dan kolom data bersih, jumlah kolom kosong, serta catatan untuk penggunaan di chatbot. Tersedia dalam format `.docx` dan `.pdf`.

### `notebook/`

`Notebook_Halika_Clo.ipynb` berisi seluruh proses pengolahan dan analisis, dengan 24 bagian:

| Tahap | Bagian |
|---|---|
| Gathering | 1 |
| Assessing | 2 dan 3 (produk dan penjualan) |
| Cleaning produk | 4 sampai 9 (hapus baris tanpa nama, standarisasi nama, gabung produk ganda, bahan kain, kolom dan nama kolom, `id_produk`) |
| Cleaning penjualan | 10 sampai 12 (hapus transaksi tanpa nama, pemetaan nama dan `id_produk`, tabel akhir) |
| Validasi | 13 sampai 15 (terjual dan stok, harga transaksi, koreksi terkonfirmasi) |
| Dummy dan penyimpanan | 16 dan 17 (pengisian dummy dan pelabelan, simpan hasil) |
| Pertanyaan bisnis 1 | 18 dan 19 (produk stok menipis, pemeriksaan hasil) |
| Pertanyaan bisnis 2 | 20 sampai 23 (gathering, cleaning, analisis, pemeriksaan hasil) |
| Penutup | 24 (kesimpulan dan rekomendasi), lalu kamus data |

Library yang dipakai: `pandas`, `matplotlib`, dan `pathlib`. Notebook membaca file dengan path relatif (`../dataset/`) dan menulis hasil ke `../data_bersih/`, jadi jalankan dari dalam folder `notebook/`.

## Ringkasan Pengolahan Data

- **Produk:** 63 produk dihasilkan dari 68 baris data mentah (baris kembar digabung). Nama produk diseragamkan dengan format *Jenis + Model + Motif + Warna*.
- **Penjualan:** 86 transaksi asli dari pemilik. Satu transaksi tanpa nama produk tidak dimasukkan dan menunggu konfirmasi pemilik.
- **Stok:** dihitung sebagai `qty` dikurangi `terjual`.
- **Status stok:** `Habis` jika stok 0, `Menipis` jika stok 1 sampai batas minimum (3), selain itu `Tersedia`.
- **Koreksi terkonfirmasi:** harga produk P039 (Outer Abu) dari 120.000 menjadi 130.000.
- **Pengisian dummy:** sel yang kosong di data pemilik diisi dummy sebanyak 110 sel (model 43, motif 13, warna 5, bahan 49) dan ditandai pada kolom `*_dummy`. Seluruh 63 produk juga memakai batas minimum stok 3 yang merupakan asumsi tim. Rincian ada di `log_pengisian_dummy.csv`.

## Hasil Analisis

### 1. Produk dengan stok menipis

Dari 63 produk:

| Status | Jumlah produk |
|---|---|
| Habis | 17 |
| Menipis | 25 |
| Tersedia | 21 |

Sebanyak 42 produk perlu diperhatikan karena stoknya berada pada batas minimum atau di bawahnya. Daftar lengkapnya ada di `data_bersih/stok_menipis.csv`.

### 2. Produk yang paling sering ditanyakan

Dari 100 baris riwayat percakapan, 88 interaksi dipakai dalam analisis (produk berstatus ARCHIVED tidak dihitung). Produk atau varian dianggap sering ditanyakan jika minimal 3 pertanyaan (asumsi analisis).

| Peringkat | Produk | Jumlah pertanyaan | Porsi |
|---|---|---|---|
| 1 | Kemeja Sailor Kotak | 16 | 18,2% |
| 2 | Celana Kotak | 7 | 8,0% |
| 2 | Kemeja Kotak | 7 | 8,0% |
| 2 | Rok Polos | 7 | 8,0% |
| 5 | Celana Garis | 5 | 5,7% |
| 5 | Kemeja Sailor Polos | 5 | 5,7% |
| 7 | Kemeja Kotak High Twist Prada | 3 | 3,4% |

Rincian per jenis pertanyaan dan per varian ada di `produk_sering_ditanyakan.csv` dan `varian_sering_ditanyakan.csv`.

### Rekomendasi untuk pengembangan solusi tim

- **Dashboard admin:** tampilkan dua hasil analisis, yaitu produk dengan stok menipis dan produk yang paling sering ditanyakan, dengan penyajian yang mudah dipahami owner. Angka yang ditampilkan perlu diperiksa ketepatannya terhadap data bersih.
- **Chatbot katalog:** pastikan informasi nama, ukuran, warna, bahan, dan stok tersedia, siapkan jawaban untuk pertanyaan stok, ukuran, dan warna atau bahan, dan jadikan produk yang sering ditanyakan prioritas pengujian.
- **Pengelolaan data:** perbarui data produk dan stok berkala, kumpulkan riwayat pertanyaan pelanggan yang sebenarnya, dan validasi informasi yang masih berupa asumsi.

## Keterbatasan Data

- Riwayat pertanyaan pelanggan adalah **data dummy**, sehingga hasil analisis produk paling sering ditanyakan belum menggambarkan perilaku pelanggan sebenarnya.
- Kolom bertanda `*_dummy = True` bukan data asli UMKM dan tidak boleh dilaporkan sebagai data operasional nyata. Gunakan filter `False` untuk data asli saja, misalnya `produk_bersih[~produk_bersih['bahan_dummy']]`.
- Batas minimum stok (3) adalah asumsi tim.
- Delapan hal masih menunggu validasi pemilik (tercatat di `ringkasan.csv`):
- Harga, qty, terjual, dan stok berasal dari data pemilik, tetapi kondisi stok terkini perlu divalidasi ulang dengan pemilik.

## Catatan Penggunaan Data

Data pembukuan berasal dari Halika.Clo dengan izin pemilik dan digunakan untuk keperluan capstone.

## Tim

Tim A26-CS057 "Lembaga yang Penting Kelar", UMKM mitra Halika.Clo (PIC: Claresta Anindya Aurin, Co-Owner). Pengolahan data dan analisis dikerjakan oleh bagian Data Science: Nita Rahmawati dan Daffa Taufiqulhafizh.
