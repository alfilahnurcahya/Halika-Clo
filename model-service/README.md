# Halika.clo Gen AI (Model Intent Chatbot)

# Ringkasan Permasalahan

Stok dicatat manual, pertanyaan pelanggan dibalas manual dan telat. Tujuan model ini dibuat untuk menebak intent atau maksud dari pelanggan.

# Pengguna

Pelanggan Halika.Clo dan owner

# Sebelum ada solusi

pencatatan manual melalui excel dan data tidak konsisten. Lalu saat live chat customers bertanya stok, ukuran, dan warna/bahan pemilik harus membalas satu per satu yang dimana hal ini menyebabkan pelanggan menunggu lama dan ada kemungkinan pelanggan tidak jadi membeli.

# Sumber

Dataset yang dikumpulkan oleh tim DS, scikit-learn, pandas, joblib, FastAPI dan LLM (nama belom dimasukkin angel).

# Halika-Clo

Chatbot difokuskan pada pertanyaan stok, ukuran, dan warna/bahan. Pertanyaan di luar itu, termasuk harga, sengaja diklasifikasikan sebagai luar_konteks

Ambang dipilih dari data uji yang sama dengan yang menilai model

Kalimat "celana cutbray" berada tepat di batas 0.35

Akurasi 0.821 dan F1 macro 0.821 itu dua metrik berbeda yang kebetulan nilainya sama

# 5a. preprocessing

Pertama, proses mengubah huruf besar menjadi huruf kecil. Alasannya, komputer menganggap "Stok" dan "stok" sebagai dua kata berbeda. walaupun maksudnya sama.

Proses kedua penghapusan tanda baca. Tanpa langkah ini, "ada?" dan "ada" dianggap dua kata berbeda, sehingga model harus belajar dua kali untuk hal yang sama.

Lalu, Ketiga, teks diubah menjadi angka dengan TF-IDF, karena model tidak bisa membaca kata secara langsung. TF-IDF memberi bobot lebih besar pada kata yang membedakan satu intent dari intent lain (misalnya "ukuran" atau "warna"), dan bobot lebih kecil pada kata yang muncul di hampir semua kalimat.

Contoh: "Blouse ini ada ukuran M, kak?" menjadi "blouse ini ada ukuran m kak"

# 5b. tabel

Data: 237 kalimat (181 latih + 56 uji), 4 label.

| Label             | Latih   | Uji    |
| ----------------- | ------- | ------ |
| luar_konteks      | 58      | 20     |
| tanya_stok        | 41      | 12     |
| tanya_ukuran      | 38      | 12     |
| tanya_warna_bahan | 44      | 12     |
| **Total**         | **181** | **56** |

| Model               | F1 macro (data uji, 56) | Benar | F1 macro CV 5-fold (181 latih) |
| ------------------- | ----------------------- | ----- | ------------------------------ |
| Logistic Regression | 0.821                   | 46/56 | 0.773 ± 0.075                  |
| Naive Bayes         | 0.788                   | 44/56 | 0.816 ± 0.073                  |

# 5c. Alasan terpilih logreg

Di data uji LogReg unggul, di CV Naive Bayes unggul. Selisih lebih kecil dari sebaran, jadi KEDUANYA SERI.
LogReg dipilih karena probabilitasnya lebih cocok untuk menentukan ambang confidence (alasan praktis, bukan bukti Naive Bayes jelek).

### 5d. Hasil akhir

Rapor per label, Logistic Regression (data uji):

| Label             | Precision | Recall | F1   | Jumlah |
| ----------------- | --------- | ------ | ---- | ------ |
| luar_konteks      | 0.89      | 0.80   | 0.84 | 20     |
| tanya_stok        | 0.67      | 0.83   | 0.74 | 12     |
| tanya_ukuran      | 0.91      | 0.83   | 0.87 | 12     |
| tanya_warna_bahan | 0.83      | 0.83   | 0.83 | 12     |

Confusion matrix Logistic Regression (baris = label asli, kolom = tebakan):

```
                    luar_k  stok  ukuran  warna
luar_konteks          16     4      0       0
tanya_stok             0    10      1       1
tanya_ukuran           1     0     10       1
tanya_warna_bahan      1     1      0      10
```

10 kalimat salah:
Harga kemeja sailor kotak berapa kak? luar_konteks -> tanya_stok 0.38
Vest ini panjangnya sampai mana? tanya_ukuran -> luar_konteks 0.38
Rok polos ada yang warna hijau? tanya_warna_bahan -> tanya_stok 0.37
Ini ngepas banget apa longgar kak tanya_ukuran -> tanya_warna_bahan 0.31
kosong ga nih? tanya_stok -> tanya_ukuran 0.29
outer abu aman ga min tanya_stok -> tanya_warna_bahan 0.32
lurik hijau kusutan ga min tanya_warna_bahan -> luar_konteks 0.29
celana cutbray berapaan sih luar_konteks -> tanya_stok 0.35
kemeja lurik cream hijau berapa rb kak luar_konteks -> tanya_stok 0.43
rok kaktus brp luar_konteks -> tanya_stok 0.39

## 5e. Ambang confidence

Data uji: 56 kalimat. Model: Logistic Regression (C=1.0 default, max_iter=1000).

| Ambang | Dijawab | Akurasi yang dijawab |
| ------ | ------- | -------------------- |
| 0.30   | 95%     | 85%                  |
| 0.35   | 89%     | 90%                  |
| 0.40   | 61%     | 97%                  |
| 0.45   | 46%     | 100%                 |
| 0.50   | 36%     | 100%                 |
| 0.55   | 27%     | 100%                 |

Ambang final: 0.35.

Alasan: dari 0.30 ke 0.35, 3 kalimat tambahan ditolak dan semuanya memang
salah tebak. Dari 0.35 ke 0.40, 16 kalimat tambahan ditolak, tetapi hanya 4
yang salah tebak dan 12 sebenarnya benar. Pada 0.35, chatbot bertanya balik
untuk 6 kalimat, 5 di antaranya memang salah tebak. Pada 0.40, chatbot
bertanya balik untuk sekitar 4 dari 10 kalimat, padahal tujuan project adalah
mengurangi pelanggan yang menunggu lama.

# 6 LLM (bagian angel)

# 7. Keterbatasan:

- Ambang dipilih dari data uji yang sama dengan yang menilai model
  (56 kalimat), jadi hanya perkiraan kasar.
- Akurasi 100% pada ambang 0.45 ke atas berasal dari jumlah kalimat yang
  sangat sedikit, jangan dibaca sebagai klaim.
- Data dibuat tim, bukan chat pelanggan asli. Sebaiknya ambang diperiksa
  ulang dengan chat nyata.
- Model masih salah dengan keyakinan cukup tinggi pada kalimat harga + nama
  produk (misalnya "Harga kemeja sailor kotak berapa kak?", confidence 0.38),
  yang tidak bisa ditangkap ambang.
