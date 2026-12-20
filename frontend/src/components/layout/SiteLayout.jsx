import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { ChatWidget, openChat } from '@/components/chat/ChatWidget';
import { Icon } from '@/lib/icons';
import { cn } from '@/lib/utils';

export function Logo({ className, light = false }) {
  return (
    <Link to="/" className={cn('font-display text-[25px] font-semibold tracking-[-0.05em] whitespace-nowrap', light ? 'text-white' : 'text-brown', className)}>
      halika<span className="text-primary">.clo</span>
    </Link>
  );
}

const NAV = [
  { to: '/', label: 'Beranda', end: true },
  { to: '/koleksi', label: 'Koleksi' },
  { to: '/tentang-kami', label: 'Tentang Kami' },
];

function Header() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const isActive = (to) => location.pathname === to;

  return (
    <>
      <div className="bg-brown px-5 py-2 text-center text-[11px] tracking-[0.06em] text-[#fffaf4]">
        Stok di website diperbarui langsung oleh toko · Tanya Halika Assistant kapan saja
      </div>
      <header className="sticky top-0 z-30 border-b border-[#ede5dc] bg-ivory/95 backdrop-blur">
        {/* Kolom kiri dan kanan sama lebar agar logo tepat di tengah */}
        <div className="mx-auto grid h-16 max-w-[1440px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 px-[5vw] md:h-[76px] md:px-[6vw]">
          <div className="flex items-center">
            <button type="button" className="-ml-2 p-2 md:hidden" onClick={() => setOpen(true)} aria-label="Buka menu">
              <Icon name="menu" />
            </button>
            <nav className="hidden gap-4 md:flex lg:gap-5" aria-label="Navigasi utama">
              {NAV.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn('whitespace-nowrap py-2 text-xs transition-colors hover:text-primary', isActive(item.to) && 'text-primary')}
                >
                  <span className={cn('block py-1', isActive(item.to) && 'border-b border-primary')}>{item.label}</span>
                </Link>
              ))}
            </nav>
          </div>
          <Logo className="lg:text-[27px]" />
          <div className="flex items-center justify-end">
            <button type="button" className="p-2.5 hover:text-primary md:-mr-2.5" onClick={() => navigate('/koleksi?focus=search')} aria-label="Cari produk">
              <Icon name="search" />
            </button>
          </div>
        </div>
      </header>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <Logo className="mb-4" />
          <nav className="flex flex-col" aria-label="Menu ponsel">
            {NAV.map((item) => (
              <Link key={item.to} to={item.to} onClick={() => setOpen(false)} className="border-b py-4 text-base">
                {item.label}
              </Link>
            ))}
          </nav>
        </SheetContent>
      </Sheet>
    </>
  );
}

// Tautan sosial dari env; ikon hanya tampil jika variabelnya terisi
const WHATSAPP_NUMBER = import.meta.env.VITE_WHATSAPP_NUMBER || '';
const TIKTOK_URL = import.meta.env.VITE_TIKTOK_URL || '';

const SOCIAL_LINKS = [
  WHATSAPP_NUMBER && {
    label: 'WhatsApp',
    href: `https://wa.me/${WHATSAPP_NUMBER}`,
    path: 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z',
  },
  TIKTOK_URL && {
    label: 'TikTok',
    href: TIKTOK_URL,
    path: 'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07Z',
  },
].filter(Boolean);

function Footer() {
  return (
    <footer className="bg-brown px-[6vw] pb-28 pt-14 text-cream md:pb-8">
      <div className="mx-auto grid max-w-[1440px] gap-10 md:grid-cols-[1.5fr_.7fr_.7fr]">
        <div>
          <Logo light />
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#cfbeb1]">
            Busana perempuan yang dirancang untuk menemani setiap cerita dan langkahmu.
          </p>
          {SOCIAL_LINKS.length > 0 && (
            <div className="mt-6 flex items-center gap-4">
              {SOCIAL_LINKS.map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={s.label}
                  className="text-cream transition-colors duration-200 hover:text-primary"
                >
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="size-5">
                    <path d={s.path} />
                  </svg>
                </a>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-col items-start gap-2.5 text-sm">
          <b className="eyebrow mb-1 text-sm md:text-base">Menu</b>
          <Link to="/" className="hover:text-primary">Beranda</Link>
          <Link to="/koleksi" className="hover:text-primary">Koleksi</Link>
          <Link to="/tentang-kami" className="hover:text-primary">Tentang Kami</Link>
        </div>
        <div className="flex flex-col items-start gap-2.5 text-sm">
          <b className="eyebrow mb-1 text-sm md:text-base">Bantuan</b>
          <button type="button" onClick={() => openChat('Ukuran yang tersedia apa saja?')} className="hover:text-primary">Tanya ukuran</button>
          <button type="button" onClick={() => openChat()} className="hover:text-primary">Halika Assistant</button>
        </div>
      </div>
      <div className="mx-auto mt-12 max-w-[1440px] border-t border-cream/15 pt-6 text-center text-xs text-[#cfbeb1]/80">
        © 2026 Halika.Clo. All rights reserved.
      </div>
    </footer>
  );
}

function MobileNav() {
  const item = 'flex flex-1 flex-col items-center gap-1 py-2 text-[11px]';
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-ivory/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="Navigasi bawah">
      <NavLink to="/" end className={({ isActive }) => cn(item, isActive && 'text-primary')}>
        <Icon name="home" size={20} /> Beranda
      </NavLink>
      <NavLink to="/koleksi" className={({ isActive }) => cn(item, isActive && 'text-primary')}>
        <Icon name="grid" size={20} /> Koleksi
      </NavLink>
      <button type="button" onClick={() => openChat()} className={item}>
        <Icon name="sparkle" size={20} /> Tanya Halika
      </button>
    </nav>
  );
}

export function SiteLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#konten" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[70] focus:bg-brown focus:px-3 focus:py-2 focus:text-white">
        Lewati ke konten
      </a>
      <Header />
      <main id="konten" className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <MobileNav />
      <ChatWidget />
    </div>
  );
}
