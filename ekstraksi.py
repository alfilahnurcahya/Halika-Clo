"""Mencari produk, ukuran, dan warna yang disebut pelanggan.

Bukan model machine learning: nama produk dicocokkan dengan toleransi typo (rapidfuzz),
ukuran dan warna dengan aturan sederhana. Daftar produk berupa list of dict dengan kolom
minimal id, nama, jenis, warna (bentuk lengkapnya ada di muat_produk_csv).

id_produk hanya terisi kalau pelanggan menyebut tepat satu produk yang jelas. Kalau tidak
menyebut produk, produknya ambigu (misalnya "outernya" padahal ada beberapa warna), atau
menyebut lebih dari satu produk, id_produk kosong.
"""
import csv
import re

from rapidfuzz import fuzz

from praproses import praproses

WARNA_UMUM = {"hitam", "putih", "abu", "merah", "biru", "hijau", "kuning", "pink", "ungu",
              "coklat", "cream", "peach", "mint", "tosca", "maroon", "orange",
              "lilac", "sage", "mocca", "dongker", "cinnamon"}
# ejaan lain yang dipakai pelanggan -> ejaan di data produk
WARNA_SINONIM = {"krem": "cream", "cokelat": "coklat", "oranye": "orange", "mocha": "mocca",
                 "toska": "tosca", "navy": "dongker"}
# kata pelengkap di kolom warna, bukan nama warna
BUKAN_WARNA = {"dominan", "terang", "soft", "muda", "tua", "susu", "new"}
RE_UKURAN = re.compile(r"\b(xxl|xl|xs|s|m|l)\b")

# isian yang artinya belum ada data (muncul di data dari tim DS), disamakan dengan kosong
PLACEHOLDER = {"", "nan", "none", "null", "-", "n/a", "belum ditentukan", "belum diketahui"}


def _nilai(v):
    v = str(v if v is not None else "").strip()
    return None if v.lower() in PLACEHOLDER else v


def muat_produk_csv(path):
    """Untuk uji lokal. Di aplikasi, daftar produk datang dari database dengan bentuk dict yang sama."""
    with open(path, encoding="utf-8-sig", newline="") as f:
        return [{
            "id": r["id_produk"].strip(), "nama": r["nama_produk"].strip(),
            "jenis": r["jenis"].strip(), "model": _nilai(r.get("model")),
            "motif": _nilai(r.get("motif")), "warna": _nilai(r.get("warna")),
            "ukuran": _nilai(r.get("ukuran")) or "All Size", "bahan": _nilai(r.get("bahan")),
            "harga": int(r["harga"]), "stok": int(r["stok"]),
        } for r in csv.DictReader(f)]


def _kata_cocok(token_nama, kata_pesan):
    if len(token_nama) < 4:
        return token_nama in kata_pesan
    return any(len(k) >= 4 and fuzz.ratio(token_nama, k) >= 82 for k in kata_pesan)


def kata_warna(produk):
    """Semua kata warna yang ada di daftar produk."""
    return {w.lower() for p in produk if p["warna"] for w in p["warna"].split()} - BUKAN_WARNA


def kata_warna_produk(p):
    return {w.lower() for w in (p["warna"] or "").split()} - BUKAN_WARNA


def nama_dasar(p):
    """Nama tanpa warna, misalnya 'Kemeja Sailor Kotak Orange' -> 'Kemeja Sailor Kotak'."""
    if p["warna"] and p["nama"].lower().endswith(p["warna"].lower()):
        return p["nama"][: -len(p["warna"])].strip()
    return p["nama"]


def kunci_keluarga(p):
    """Produk yang sama dengan warna berbeda (nama tanpa warna). Dipakai untuk menyusun jawaban,
    misalnya menyebut warna lain yang masih tersedia."""
    return (p["jenis"], nama_dasar(p))


def kunci_induk(p):
    """Produk induk di database untuk groups. Memakai parentId dari katalog kalau ada, kalau tidak
    sama dengan kunci_keluarga."""
    return p.get("induk") or kunci_keluarga(p)


def _keluarga(grup, produk):
    """Semua id varian dari produk induk yang sama dengan produk di grup (untuk groups)."""
    kunci = {kunci_induk(p) for p in grup}
    return [p["id"] for p in produk if kunci_induk(p) in kunci]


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
        if not cocok or (len(cocok) < 2 and p["jenis"].lower() not in cocok):
            continue
        skor.append(((len(cocok) / len(dasar), len(cocok)), p, cocok))
    return skor


