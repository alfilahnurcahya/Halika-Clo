"""Mencari produk, ukuran, dan warna yang disebut pelanggan.

Bukan model machine learning: nama produk dicocokkan dengan toleransi typo (rapidfuzz),
ukuran dan warna dengan aturan sederhana. Daftar produk berupa list of dict dengan kolom
minimal id, nama, jenis, warna.

Identitas mengikuti KONTRAK API V2:
  product_id : UUID produk induk, terisi kalau satu produk disebut dan semua kandidatnya
               berasal dari satu produk induk (status exact, atau ambiguous satu induk).
  variant_id : UUID varian, terisi hanya kalau tepat satu varian cocok (status exact).
Kalau pelanggan tidak menyebut produk, atau menyebut lebih dari satu produk (multiple),
keduanya None.
"""

import csv
import re
from itertools import combinations
from pathlib import Path

from rapidfuzz import fuzz

from praproses import praproses

WARNA_UMUM = {
    "hitam",
    "putih",
    "abu",
    "merah",
    "biru",
    "hijau",
    "kuning",
    "pink",
    "ungu",
    "coklat",
    "cream",
    "peach",
    "mint",
    "tosca",
    "maroon",
    "orange",
    "lilac",
    "sage",
    "mocca",
    "dongker",
    "cinnamon",
}
# ejaan lain yang dipakai pelanggan jadi ejaan di data produk
WARNA_SINONIM = {
    "krem": "cream",
    "cokelat": "coklat",
    "oranye": "orange",
    "mocha": "mocca",
    "toska": "tosca",
    "navy": "dongker",
}
# kata pelengkap di kolom warna, bukan nama warna
BUKAN_WARNA = {"dominan", "terang", "soft", "muda", "tua", "susu", "new"}
RE_UKURAN = re.compile(r"\b(xxl|xl|xs|s|m|l)\b")


def _muat_kata_umum():
    path = Path(__file__).parent / "kata_umum_tambahan.txt"
    return {
        baris.split("#", 1)[0].strip().lower()
        for baris in path.read_text(encoding="utf-8-sig").splitlines()
        if baris.split("#", 1)[0].strip()
    }


KATA_UMUM = _muat_kata_umum()

# isian yang artinya belum ada data (muncul di data dari tim DS), disamakan dengan kosong
PLACEHOLDER = {
    "",
    "nan",
    "none",
    "null",
    "-",
    "n/a",
    "belum ditentukan",
    "belum diketahui",
}


def nilai_aman(v):
    v = str(v if v is not None else "").strip()
    return None if v.lower() in PLACEHOLDER else v


def _kata_cocok(token_nama, kata_pesan):
    if len(token_nama) < 4:
        return token_nama in kata_pesan
    return any(len(k) >= 4 and fuzz.ratio(token_nama, k) >= 82 for k in kata_pesan)


def kata_warna(produk):
    """Semua kata warna yang ada di daftar produk."""
    return {
        w.lower() for p in produk if p["warna"] for w in p["warna"].split()
    } - BUKAN_WARNA


def kata_warna_produk(p):
    return {w.lower() for w in (p["warna"] or "").split()} - BUKAN_WARNA


def nama_dasar(p):
    """Nama tanpa warna, misalnya 'Kemeja Sailor Kotak Orange' -> 'Kemeja Sailor Kotak'."""
    if p["warna"] and p["nama"].lower().endswith(p["warna"].lower()):
        return p["nama"][: -len(p["warna"])].strip()
    return p["nama"]


def _keluarga(grup, produk):
    """Mengambil seluruh variantId dari produk induk yang cocok."""

    product_ids = {p["product_id"] for p in grup}
    return [p["id"] for p in produk if p["product_id"] in product_ids]


def status_produk(e):
    """exact (tepat satu varian), ambiguous, multiple (lebih dari satu produk), atau not_found."""
    grup = e["grup"]
    if not grup:
        return "not_found"
    if len(grup) > 1:
        return "multiple"
    return "exact" if len(grup[0]) == 1 else "ambiguous"


