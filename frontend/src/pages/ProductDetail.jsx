import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/feedback';
import { Icon } from '@/lib/icons';
import { getErrorMessage, productApi } from '@/lib/api';
import { SIZE_ORDER, cn, formatRupiah } from '@/lib/utils';

const FALLBACK_IMAGE =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 4"><rect width="3" height="4" fill="#efe4da"/></svg>');

const EMPTY_COLOR_LABEL = 'Belum tersedia';

// Tombol pesan WhatsApp hanya dirender jika nomor toko diisi di env
const WHATSAPP_NUMBER = import.meta.env.VITE_WHATSAPP_NUMBER || '';
// Path logo WhatsApp, sama dengan ikon di Footer (SiteLayout.jsx)
const WHATSAPP_ICON_PATH = 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z';

// Warna null, string kosong, atau spasi saja diperlakukan sama: belum tersedia.
const normalizeColor = (color) => (typeof color === 'string' && color.trim() ? color.trim() : null);
const normalizeColorKey = (color) => normalizeColor(color)?.toLowerCase() ?? null;

function DetailSkeleton() {
  return (
    <div className="grid gap-10 md:grid-cols-[1.1fr_.9fr]">
      <Skeleton className="aspect-[3/4] w-full rounded-none" />
      <div className="space-y-4 py-6">
        <Skeleton className="h-3 w-24" /><Skeleton className="h-10 w-3/4" /><Skeleton className="h-6 w-32" />
        <Skeleton className="h-20 w-full" /><Skeleton className="h-12 w-full" />
      </div>
    </div>
  );
}

