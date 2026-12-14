import { useState, useEffect, useCallback } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Ticket, PlusCircle, Briefcase, LayoutGrid, Users, Building2, Tag,
  Bell, UserCircle, LogOut, Menu, X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { notificationsApi } from '../services/api';
import { ROLE_LABELS, PRIORITY_META } from '../utils/constants';

const NAV_BY_ROLE = {
  employee: [
    { to: '/tickets', label: 'Ticketlarım', icon: Ticket, end: true },
    { to: '/tickets/new', label: 'Yeni Ticket', icon: PlusCircle },
  ],
  it_staff: [
    { to: '/tickets', label: 'Tüm Ticketlar', icon: Ticket, end: true },
    { to: '/workload', label: 'İş Yüküm', icon: Briefcase },
  ],
  admin: [
    { to: '/admin', label: 'Dashboard', icon: LayoutGrid, end: true },
    { to: '/tickets', label: 'Ticketlar', icon: Ticket },
    { to: '/admin/users', label: 'Kullanıcılar', icon: Users },
    { to: '/admin/departments', label: 'Departmanlar', icon: Building2 },
    { to: '/admin/categories', label: 'Kategoriler', icon: Tag },
  ],
};

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);

  const fetchUnread = useCallback(() => {
    notificationsApi
      .list()
      .then((res) => setUnreadCount(res.data.unreadCount))
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchUnread();
    const id = setInterval(fetchUnread, 30000);
    return () => clearInterval(id);
  }, [fetchUnread]);

  if (!user) return null;
  const navItems = NAV_BY_ROLE[user.role] || [];

  return (
    <div className="flex min-h-screen bg-paper">
      {mobileOpen && (
        <div className="fixed inset-0 z-30 bg-ink/40 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      <aside
        className={`fixed z-40 flex h-screen w-64 flex-col bg-ink text-white transition-transform duration-200 lg:sticky lg:top-0 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-5 py-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded bg-amber font-mono text-sm font-semibold text-ink">
              İT
            </div>
            <div>
              <p className="text-sm font-semibold leading-tight">İT Destek Merkezi</p>
              <p className="text-xs text-white/50">{ROLE_LABELS[user.role]}</p>
            </div>
          </div>
          <button className="text-white/60 lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Menüyü kapat">
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded px-3 py-2 text-sm transition-colors ${
                  isActive ? 'bg-white/10 font-medium text-white' : 'text-white/70 hover:bg-white/5 hover:text-white'
                }`
              }
            >
              <Icon size={18} strokeWidth={1.75} />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-white/10 px-3 py-4">
          <button
            onClick={logout}
            className="flex w-full items-center gap-3 rounded px-3 py-2 text-sm text-white/70 transition-colors hover:bg-white/5 hover:text-white"
          >
            <LogOut size={18} strokeWidth={1.75} />
            Çıkış Yap
          </button>
        </div>
      </aside>

      <div className="flex min-h-screen flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-surface px-4 py-3 lg:px-8">
          <button className="text-ink lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Menüyü aç">
            <Menu size={22} />
          </button>
          <div className="hidden lg:block" />

          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/notifications')}
              className="relative rounded p-2 text-slate transition-colors hover:bg-paper hover:text-ink"
              aria-label="Bildirimler"
            >
              <Bell size={20} strokeWidth={1.75} />
              {unreadCount > 0 && (
                <span
                  className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold text-white"
                  style={{ backgroundColor: PRIORITY_META.critical.color }}
                >
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            <button
              onClick={() => navigate('/profile')}
              className="flex items-center gap-2 rounded px-2 py-1.5 text-sm text-ink transition-colors hover:bg-paper"
            >
              <UserCircle size={22} strokeWidth={1.5} className="text-slate" />
              <span className="hidden font-medium sm:inline">{user.full_name}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8">
          <Outlet context={{ refreshNotifications: fetchUnread }} />
        </main>
      </div>
    </div>
  );
}
