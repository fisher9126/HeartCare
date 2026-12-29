// Sidebar nhân sự có nhóm menu con xổ ra/thu lại (accordion) + thanh trên có breadcrumb & nút Sáng/Tối
// — bố cục theo video tham khảo (Mento: Workspace › Overview).
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../lib/theme';
import { ROLE_LABEL } from '../lib/format';

const NAV = [
  {
    section: 'Lễ tân',
    roles: ['RECEPTIONIST', 'ADMIN'],
    items: [
      { path: '/le-tan', icon: 'dashboard', label: 'Bảng điều phối' },
      {
        path: '/lich-bac-si',
        icon: 'calendar_month',
        label: 'Quản lý phòng khám',
        children: [
          { tab: 'patients', label: 'Hồ sơ bệnh nhân' },
          { tab: 'schedules', label: 'Lịch làm việc bác sĩ' },
          { tab: 'absences', label: 'Ngày nghỉ đột xuất' },
        ],
      },
    ],
  },
  {
    section: 'Bác sĩ',
    roles: ['DOCTOR'],
    items: [
      {
        path: '/hang-doi',
        icon: 'groups',
        label: 'Khám bệnh',
        children: [
          { tab: 'queue', label: 'Hàng đợi hôm nay' },
          { tab: 'upcoming', label: 'Lịch hẹn sắp tới' },
          { tab: 'records', label: 'Bệnh án đã ghi' },
          { tab: 'schedule', label: 'Lịch làm việc của tôi' },
        ],
      },
      { path: '/kham-benh', icon: 'stethoscope', label: 'Màn hình khám' },
    ],
  },
  {
    section: 'Quản trị',
    roles: ['ADMIN'],
    items: [
      { path: '/thong-ke', icon: 'monitoring', label: 'Tổng quan & Thống kê' },
      {
        path: '/quan-tri',
        icon: 'manage_accounts',
        label: 'Nhân sự & Hệ thống',
        children: [
          { tab: 'users', label: 'Tài khoản' },
          { tab: 'logs', label: 'Nhật ký hệ thống' },
        ],
      },
      {
        path: '/danh-muc',
        icon: 'category',
        label: 'Danh mục phòng khám',
        children: [
          { tab: 'specialties', label: 'Chuyên khoa' },
          { tab: 'doctors', label: 'Bác sĩ' },
          { tab: 'medicines', label: 'Danh mục thuốc' },
          { tab: 'records', label: 'Bệnh án' },
        ],
      },
    ],
  },
];

export function findNavLabel(pathname, tab) {
  for (const g of NAV) {
    for (const it of g.items) {
      if (it.path === pathname) {
        const child = it.children?.find((c) => c.tab === tab) || it.children?.[0];
        return { section: g.section, item: it.label, child: child?.label };
      }
    }
  }
  return null;
}

