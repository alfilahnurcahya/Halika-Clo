"""Menguji rapikan_llm dengan key Gemini asli, tanpa perlu API model intent.

Cara pakai (dari folder chatbot):
  1. Isi LLM_API_KEY dan LLM_MODEL di file .env, lalu  python uji_llm.py
  2. Kosongkan LLM_API_KEY di .env, lalu jalankan lagi (harus memakai template)
  3. Tulis hasilnya di spreadsheet uji tim
"""

import logging
import os

from jawaban import susun_jawaban
from llm import rapikan_llm
from chatbot_lokal import ambil_produk, ekstrak_dari_csv

logging.basicConfig(level=logging.WARNING, format="   [log] %(levelname)s %(message)s")

# (pesan pelanggan, intent). Jawaban template dibuat dari data produk sungguhan.
KASUS = [
    ("kemeja sailor kotak orange masih ada kak?", "tanya_stok"),
    ("kemeja kotak cream ready?", "tanya_stok"),  # stok 0, ada warna lain
    ("rok kaktus ready ga", "tanya_stok"),
    ("kemeja sailor kotak orange ada warna hijau?", "tanya_warna_bahan"),
    ("bahan kemeja lurik cream hijau apa?", "tanya_warna_bahan"),
    ("ini all size ya kak?", "tanya_ukuran"),
    ("ada ukuran XL ga?", "tanya_ukuran"),
    ("kemeja sailor ada min?", "tanya_stok"),  # beberapa varian
]


def main():
    print(
        "LLM_API_KEY terisi:",
        bool(os.getenv("LLM_API_KEY")),
        "| LLM_MODEL:",
        os.getenv("LLM_MODEL", "belum diatur"),
        "| LLM_TIMEOUT:",
        os.getenv("LLM_TIMEOUT", "8 (bawaan)"),
        "\n",
    )

    produk = ambil_produk()
    dipakai = 0
    for pesan, intent in KASUS:
        template, kata_wajib = susun_jawaban(
            intent, ekstrak_dari_csv(pesan, produk), produk
        )
        if not kata_wajib:
            print(f"> {pesan}\n   (tidak lewat LLM) {template}\n")
            continue
        hasil, alasan = rapikan_llm(template, kata_wajib)
        dipakai += alasan is None
        print(f"> {pesan}\n   template: {template}\n   hasil   : {hasil}")
        print(
            "   status  :",
            (
                "DIPAKAI (hasil LLM)"
                if alasan is None
                else f"FALLBACK ke template, alasan: {alasan}"
            ),
            "\n",
        )
    print(
        f"Ringkasan: {dipakai} dari {len(KASUS)} jawaban dirapikan LLM, sisanya memakai template."
    )


if __name__ == "__main__":
    main()