def _skor_produk(kata, produk):
    """Produk yang namanya cocok dengan pesan, lengkap dengan skornya."""
    skor = []
    for p in produk:
        dasar = nama_dasar(p).lower().split()
        cocok = {t for t in dasar if _kata_cocok(t, kata)}
        # satu kata yang cocok hanya dihitung kalau itu jenisnya (kemeja, rok, ...), bukan 'pink' atau 'kotak'
        jenis = (p.get("jenis") or "").lower()
        nama_lengkap_cocok = all(_kata_cocok(t, kata) for t in dasar)

        if not cocok or (
            len(cocok) < 2 and jenis not in cocok and not nama_lengkap_cocok
        ):
            continue
        skor.append(((len(cocok) / len(dasar), len(cocok)), p, cocok))
    return skor


def _pilih_varian(kandidat, dipakai, kata, warna, produk):
    """Dari kandidat dengan skor tertinggi, pilih varian yang paling sesuai dengan pesan."""
    # pelanggan hanya menyebut jenisnya ('celananya') buat semua produk sejenis, jadi ambigu
    if len(dipakai) == 1:
        kata_jenis = next(iter(dipakai))
        sejenis = [p for p in produk if (p.get("jenis") or "").lower() == kata_jenis]
        kandidat = sejenis or kandidat

    # nama produk disebut lengkap ('kemeja kotak pink') -> pilih nama terpanjang yang cocok, bukan varian lain yang hanya mengandung warna yang sama ('kemeja kotak hijau pink')
    penuh = [
        p
        for p in kandidat
        if all(_kata_cocok(t, kata) for t in p["nama"].lower().split())
    ]
    if penuh:
        terpanjang = max(len(p["nama"].split()) for p in penuh)
        kandidat = [p for p in penuh if len(p["nama"].split()) == terpanjang]

    # pilih varian yang warnanya paling banyak disebut ('pink new' -> Pink New, bukan Pink Terang)
    irisan = {}
    for p in kandidat:
        kata_warna_p = {w.lower() for w in (p["warna"] or "").split()}
        irisan[p["id"]] = len(kata_warna_p & set(kata))
    terbanyak = max(irisan.values())
    pilih = (
        [p for p in kandidat if irisan[p["id"]] == terbanyak] if terbanyak else kandidat
    )

    # warna yang disebut tidak ada di sini, tapi produk lain dengan nama serupa punya warna itu ('kemeja sailor oranye') jadi pakai produk tersebut
    if warna and not any(kata_warna_produk(p) & set(warna) for p in pilih):
        jenis_pilihan = pilih[0].get("jenis")
        # produk tanpa kategori (null) tidak dipakai untuk memperluas pencarian
        serupa = [
            p
            for p in produk
            if jenis_pilihan
            and p.get("jenis") == jenis_pilihan
            and dipakai <= set(p["nama"].lower().split())
            and kata_warna_produk(p) & set(warna)
        ]
        pilih = serupa or pilih
    return _persempit_atribut(pilih, kata)


def _persempit_atribut(kandidat, kata):
    """Kalau kandidat masih lebih dari satu, pakai bahan, motif, dan model yang disebut pelanggan.

    Contoh: 'vest brukat' -> hanya Vest Pink Putih yang bahannya Brukat, dari 3 vest.
    Hanya mempersempit kalau ada kandidat yang kata atributnya disebut DAN tidak semua kandidat
    punya skor sama. Kalau tidak ada yang cocok, kandidat dibiarkan (kata itu mungkin bukan atribut).
    Kata obrolan (KATA_UMUM, misalnya nilai motif 'Motif') dan model dummy tidak ikut dihitung.
    """
    if len(kandidat) < 2:
        return kandidat

    def skor(p):
        token = set()
        for f in ("bahan", "motif", "model"):
            if p.get(f):
                token |= set(str(p[f]).lower().split())
        token -= KATA_UMUM | {"basic"}
        return sum(1 for t in token if _kata_cocok(t, kata))

    nilai = {p["id"]: skor(p) for p in kandidat}
    terbanyak = max(nilai.values())
    if terbanyak == 0 or all(v == terbanyak for v in nilai.values()):
        return kandidat
    return [p for p in kandidat if nilai[p["id"]] == terbanyak]