function NavItem({ item }) {
  const location = useLocation();
  const [params] = useSearchParams();
  const active = location.pathname === item.path;
  const [open, setOpen] = useState(active);
  useEffect(() => { if (active) setOpen(true); }, [active]);
  const currentTab = params.get('tab') || item.children?.[0]?.tab;

  const base = 'w-full flex items-center gap-2.5 px-3 py-2 rounded font-label text-label-lg transition-colors';
  const cls = active
    ? `${base} bg-light-primary-container text-light-on-primary-container`
    : `${base} text-light-on-surface-variant hover:bg-light-surface-muted hover:text-light-on-surface`;

  if (!item.children) {
    return (
      <a href={`#${item.path}`} className={cls}>
        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">{item.icon}</span>
        <span className="flex-1 text-left">{item.label}</span>
      </a>
    );
  }
  return (
    <div>
      <div className="flex items-center">
        <a href={`#${item.path}`} className={cls} onClick={() => setOpen(true)}>
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">{item.icon}</span>
          <span className="flex-1 text-left">{item.label}</span>
          <motion.span
            role="button"
            tabIndex={0}
            aria-label={open ? 'Thu gọn' : 'Mở rộng'}
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen((o) => !o); }}
            animate={{ rotate: open ? 90 : 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
            className="material-symbols-outlined text-[18px] opacity-70"
          >
            chevron_right
          </motion.span>
        </a>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
            className="overflow-hidden"
          >
            <div className="ml-[22px] pl-3 border-l border-light-outline-variant flex flex-col gap-0.5 py-1">
              {item.children.map((c, i) => {
                const childActive = active && currentTab === c.tab;
                return (
                  <motion.a
                    key={c.tab}
                    href={`#${item.path}?tab=${c.tab}`}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0, transition: { delay: i * 0.04 } }}
                    className={`relative px-2.5 py-1.5 rounded text-body-sm ${childActive ? 'text-light-on-surface font-semibold' : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-muted'}`}
                  >
                    {childActive && (
                      <motion.span layoutId="nav-child-dot" className="absolute -left-[15px] top-1/2 -translate-y-1/2 w-[5px] h-[5px] rounded-full bg-light-primary" />
                    )}
                    {c.label}
                  </motion.a>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function StaffSidebar({ subtitle = 'Clinical Workspace', onNavigate }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const role = user?.role;

  return (
    <aside className="w-64 shrink-0 bg-light-surface-card border-r border-light-outline-variant min-h-screen flex flex-col justify-between p-4 sticky top-0 h-screen overflow-y-auto">
      <div className="flex flex-col gap-6" onClick={(e) => e.target.closest('a') && onNavigate?.()}>
        <div className="flex items-center gap-2.5 px-2 pt-1">
          <div className="w-9 h-9 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-lg" style={{ fontVariationSettings: '"FILL" 1' }} aria-hidden="true">favorite</span>
          </div>
          <div>
            <span className="font-headline text-title-md text-light-on-surface block">HeartCare AI</span>
            <span className="text-label-md text-light-on-surface-variant">{subtitle}</span>
          </div>
        </div>

        <nav className="flex flex-col gap-5" aria-label="Điều hướng nhân sự">
          {NAV.filter((g) => g.roles.includes(role)).map((g) => (
            <div key={g.section} className="flex flex-col gap-1">
              <span className="px-3 text-label-sm text-light-on-surface-variant uppercase tracking-wider">{g.section}</span>
              {g.items.map((it) => <NavItem key={it.path} item={it} />)}
            </div>
          ))}
        </nav>
      </div>

      <div className="pt-4 border-t border-light-outline-variant flex flex-col gap-3">
        <div className="flex items-center gap-2.5 px-2">
          <div className="w-9 h-9 rounded-full bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center font-semibold text-label-lg shrink-0">
            {(user?.fullName || '?').split(' ').slice(-1)[0]?.[0]}
          </div>
          <div className="min-w-0">
            <p className="text-label-lg text-light-on-surface truncate">{user?.fullName}</p>
            <p className="text-body-sm text-light-on-surface-variant truncate">{ROLE_LABEL[user?.role] || user?.role}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => { logout(); navigate('/dang-nhap'); }}
          className="w-full py-2 px-3 rounded border border-light-outline-variant text-label-md text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container flex items-center justify-center gap-2 transition-colors"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">logout</span>
          <span>Đăng xuất</span>
        </button>
      </div>
    </aside>
  );
}

export function ThemeToggle({ className = '' }) {
  const { theme, toggle } = useTheme();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
      title={theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}
      className={`relative w-9 h-9 rounded-full border border-light-outline-variant bg-light-surface-card text-light-on-surface-variant hover:text-light-on-surface flex items-center justify-center overflow-hidden ${className}`}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={theme}
          className="material-symbols-outlined text-[20px]"
          initial={{ y: 14, rotate: -90, opacity: 0 }}
          animate={{ y: 0, rotate: 0, opacity: 1 }}
          exit={{ y: -14, rotate: 90, opacity: 0 }}
          transition={{ duration: 0.22 }}
        >
          {theme === 'dark' ? 'light_mode' : 'dark_mode'}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

/** Khung trang nhân sự: sidebar + thanh trên (breadcrumb, tìm nhanh ⌘K, Sáng/Tối). */
export function StaffLayout({ subtitle, children }) {
  const location = useLocation();
  const [params] = useSearchParams();
  const [mobileOpen, setMobileOpen] = useState(false);
  const nav = findNavLabel(location.pathname, params.get('tab'));
  const crumbs = nav ? [nav.section, nav.item, nav.child].filter(Boolean) : ['Workspace'];

  return (
    <div className="min-h-screen flex bg-light-surface">
      <div className="hidden lg:block">
        <StaffSidebar subtitle={subtitle} />
      </div>
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div className="fixed inset-0 z-[9960] bg-slate-950/40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileOpen(false)} />
            <motion.div className="fixed left-0 top-0 bottom-0 z-[9961] lg:hidden" initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ type: 'spring', stiffness: 380, damping: 36 }}>
              <StaffSidebar subtitle={subtitle} onNavigate={() => setMobileOpen(false)} />
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 px-4 lg:px-8 flex items-center gap-3 bg-light-surface/80 backdrop-blur border-b border-light-outline-variant">
          <button type="button" className="lg:hidden p-1.5 rounded hover:bg-light-surface-muted" onClick={() => setMobileOpen(true)} aria-label="Mở menu">
            <span className="material-symbols-outlined">menu</span>
          </button>
          <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant hidden lg:inline">dock_to_right</span>
          <nav className="flex items-center gap-1 text-body-sm text-light-on-surface-variant min-w-0" aria-label="Breadcrumb">
            {crumbs.map((c, i) => (
              <span key={c + i} className="flex items-center gap-1 min-w-0">
                {i > 0 && <span className="material-symbols-outlined text-[16px] opacity-60">chevron_right</span>}
                <motion.span
                  key={c}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`truncate ${i === crumbs.length - 1 ? 'text-light-on-surface font-medium' : ''}`}
                >
                  {c}
                </motion.span>
              </span>
            ))}
          </nav>
          <div className="flex-1" />
          <button
            type="button"
            onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))}
            className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-card text-body-sm text-light-on-surface-variant hover:text-light-on-surface"
          >
            <span className="material-symbols-outlined text-[18px]">search</span>
            Tìm màn hình
            <kbd className="font-mono text-label-sm px-1.5 py-0.5 rounded bg-light-surface-muted">Ctrl K</kbd>
          </button>
          <ThemeToggle />
        </header>
        <motion.main
          key={location.pathname + location.search}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 flex flex-col gap-6"
        >
          {children}
        </motion.main>
      </div>
    </div>
  );
}
