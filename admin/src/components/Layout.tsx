import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BellRing,
  Building2,
  ClipboardCheck,
  CreditCard,
  Handshake,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ReceiptText,
  Star,
  Store,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { initials } from '../lib/format';

const ADMIN_NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/stores', label: 'Toko', icon: Store },
  { to: '/users', label: 'Pengguna', icon: Users },
  { to: '/merchants', label: 'Merchant', icon: Handshake },
  { to: '/markets', label: 'Pasar', icon: Building2 },
  { to: '/reviews', label: 'Ulasan', icon: Star },
  { to: '/verifications', label: 'Verifikasi', icon: ClipboardCheck },
  { to: '/subscriptions', label: 'Langganan', icon: CreditCard },
  { to: '/invoices', label: 'Invoice', icon: ReceiptText },
  { to: '/notifications', label: 'Notifikasi', icon: BellRing },
];

const MERCHANT_NAV = [
  { to: '/merchant', label: 'Ringkasan', icon: LayoutDashboard },
  { to: '/merchant/stores', label: 'Toko saya', icon: Store },
  { to: '/merchant/products', label: 'Produk', icon: Package },
];

export function Layout() {
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  const items = user?.role === 'MERCHANT' ? MERCHANT_NAV : ADMIN_NAV;

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  const current = [...items]
    .sort((a, b) => b.to.length - a.to.length)
    .find(
      (item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`),
    );

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'is-open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">D</div>
          <div>
            <strong>DIGIXNUSA</strong>
            <span>Admin & Merchant Console</span>
          </div>
          <button
            type="button"
            className="icon-button sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Tutup menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <span className="sidebar-label">
            {user?.role === 'MERCHANT' ? 'Menu merchant' : 'Menu utama'}
          </span>
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/merchant'}
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
              >
                <Icon size={19} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="avatar">{initials(user?.fullName, user?.email ?? 'A')}</div>
            <div className="sidebar-user-meta">
              <strong>{user?.fullName ?? user?.role}</strong>
              <span>{user?.email}</span>
            </div>
            <button type="button" className="icon-button" onClick={logout} title="Keluar">
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      {sidebarOpen ? (
        <button
          type="button"
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-label="Tutup menu"
        />
      ) : null}

      <div className="app-main">
        <header className="topbar">
          <button
            type="button"
            className="icon-button menu-toggle"
            onClick={() => setSidebarOpen(true)}
            aria-label="Buka menu"
          >
            <Menu size={20} />
          </button>
          <div className="topbar-title">{current?.label ?? 'Admin'}</div>
          <div className="topbar-right">
            <span className="topbar-badge">v1.2</span>
            <div className="avatar small">{initials(user?.fullName, user?.email ?? 'A')}</div>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