def cari_produk(kata, warna, produk):
    """Return list grup. Satu grup berisi varian yang cocok untuk satu produk yang disebut
    (lebih dari satu varian berarti ambigu). Dua grup berarti pelanggan menyebut dua produk,
    misalnya 'celana kotak sama outernya'."""
    skor = _skor_produk(kata, produk)
    grup = []
    while skor and len(grup) < 2:
        terbaik = max(s for s, _, _ in skor)
        atas = [(p, c) for s, p, c in skor if s == terbaik]
        # Produk berbeda dengan skor sama tapi kata cocoknya tidak beririsan ('celana aladin' dan
        # 'outer rajut') adalah dua produk yang disebut, bukan satu produk yang ambigu.
        # Ambil satu dulu, yang lain diambil di putaran berikutnya.
        klaster = {}
        for p, c in atas:
            klaster.setdefault(frozenset(c), []).append((p, c))
        if len(klaster) > 1 and all(not (a & b) for a, b in combinations(klaster, 2)):
            atas = next(iter(klaster.values()))
        dipakai = set()
        for _, c in atas:
            dipakai |= c
        kandidat = [p for p, _ in atas]
        grup.append(_pilih_varian(kandidat, dipakai, kata, warna, produk))
        skor = [(s, p, c) for s, p, c in skor if not (c & dipakai)]
    return grup


def kata_pesan(pesan):
    """Pesan jadi daftar kata bersih, ejaan warna disamakan dengan data produk."""
    return [WARNA_SINONIM.get(k, k) for k in praproses(pesan).split()]


def _kosakata_katalog(produk):
    """Semua kata yang muncul di data produk (nama, jenis, model, motif, bahan, warna) dan warna umum."""
    kosakata = set(WARNA_UMUM) | set(WARNA_SINONIM.values()) | {"all", "size"}
    for p in produk:
        for f in ("nama", "jenis", "model", "motif", "bahan", "warna"):
            if p.get(f):
                kosakata |= set(str(p[f]).lower().split())
    return kosakata


KATA_SAMBUNG = {"sama", "dan", "atau", "plus", "serta", "juga"}


def _adalah_jenis(k, jenis):
    return k in jenis or any(
        len(j) >= 4 and len(k) >= 4 and fuzz.ratio(k, j) >= 82 for j in jenis
    )


def _posisi_asing(kata, produk):
    """Temukan deskripsi asing tepat setelah jenis produk, misalnya 'celana jeans'."""
    jenis = {(p.get("jenis") or "").lower() for p in produk} - {""}
    kosakata = _kosakata_katalog(produk)
    asing = []
    for i, k in enumerate(kata[:-1]):
        if not _adalah_jenis(k, jenis):
            continue
        n = kata[i + 1]
        if len(n) < 4 or n in KATA_UMUM or n in jenis or n.isdigit():
            continue
        if n in kosakata or any(
            len(v) >= 4 and fuzz.ratio(n, v) >= 82 for v in kosakata
        ):
            continue
        asing.append((i, k, n))
    return asing


def _segmen(kata, jenis):
    """Pisahkan pesan menjadi segmen produk berdasarkan jenis dan kata sambung."""
    batas = [0] + [
        i
        for i, k in enumerate(kata)
        if i > 0 and (k in KATA_SAMBUNG or _adalah_jenis(k, jenis))
    ]
    batas.append(len(kata))
    return list(zip(batas, batas[1:]))


def _buang_grup_asing(grup, asing, kata, produk):
    """Buang grup yang cocok karena deskripsi asing tanpa menghapus grup valid lain."""
    jenis = {(p.get("jenis") or "").lower() for p in produk} - {""}
    segmen = _segmen(kata, jenis)
    terbuang = set()
    for i, k, _ in asing:
        awal, akhir = next(s for s in segmen if s[0] <= i < s[1])
        bagian = kata[awal:akhir]
        for no, g in enumerate(grup):
            jenis_g = {(p.get("jenis") or "").lower() for p in g} - {""}
            spesifik = {
                t
                for p in g
                for t in nama_dasar(p).lower().split()
                if _kata_cocok(t, kata)
            } - jenis
            if spesifik:
                terkait = any(_kata_cocok(t, bagian) for t in spesifik)
            else:
                terkait = _adalah_jenis(k, jenis_g)
            if terkait:
                terbuang.add(no)
    return [g for no, g in enumerate(grup) if no not in terbuang]


