import { useEffect, useState, type ReactNode } from 'react';
import {
  Activity,
  BarChart3,
  BedDouble,
  Bell,
  Building2,
  CalendarClock,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FileCheck2,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Settings,
  ShieldAlert,
  Sparkles,
  UserCog,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useAuth } from '../../contexts/AuthContext';
import { db, formatFirestoreDate } from '../../lib/firebase';
import { getNavForRole } from '../../lib/permissions';
import {
  ROLE_LABELS,
  type AppNotification,
  type ModuleKey,
} from '../../types/simas';

const ICONS: Record<ModuleKey, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  students: Users,
  dorms: Building2,
  attendance: CheckSquare,
  leaves: FileCheck2,
  activities: CalendarClock,
  cleaning: Sparkles,
  discipline: ShieldAlert,
  counseling: HeartHandshake,
  facilities: Wrench,
  announcements: Megaphone,
  reports: BarChart3,
  users: UserCog,
  audit: Activity,
  settings: Settings,
};

export function AppShell({
  activeModule,
  onNavigate,
  children,
}: {
  activeModule: ModuleKey;
  onNavigate: (key: ModuleKey) => void;
  children: ReactNode;
}) {
  const { profile, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const role = profile?.role || 'santri';
  const navItems = getNavForRole(role);
  const activeNav = navItems.find((i) => i.key === activeModule) || navItems[0];

  const groupedSections = navItems.reduce<Record<string, typeof navItems>>((acc, item) => {
    if (!acc[item.section]) acc[item.section] = [];
    acc[item.section].push(item);
    return acc;
  }, {});

  // Real-time scoped notification listener (strictly filtered by userId)
  useEffect(() => {
    const uid = profile?.uid;
    if (!uid) return;
    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(15)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setNotifications(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }))
        );
      },
      (err) => {
        console.warn('Notification listener skipped:', err.message);
      }
    );
    return unsub;
  }, [profile?.uid]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markRead = async (n: AppNotification) => {
    if (n.isRead) return;
    try {
      await updateDoc(doc(db, 'notifications', n.id), { isRead: true });
    } catch {
      // ignore if denied
    }
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-[#243B64] text-white select-none">
      {/* Brand header */}
      <div
        className={`flex items-center gap-3 px-4 h-16 border-b border-white/10 shrink-0 ${
          collapsed && !isMobile ? 'justify-center px-2' : ''
        }`}
      >
        <img
          src="/src/assets/images/pesantren_emblem_1797992149786.jpg"
          alt="Logo SIMAS"
          referrerPolicy="no-referrer"
          className="w-9 h-9 rounded-lg object-cover border border-[#C6A66B]/60 shrink-0"
        />
        {(!collapsed || isMobile) && (
          <div className="min-w-0 flex-1">
            <p className="font-display text-sm font-semibold tracking-tight text-white truncate">
              SIMAS Pesantren
            </p>
            <p className="text-[11px] text-[#C6A66B] truncate">Manajemen Asrama</p>
          </div>
        )}
        {isMobile && (
          <button
            onClick={() => setMobileOpen(false)}
            className="p-1.5 text-white/80 hover:text-white cursor-pointer"
            aria-label="Tutup menu"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Navigation items */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
        {Object.entries(groupedSections).map(([sectionName, items]) => (
          <div key={sectionName}>
            {(!collapsed || isMobile) && (
              <p className="px-3 mb-1.5 text-[10px] font-medium tracking-wider uppercase text-white/50">
                {sectionName}
              </p>
            )}
            <div className="space-y-0.5">
              {items.map((item) => {
                const Icon = ICONS[item.key] || BedDouble;
                const isActive = item.key === activeModule;
                return (
                  <button
                    key={item.key}
                    onClick={() => {
                      onNavigate(item.key);
                      setMobileOpen(false);
                    }}
                    title={collapsed && !isMobile ? item.label : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-[#C6A66B] text-[#1B2D4E]'
                        : 'text-[#E8EDF5] hover:bg-white/10 hover:text-white'
                    } ${collapsed && !isMobile ? 'justify-center px-2' : ''}`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom user info & collapse button */}
      <div className="p-3 border-t border-white/10 shrink-0 space-y-2">
        {(!collapsed || isMobile) && profile && (
          <div className="px-2 py-2 rounded-lg bg-[#1B2D4E]">
            <p className="text-xs font-medium text-white truncate">{profile.fullName}</p>
            <p className="text-[11px] text-[#C6A66B] truncate">{ROLE_LABELS[profile.role]}</p>
          </div>
        )}
        <div className="flex items-center gap-1.5">
          <button
            onClick={logout}
            title="Keluar"
            className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[#E8EDF5] hover:bg-white/10 transition-colors cursor-pointer ${
              collapsed && !isMobile ? 'px-2' : ''
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {(!collapsed || isMobile) && <span>Keluar</span>}
          </button>
          {!isMobile && (
            <button
              onClick={() => setCollapsed((c) => !c)}
              className="p-2 rounded-lg text-[#E8EDF5] hover:bg-white/10 transition-colors cursor-pointer"
              aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            >
              {collapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F2F3F5] text-[#30343B]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-[width] duration-200 ${
          collapsed ? 'w-[74px]' : 'w-[258px]'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#1B2D4E]/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-[272px] max-w-[85vw] h-full z-10">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-[#DFE2E8] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#243B64] hover:bg-[#F2F3F5] cursor-pointer"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#616773] hidden sm:inline whitespace-nowrap">
                {activeNav?.section || 'Utama'}
              </span>
              <span className="text-[#C5CAD3] hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-display font-semibold text-[#243B64] truncate">
                {activeNav?.label || 'Dashboard'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Notification Popover */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((v) => !v)}
                className="relative p-2 rounded-lg text-[#243B64] hover:bg-[#F5F0E6] transition-colors cursor-pointer"
                aria-label="Notifikasi"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#991B1B] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setNotifOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-white border border-[#DFE2E8] rounded-xl z-20 overflow-hidden shadow-lg shadow-[#1B2D4E]/10">
                    <div className="px-4 py-3 border-b border-[#DFE2E8] bg-[#F5F0E6]/50 flex items-center justify-between">
                      <span className="font-display text-xs font-semibold text-[#243B64]">
                        Notifikasi Internal
                      </span>
                      <span className="text-[11px] text-[#616773] tabular-nums">
                        {unreadCount} belum dibaca
                      </span>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-[#F2F3F5]">
                      {notifications.length === 0 ? (
                        <p className="p-5 text-xs text-[#616773] text-center">
                          Belum ada notifikasi untuk akun Anda.
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            onClick={() => markRead(n)}
                            className={`w-full text-left px-4 py-3 hover:bg-[#F5F0E6]/40 transition-colors cursor-pointer ${
                              n.isRead ? 'bg-white' : 'bg-[#E8EDF5]/45'
                            }`}
                          >
                            <p className="text-xs font-medium text-[#243B64]">{n.title}</p>
                            <p className="text-[11px] text-[#616773] mt-0.5 leading-relaxed">
                              {n.message}
                            </p>
                            <p className="text-[10px] text-[#947439] mt-1 tabular-nums">
                              {formatFirestoreDate(n.createdAt)}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="hidden sm:block text-right">
              <p className="text-xs font-medium text-[#243B64] leading-tight whitespace-nowrap">
                {profile?.fullName}
              </p>
              <p className="text-[11px] text-[#616773] leading-tight whitespace-nowrap">
                {profile ? ROLE_LABELS[profile.role] : ''}
              </p>
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
