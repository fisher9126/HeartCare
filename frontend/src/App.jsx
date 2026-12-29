import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { HashRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { enhancePage, installRipple, progress } from './lib/fx';
import { initScr01 } from './lib/scr01';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import Scr01 from './pages/Scr01';
import Scr02 from './pages/Scr02';
import Scr03 from './pages/Scr03';
import Scr04 from './pages/Scr04';
import Scr05 from './pages/Scr05';
import Scr06 from './pages/Scr06';
import Scr07 from './pages/Scr07';
import Scr08 from './pages/Scr08';
import Scr09 from './pages/Scr09';
import Scr10 from './pages/Scr10';
import Scr11 from './pages/Scr11';
import Scr12 from './pages/Scr12';

export const SCREENS = [
  { path: '/dang-nhap', el: Scr01, code: 'SCR-01', name: 'Đăng nhập / Đăng ký', group: 'Bệnh nhân', icon: 'login', roles: null },
  { path: '/', el: Scr02, code: 'SCR-02', name: 'Trang chủ & AI Triage', group: 'Bệnh nhân', icon: 'home', roles: null },
  { path: '/dat-lich', el: Scr03, code: 'SCR-03', name: 'Đặt lịch khám', group: 'Bệnh nhân', icon: 'calendar_add_on', roles: null },
  { path: '/lich-hen', el: Scr04, code: 'SCR-04', name: 'Lịch hẹn của tôi', group: 'Bệnh nhân', icon: 'event_note', roles: ['PATIENT'] },
  { path: '/ho-so', el: Scr05, code: 'SCR-05', name: 'Hồ sơ sức khỏe & Lịch sử khám', group: 'Bệnh nhân', icon: 'folder_shared', roles: ['PATIENT'] },
  { path: '/le-tan', el: Scr06, code: 'SCR-06', name: 'Bảng điều phối Lễ tân', group: 'Nhân viên', icon: 'support_agent', roles: ['RECEPTIONIST', 'ADMIN'] },
  { path: '/lich-bac-si', el: Scr07, code: 'SCR-07', name: 'Quản lý phòng khám', group: 'Nhân viên', icon: 'calendar_month', roles: ['RECEPTIONIST', 'ADMIN'] },
  { path: '/hang-doi', el: Scr08, code: 'SCR-08', name: 'Khám bệnh (Hàng đợi)', group: 'Nhân viên', icon: 'groups', roles: ['DOCTOR'] },
  { path: '/kham-benh', el: Scr09, code: 'SCR-09', name: 'Khám bệnh & Kê đơn', group: 'Nhân viên', icon: 'stethoscope', roles: ['DOCTOR'] },
  { path: '/thong-ke', el: Scr12, code: 'SCR-12', name: 'Tổng quan & Thống kê', group: 'Quản trị', icon: 'monitoring', roles: ['ADMIN'] },
  { path: '/quan-tri', el: Scr10, code: 'SCR-10', name: 'Nhân sự & Nhật ký hệ thống', group: 'Quản trị', icon: 'admin_panel_settings', roles: ['ADMIN'] },
  { path: '/danh-muc', el: Scr11, code: 'SCR-11', name: 'Danh mục Phòng khám', group: 'Quản trị', icon: 'category', roles: ['ADMIN'] },
];

function Page({ screen }) {
  const ref = useRef(null);
  const Comp = screen.el;
  useLayoutEffect(() => {
    document.title = `${screen.code} ${screen.name} — HeartCare AI`;
    window.scrollTo(0, 0);
    const clean = enhancePage(ref.current);
    const c2 = screen.code === 'SCR-01' ? initScr01() : null;
    return () => { clean(); c2 && c2(); };
  }, [screen]);

  const content = (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6, transition: { duration: 0.15 } }}
      transition={{ duration: 0.3, ease: [0.2, 0, 0, 1] }}
    >
      <Comp />
    </motion.div>
  );

  if (screen.roles) {
    return <ProtectedRoute allowedRoles={screen.roles}>{content}</ProtectedRoute>;
  }
  return content;
}