export default function ProductDetail() {
  const { slug } = useParams();
  const [product, setProduct] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [categorySlug, setCategorySlug] = useState(null);
  const [color, setColor] = useState(null);
  const [size, setSize] = useState('');

  const load = useCallback(async () => {
    setStatus('loading');
    setError('');
    try {
      // Product detail returns the category name. The filters endpoint supplies
      // the canonical slug used by the public catalog query.
      const [data, filters] = await Promise.all([
        productApi.detail(slug),
        productApi.filters().catch(() => null),
      ]);
      setProduct(data);
      setCategorySlug(filters?.categories.find((category) => category.name === data.category)?.slug ?? null);
      const firstReady = data.variants.find((v) => v.stock > 0) || data.variants[0];
      setColor(normalizeColor(firstReady?.color));
      setSize('');
      setStatus('success');
    } catch (err) {
      setError(getErrorMessage(err));
      setStatus(err.response?.status === 404 ? 'notfound' : 'error');
    }
  }, [slug]);

  useEffect(() => { load(); window.scrollTo(0, 0); }, [load]);

  const colors = useMemo(() => {
    const values = new Map();
    (product?.variants ?? []).forEach((variant) => {
      const value = normalizeColor(variant.color);
      const key = normalizeColorKey(value);
      if (!values.has(key)) values.set(key, value);
    });
    return [...values.values()];
  }, [product]);
  const sizesForColor = useMemo(
    () => (product?.variants.filter((v) => normalizeColorKey(v.color) === normalizeColorKey(color)) || []).sort((a, b) => SIZE_ORDER.indexOf(a.size) - SIZE_ORDER.indexOf(b.size)),
    [product, color],
  );
  const selected = sizesForColor.find((v) => v.size === size);
  const colorImage = sizesForColor.find((variant) => typeof variant.imageUrl === 'string' && variant.imageUrl.trim())?.imageUrl;
  const coverImage = product?.coverImageUrl || product?.imageUrl;
  const colorStock = sizesForColor.reduce((s, v) => s + v.stock, 0);
  const colorLabel = color ?? EMPTY_COLOR_LABEL;

  if (status === 'loading') return <div className="mx-auto max-w-[1300px] px-[6vw] py-12"><DetailSkeleton /></div>;
  if (status === 'notfound') {
    return (
      <div className="mx-auto max-w-xl px-6 py-20">
        <EmptyState title="Produk tidak ditemukan" description="Produk mungkin sudah tidak dijual atau tautannya salah." action={<Button asChild><Link to="/koleksi">Kembali ke koleksi</Link></Button>} />
      </div>
    );
  }
  if (status === 'error') return <div className="mx-auto max-w-xl px-6 py-20"><ErrorState message={error} onRetry={load} /></div>;

  const whatsappMessage = selected && color
    ? `Halo Halika.Clo, saya ingin memesan ${product.name} warna ${color} ukuran ${selected.size}.`
    : `Halo Halika.Clo, saya ingin memesan ${product.name}.`;
  const whatsappHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(whatsappMessage)}`;
  const stockText = selected
    ? (selected.stock > 0 ? `Stok ${selected.size} / ${colorLabel}: ${selected.stock} pcs` : `Ukuran ${selected.size} warna ${colorLabel} sedang habis`)
    : (colorStock > 0 ? `Pilih ukuran untuk melihat stok (${colorStock} pcs tersedia untuk warna ${colorLabel})` : `Warna ${colorLabel} sedang habis`);
  const imageUrl = colorImage || coverImage || FALLBACK_IMAGE;

  return (
    <div className="mx-auto max-w-[1300px] px-[6vw] pb-24 pt-8 md:pt-12">
      <p className="mb-8 text-xs text-[#9c8980]">
        <Link to="/" className="hover:text-primary">Beranda</Link> / <Link to="/koleksi" className="hover:text-primary">Koleksi</Link> / {categorySlug
          ? <Link to={`/koleksi?category=${encodeURIComponent(categorySlug)}`} className="hover:text-primary">{product.category}</Link>
          : <span>{product.category ?? 'Kategori belum ditentukan'}</span>} / {product.name}
      </p>
      <section className="grid gap-8 md:grid-cols-[1.1fr_.9fr] md:gap-14">
        <div className="relative aspect-[3/4] overflow-hidden bg-accent md:sticky md:top-24 md:self-start">
          <img
            src={imageUrl}
            alt={product.name}
            onError={(event) => { event.currentTarget.src = FALLBACK_IMAGE; }}
            className="photo h-full w-full object-cover"
          />
        </div>

        <div className="max-w-[480px]">
          <p className="eyebrow mb-3 text-[#9b7668]">{product.category ?? 'Kategori belum ditentukan'} - {product.material ?? 'Belum ditentukan'}</p>
          <h1 className="font-display text-4xl leading-tight md:text-[46px]">{product.name}</h1>
          <p className="mt-5 text-2xl font-semibold">{formatRupiah(selected?.price ?? product.price)}</p>
          {product.description != null && <p className="mt-5 leading-relaxed text-[#75635a]">{product.description}</p>}

          <div className="mt-8">
            <p className="mb-3 flex justify-between text-sm font-semibold">Warna <span className="font-normal text-muted-foreground">{colorLabel}</span></p>
            <div className="flex flex-wrap gap-2">
              {colors.map((c) => {
                const hasStock = product.variants.some((v) => normalizeColorKey(v.color) === normalizeColorKey(c) && v.stock > 0);
                const label = c ?? EMPTY_COLOR_LABEL;
                return (
                  <button
                    key={c ?? '__unknown-color'}
                    type="button"
                    onClick={() => { setColor(c); setSize(''); }}
                    aria-pressed={color === c}
                    aria-label={`Pilih warna ${label}`}
                    className={cn(
                      'border px-3.5 py-2 text-xs transition-colors',
                      color === c ? 'border-brown bg-brown text-ivory' : 'border-input bg-white hover:border-brown',
                      !hasStock && 'text-muted-foreground line-through',
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-7">
            <p className="mb-3 text-sm font-semibold">Ukuran</p>
            <div className="flex flex-wrap gap-2">
              {sizesForColor.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  disabled={v.stock === 0}
                  onClick={() => setSize(v.size)}
                  aria-pressed={size === v.size}
                  className={cn(
                    'h-11 min-w-12 border px-3 text-sm transition-colors',
                    size === v.size ? 'border-brown bg-brown text-ivory' : 'border-input bg-white hover:border-brown',
                    'disabled:cursor-not-allowed disabled:bg-secondary disabled:text-muted-foreground disabled:line-through',
                  )}
                >
                  {v.size}
                </button>
              ))}
            </div>
            <p className={cn('mt-3 flex items-center gap-1.5 text-sm', selected?.stock === 0 || colorStock === 0 ? 'text-destructive' : 'text-success')}>
              <Icon name={selected?.stock === 0 || colorStock === 0 ? 'alert' : 'check'} size={16} /> {stockText}
            </p>
          </div>

          {WHATSAPP_NUMBER && (
            <Button
              asChild
              variant="outline"
              size="lg"
              className="mt-8 w-full transition-colors duration-200 hover:border-primary hover:bg-primary hover:text-white"
            >
              <a href={whatsappHref} target="_blank" rel="noopener noreferrer" aria-label="Pesan produk ini lewat WhatsApp">
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="size-5">
                  <path d={WHATSAPP_ICON_PATH} />
                </svg>
                Pesan via WhatsApp
              </a>
            </Button>
          )}
          {WHATSAPP_NUMBER && (
            <p className="mt-3 text-center text-xs text-muted-foreground">Pemesanan & pembayaran dilakukan di platform tujuan.</p>
          )}

          <dl className="mt-8 divide-y border-y text-sm">
            <div className="flex justify-between py-3.5"><dt className="text-muted-foreground">Bahan</dt><dd>{product.material ?? 'Belum ditentukan'}</dd></div>
            <div className="flex justify-between py-3.5"><dt className="text-muted-foreground">Warna tersedia</dt><dd>{colors.map((value) => value ?? EMPTY_COLOR_LABEL).join(', ') || EMPTY_COLOR_LABEL}</dd></div>
            <div className="flex justify-between py-3.5"><dt className="text-muted-foreground">Total stok</dt><dd>{product.totalStock} pcs</dd></div>
          </dl>
        </div>
      </section>
    </div>
  );
}
