import { useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { PageLoader } from '@/components/feedback';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import Login from '@/pages/admin/Login';
import { Icon } from '@/lib/icons';
import { cn } from '@/lib/utils';

const MENU = [
  { to: '/admin', icon: 'grid', label: 'Dashboard', end: true },
  { to: '/admin/produk', icon: 'box', label: 'Produk & Stok' },
  { to: '/admin/chat', icon: 'message', label: 'Riwayat Chat' },
  { to: '/admin/panduan', icon: 'book', label: 'Panduan' },
];

// Pilihan buka/tutup sidebar desktop disimpan per browser; default terbuka
const SIDEBAR_KEY = 'halika_admin_sidebar';

const readCollapsed = () => {
  try { return localStorage.getItem(SIDEBAR_KEY) === 'collapsed'; } catch { return false; }
};

const saveCollapsed = (collapsed) => {
  try { localStorage.setItem(SIDEBAR_KEY, collapsed ? 'collapsed' : 'open'); } catch { /* storage tidak tersedia */ }
};

function SidebarContent({ onNavigate, collapsed = false }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const adminName = user?.displayName || user?.name || 'Admin';
  const initials = adminName.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();

  const handleLogout = () => {
    logout();
    onNavigate?.();
    navigate('/admin', { replace: true });
  };

  return (
    <div className="flex h-full flex-col">
      <Link to="/" className="font-display text-[25px] font-semibold tracking-[-0.05em] text-white" onClick={onNavigate} aria-label={collapsed ? 'halika.clo' : undefined}>
        {collapsed
          ? <span className="block text-center">h<span className="text-[#d79a9c]">.</span></span>
          : <>halika<span className="text-[#d79a9c]">.clo</span></>}
      </Link>
      {/* Saat tertutup label tetap memakai tempat agar ikon menu tidak bergeser vertikal */}
      <small className={cn('mb-3 mt-8 px-2.5 text-[9px] tracking-[0.16em] text-white/50', collapsed && 'invisible whitespace-nowrap')}>ADMIN PANEL</small>
      <nav className="flex flex-col gap-1" aria-label="Menu admin">
        {MENU.map((m) => (
          <NavLink
            key={m.to}
            to={m.to}
            end={m.end}
            onClick={onNavigate}
            className={({ isActive }) => cn(
              'flex items-center gap-3 rounded-md border-l-2 border-transparent px-3 py-3 text-sm text-[#d2c4bb] transition-colors hover:bg-white/5 hover:text-white',
              isActive && 'border-[#d79a9c] bg-white/10 text-white',
              collapsed && 'group relative min-h-11',
            )}
          >
            <Icon name={m.icon} size={19} />
            {collapsed ? (
              <>
                <span className="sr-only">{m.label}</span>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-full top-1/2 ml-4 -translate-y-1/2 whitespace-nowrap rounded-md bg-brown px-3 py-1.5 text-xs text-ivory opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                >
                  {m.label}
                </span>
              </>
            ) : m.label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto border-t border-cream/15 pt-4">
        <div className={cn('flex items-center gap-2', collapsed && 'flex-col')}>
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-xs text-white" title={collapsed ? adminName : undefined}>{initials}</span>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white" title={adminName}>{adminName}</p>
              <p className="truncate text-xs text-cream/70" title={user?.email}>{user?.email}</p>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className={cn(
              'grid size-9 shrink-0 place-items-center rounded-md text-cream/70 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-cream',
              collapsed ? 'group relative' : '-ml-1',
            )}
            aria-label="Keluar"
            title={collapsed ? undefined : 'Keluar'}
          >
            <Icon name="logout" size={18} />
            {collapsed && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-full top-1/2 ml-5 -translate-y-1/2 whitespace-nowrap rounded-md bg-brown px-3 py-1.5 text-xs text-ivory opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                Keluar
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export function AdminLayout() {
  const { user, checking, sessionError, retrySession } = useAuth();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);

  const toggleSidebar = () => {
    saveCollapsed(!collapsed);
    setCollapsed(!collapsed);
  };

  if (checking) return <PageLoader label="Memeriksa sesi login..." />;
  if (sessionError) {
    const status = sessionError.response?.status;
    const message = status >= 500
      ? 'Server sedang mengalami gangguan. Coba periksa sesi lagi beberapa saat.'
      : 'Sesi belum dapat diperiksa. Periksa koneksi internet lalu coba lagi.';

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f3ef] px-4">
        <div className="w-full max-w-md rounded-xl bg-white p-6 text-center shadow-sm">
          <p className="eyebrow mb-2 text-primary">Admin Halika.Clo</p>
          <h1 className="text-xl font-semibold">Tidak dapat memeriksa sesi</h1>
          <p className="mt-2 text-sm text-muted-foreground" role="alert">{message}</p>
          <Button type="button" className="mt-5" onClick={retrySession}>
            Coba lagi
          </Button>
        </div>
      </div>
    );
  }
  // Pengguna tanpa login melihat form login di URL yang sama (tanpa redirect)
  if (!user) return <Login />;

  return (
    <div
      className={cn(
        'min-h-screen bg-[#f6f3ef] md:grid md:transition-[grid-template-columns] md:duration-200 md:ease-out motion-reduce:transition-none',
        collapsed ? 'md:grid-cols-[72px_1fr]' : 'md:grid-cols-[240px_1fr]',
      )}
    >
      <aside id="admin-sidebar" className="sticky top-0 z-20 hidden h-screen bg-brown text-[#f7efe7] md:block">
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={collapsed ? 'Buka sidebar' : 'Tutup sidebar'}
          aria-expanded={!collapsed}
          aria-controls="admin-sidebar"
          className="absolute -right-3.5 top-8 z-10 grid size-7 place-items-center rounded-full border border-border bg-ivory text-brown shadow-sm outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <Icon name={collapsed ? 'arrow' : 'arrowLeft'} size={16} />
        </button>
        {/* Lebar isi dibuat tetap dan dipotong saat terbuka agar teks tidak turun baris selama transisi.
            Saat tertutup tidak dipotong supaya tooltip terlihat. */}
        <div className={cn('h-full pb-4 pt-7 transition-[padding] duration-200 ease-out motion-reduce:transition-none', collapsed ? 'px-3' : 'overflow-hidden px-5')}>
          <div className={cn('h-full', collapsed ? 'w-12' : 'w-[200px]')}>
            <SidebarContent collapsed={collapsed} />
          </div>
        </div>
      </aside>

      <div className="sticky top-0 z-30 flex items-center justify-between bg-brown px-4 py-3 text-white md:hidden">
        <button type="button" onClick={() => setOpen(true)} className="p-1.5" aria-label="Buka menu admin"><Icon name="menu" /></button>
        <span className="font-display text-xl">halika<span className="text-[#d79a9c]">.clo</span> <small className="font-sans text-[10px] tracking-widest text-white/60">ADMIN</small></span>
        <span className="w-8" />
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="bg-brown text-white">
          <SheetTitle className="sr-only">Menu admin</SheetTitle>
          <SidebarContent onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>

      <main className="min-w-0 px-4 py-6 sm:px-6 md:px-[3.5vw] md:py-9">
        <Outlet />
      </main>
    </div>
  );
}

export function AdminPageHeader({ eyebrow, title, description, actions }) {
  return (
    <header className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        {eyebrow && <p className="eyebrow mb-2 text-muted-foreground">{eyebrow}</p>}
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}