def _pilih_varian(kandidat, dipakai, kata, warna, produk):
    """Dari kandidat dengan skor tertinggi, pilih varian yang paling sesuai dengan pesan."""
    # pelanggan hanya menyebut jenisnya ('celananya') -> semua produk sejenis, jadi ambigu
    if len(dipakai) == 1:
        kata_jenis = next(iter(dipakai))
        sejenis = [p for p in produk if p["jenis"].lower() == kata_jenis]
        kandidat = sejenis or kandidat

    # nama produk disebut lengkap ('kemeja kotak pink') -> pilih nama terpanjang yang cocok,
    # bukan varian lain yang hanya mengandung warna yang sama ('kemeja kotak hijau pink')
    penuh = [p for p in kandidat if all(_kata_cocok(t, kata) for t in p["nama"].lower().split())]
    if penuh:
        terpanjang = max(len(p["nama"].split()) for p in penuh)
        kandidat = [p for p in penuh if len(p["nama"].split()) == terpanjang]

    # pilih varian yang warnanya paling banyak disebut ('pink new' -> Pink New, bukan Pink Terang)
    irisan = {}
    for p in kandidat:
        kata_warna_p = {w.lower() for w in (p["warna"] or "").split()}
        irisan[p["id"]] = len(kata_warna_p & set(kata))
    terbanyak = max(irisan.values())
    pilih = [p for p in kandidat if irisan[p["id"]] == terbanyak] if terbanyak else kandidat

    # warna yang disebut tidak ada di sini, tapi produk lain dengan nama serupa punya warna itu
    # ('kemeja sailor oranye') -> pakai produk tersebut
    if warna and not any(kata_warna_produk(p) & set(warna) for p in pilih):
        serupa = [p for p in produk
                  if p["jenis"] == pilih[0]["jenis"]
                  and dipakai <= set(p["nama"].lower().split())
                  and kata_warna_produk(p) & set(warna)]
        pilih = serupa or pilih
    return pilih


def cari_produk(kata, warna, produk):
    """Return list grup. Satu grup berisi varian yang cocok untuk satu produk yang disebut
    (lebih dari satu varian berarti ambigu). Dua grup berarti pelanggan menyebut dua produk,
    misalnya 'celana kotak sama outernya'."""
    skor = _skor_produk(kata, produk)
    grup = []
    while skor and len(grup) < 2:
        terbaik = max(s for s, _, _ in skor)
        atas = [(p, c) for s, p, c in skor if s == terbaik]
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


def nama_disebut_utuh(pesan, p):
    """True kalau semua kata nama dasar produk ada di pesan."""
    kata = kata_pesan(pesan)
    return all(_kata_cocok(t, kata) for t in nama_dasar(p).lower().split())


def ekstrak(pesan, produk):
    """Hasil lengkap untuk chatbot.py (berisi objek produk, belum siap dijadikan JSON)."""
    kata = kata_pesan(pesan)
    ukuran = list(dict.fromkeys(u.upper() for u in RE_UKURAN.findall(pesan.lower())))
    warna_dikenal = WARNA_UMUM | kata_warna(produk)
    warna = [k for k in dict.fromkeys(kata) if k in warna_dikenal]
    grup = cari_produk(kata, warna, produk)
    semua = [p for g in grup for p in g]

    # kata warna dan nama dari produk yang cocok, untuk mengecek warna yang tidak ada
    ada = set()
    for p in semua:
        ada |= kata_warna_produk(p) | set(p["nama"].lower().split())
    warna_tak_ada = [w for w in warna if semua and w not in ada]

    id_produk = grup[0][0]["id"] if len(grup) == 1 and len(grup[0]) == 1 else None
    return {"grup": grup, "id_produk": id_produk,
            "grup_produk": [[p["id"] for p in g] for g in grup],
            "keluarga": [_keluarga(g, produk) for g in grup],
            "ukuran": ukuran, "warna": warna, "warna_tak_ada": warna_tak_ada,
            "teks": " ".join(kata), "_produk": produk}


def ekstrak_ringkas(pesan, produk):
    """Versi yang aman dijadikan JSON."""
    e = ekstrak(pesan, produk)
    return {k: e[k] for k in ("id_produk", "grup_produk", "ukuran", "warna", "warna_tak_ada")}
