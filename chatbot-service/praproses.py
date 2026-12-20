"""Membersihkan teks pesan pelanggan sebelum dicari produk, ukuran, dan warnanya.

Dipakai oleh ekstraksi.py. Model intent Gheron memakai fungsi bersihkan() miliknya sendiri.
"""

import re

# singkatan dan gaya tulis pelanggan -> bentuk baku
SLANG = {
    "rdy": "ready",
    "redi": "ready",
    "stock": "stok",
    "stk": "stok",
    "brp": "berapa",
    "berapaa": "berapa",
    "yg": "yang",
    "ga": "tidak",
    "gak": "tidak",
    "nggak": "tidak",
    "ngga": "tidak",
    "gk": "tidak",
    "tdk": "tidak",
    "udah": "sudah",
    "udh": "sudah",
    "abis": "habis",
    "ijo": "hijau",
    "bju": "baju",
    "sz": "size",
    "uk": "ukuran",
    "thx": "terima kasih",
    "thanks": "terima kasih",
    "makasih": "terima kasih",
    "tq": "terima kasih",
    "min": "admin",
    "kk": "kak",
}


def praproses(teks):
    t = str(teks).lower().strip()
    t = re.sub(
        r"\b([a-z]{3,})2\b", r"\1 \1", t
    )  # kotak2 -> kotak kotak (angka 62 atau 162 tidak ikut)
    t = re.sub(r"(.)\1{2,}", r"\1\1", t)  # okeee -> okee
    t = re.sub(r"[^\w\s]", " ", t)  # buang tanda baca
    kata = []
    for k in t.split():
        k = SLANG.get(k, k)
        if len(k) > 5 and k.endswith("nya"):  # outernya -> outer
            k = k[:-3]
        kata.append(k)
    return " ".join(kata)