function Switcher() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const nav = useNavigate();
  const loc = useLocation();
  const { user } = useAuth();

  const permittedScreens = SCREENS.filter(
    (s) => !s.roles || (user && s.roles.includes(user.role))
  );
  const list = permittedScreens.filter((s) =>
    (s.code + ' ' + s.name + ' ' + s.group).toLowerCase().includes(q.toLowerCase())
  );

  useEffect(() => {
    const k = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
        setQ('');
        setSel(0);
      }
      if (e.key === 'Escape') setOpen(false);
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, []);

  const go = (s) => {
    setOpen(false);
    nav(s.path);
  };
  const cur = SCREENS.find((s) => s.path === loc.pathname);

  return (
    <>
      {!open && (
        <button className="hc-switch-btn" onClick={() => { setOpen(true); setQ(''); setSel(0); }}>
          <span className="material-symbols-outlined" style={{ fontSize: 18 }}>dashboard</span>
          {cur ? cur.code : 'Màn hình'} · {user ? user.role : 'Chưa đăng nhập'} <kbd>⌘K</kbd>
        </button>
      )}
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-[9995] flex items-start justify-center pt-[12vh] bg-slate-900/40 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}
          >
            <motion.div
              className="w-[min(560px,92vw)] rounded-xl bg-light-surface-card shadow-2xl border border-light-outline-variant overflow-hidden"
              initial={{ y: -14, scale: 0.97, opacity: 0 }}
              animate={{ y: 0, scale: 1, opacity: 1 }}
              exit={{ y: -8, scale: 0.98, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            >
              <div className="flex items-center gap-3 px-4 border-b border-light-outline-variant">
                <span className="material-symbols-outlined text-light-on-surface-variant">search</span>
                <input
                  autoFocus
                  value={q}
                  onChange={(e) => { setQ(e.target.value); setSel(0); }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, list.length - 1)); }
                    if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
                    if (e.key === 'Enter' && list[sel]) go(list[sel]);
                  }}
                  placeholder="Tìm màn hình theo quyền…"
                  className="flex-1 border-0 py-4 text-body-lg focus:ring-0 outline-none bg-transparent text-light-on-surface"
                  style={{ boxShadow: 'none' }}
                />
                <kbd className="font-mono text-mono-sm text-light-on-surface-variant">ESC</kbd>
              </div>
              <div className="max-h-[56vh] overflow-y-auto p-2">
                {['Bệnh nhân', 'Nhân viên', 'Quản trị'].map((g) => list.some((s) => s.group === g) && (
                  <div key={g}>
                    <div className="px-3 pt-3 pb-1 text-label-sm uppercase tracking-wider text-light-on-surface-variant">{g}</div>
                    {list.filter((s) => s.group === g).map((s) => {
                      const i = list.indexOf(s);
                      const active = i === sel;
                      return (
                        <button
                          key={s.path}
                          onMouseEnter={() => setSel(i)}
                          onClick={() => go(s)}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-left ${active ? 'bg-info-container text-on-info-container' : 'text-light-on-surface'}`}
                        >
                          <span className={`material-symbols-outlined ${active ? 'text-brand-blue' : 'text-light-on-surface-variant'}`}>{s.icon}</span>
                          <span className="font-mono text-mono-sm opacity-70 w-14">{s.code}</span>
                          <span className="flex-1 text-body-md font-medium">{s.name}</span>
                          {loc.pathname === s.path && <span className="text-label-sm text-clinical-teal">Đang xem</span>}
                        </button>
                      );
                    })}
                  </div>
                ))}
                {!list.length && <div className="p-6 text-center text-light-on-surface-variant text-body-md">Không có màn hình phù hợp với vai trò hiện tại</div>}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function Shell() {
  const loc = useLocation();
  useEffect(() => { progress(); }, [loc.pathname]);
  return (
    <>
      <AnimatePresence mode="wait">
        <Routes location={loc} key={loc.pathname}>
          {SCREENS.map((s) => <Route key={s.path} path={s.path} element={<Page screen={s} />} />)}
          <Route path="*" element={<Page screen={SCREENS[1]} />} />
        </Routes>
      </AnimatePresence>
      <Switcher />
    </>
  );
}

export default function App() {
  useEffect(() => { installRipple(); }, []);
  return (
    <AuthProvider>
      <HashRouter>
        <Shell />
      </HashRouter>
    </AuthProvider>
  );
}