def ekstrak(pesan, produk):
    """Hasil lengkap untuk chatbot.py (berisi objek produk, belum siap dijadikan JSON)."""
    kata = kata_pesan(pesan)
    ukuran = list(dict.fromkeys(u.upper() for u in RE_UKURAN.findall(pesan.lower())))
    warna_dikenal = WARNA_UMUM | kata_warna(produk)
    warna = [k for k in dict.fromkeys(kata) if k in warna_dikenal]
    grup = cari_produk(kata, warna, produk)

    # Ada kata deskripsi yang tidak dikenal tepat setelah jenis ('celana JEANS biru'): itu bukan produk
    # yang kita punya, jadi jangan dijawab dengan produk lain yang kebetulan sejenis atau sewarna.
    asing = _posisi_asing(kata, produk)
    dicari = [f"{j} {a}" for _, j, a in asing]
    if asing:
        # hanya grup yang terkait kata asing yang dibuang; bagian pesan yang valid tetap dijawab
        grup = _buang_grup_asing(grup, asing, kata, produk)
    semua = [p for g in grup for p in g]

    # kata warna dan nama dari produk yang cocok, untuk mengecek warna yang tidak ada
    ada = set()
    for p in semua:
        ada |= kata_warna_produk(p) | set(p["nama"].lower().split())
    # Warna hanya dinyatakan "tidak ada" kalau SEMUA varian yang cocok punya warna tercatat. Kalau ada yang
    # warnanya null (belum tercatat, kontrak bagian 3), kita tidak tahu, jadi jangan menyatakan tidak tersedia.
    warna_tercatat = all(p["warna"] for p in semua)
    warna_tak_ada = [w for w in warna if semua and warna_tercatat and w not in ada]

    varian_cocok = [p for g in grup for p in g]
    product_ids = {p["product_id"] for p in varian_cocok}
    satu_produk = (
        len(grup) == 1
    )  # dua kelompok produk = status multiple, identitas tunggal harus None
    variant_id = (
        varian_cocok[0]["id"] if satu_produk and len(varian_cocok) == 1 else None
    )
    product_id = (
        varian_cocok[0]["product_id"] if satu_produk and len(product_ids) == 1 else None
    )

    return {
        "grup": grup,
        "product_id": product_id,
        "variant_id": variant_id,
        "product_name": (
            next(
                (
                    p["nama_induk"]
                    for p in varian_cocok
                    if p["product_id"] == product_id
                ),
                None,
            )
            if product_id
            else None
        ),
        "variant_name": (
            next((p["nama"] for p in varian_cocok if p["id"] == variant_id), None)
            if variant_id
            else None
        ),
        "grup_produk": [[p["id"] for p in g] for g in grup],
        "keluarga": [_keluarga(g, produk) for g in grup],
        "matched_variant_ids": [p["id"] for p in varian_cocok],
        "ukuran": ukuran,
        "warna": warna,
        "warna_tak_ada": warna_tak_ada,
        "teks": " ".join(kata),
        "tidak_ditemukan": dicari,  # mis. ['celana jeans']: bagian pesan yang tidak ada di katalog
    }


def muat_produk_csv(path):
    """Memuat katalog produk dari CSV untuk pengujian lokal."""

    with open(path, encoding="utf-8-sig", newline="") as f:
        return [
            {
                "id": r["variantId"].strip(),
                "product_id": r["productId"].strip(),
                "nama": r["variantName"].strip(),
                "nama_induk": r["productName"].strip(),
                "jenis": nilai_aman(r.get("category")),
                "model": nilai_aman(r.get("model")),
                "motif": nilai_aman(r.get("motif")),
                "warna": nilai_aman(r.get("color")),
                "ukuran": nilai_aman(r.get("size")),
                "bahan": nilai_aman(r.get("material")),
                "harga": 0,
                "stok": int(r["stock"]),
            }
            for r in csv.DictReader(f)
        ]
