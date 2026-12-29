// Header dùng chung cho cổng Bệnh nhân (SCR-02..05) — có điều hướng desktop + thanh tab mobile (< md).
import { useLocation, useNavigate } from 'react-router-dom';
import { ThemeToggle } from './StaffSidebar';
import { getDefaultRouteForRole, useAuth } from '../context/AuthContext';

const LINKS = [
  { path: '/', label: 'Trang chủ & AI Triage', short: 'Trang chủ', icon: 'home' },
  { path: '/dat-lich', label: 'Đặt lịch khám', short: 'Đặt lịch', icon: 'calendar_add_on' },
  { path: '/lich-hen', label: 'Lịch hẹn của tôi', short: 'Lịch hẹn', icon: 'event_note' },
  { path: '/ho-so', label: 'Hồ sơ sức khỏe', short: 'Hồ sơ', icon: 'folder_shared' },
];

export function PatientHeader() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  return (
    <header className="sticky top-0 z-30 bg-light-surface-card border-b border-light-outline-variant">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <a href="#/" className="flex items-center gap-2.5 shrink-0">
          <div className="w-9 h-9 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center">
            <span className="material-symbols-outlined text-title-lg" style={{ fontVariationSettings: '"FILL" 1' }} aria-hidden="true">favorite</span>
          </div>
          <span className="font-headline text-title-lg text-light-on-surface">HeartCare AI</span>
        </a>

        <nav className="hidden md:flex items-center gap-1" aria-label="Điều hướng bệnh nhân">
          {LINKS.map((l) => {
            const active = pathname === l.path;
            return (
              <a
                key={l.path}
                href={`#${l.path}`}
                className={
                  active
                    ? 'px-3.5 py-2 rounded bg-light-primary-container text-light-on-primary-container font-label text-label-lg'
                    : 'px-3.5 py-2 rounded text-light-on-surface-variant hover:bg-light-surface-muted hover:text-light-on-surface font-label text-label-lg transition-colors'
                }
              >
                {l.label}
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <ThemeToggle />
          {user ? (
            <>
              {user.role !== 'PATIENT' && (
                <button
                  type="button"
                  onClick={() => navigate(getDefaultRouteForRole(user.role))}
                  className="px-3 py-1.5 rounded bg-light-secondary-container text-light-on-secondary-container text-label-md"
                >
                  Trang {user.role}
                </button>
              )}
              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-light-surface-muted border border-light-outline-variant">
                <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">account_circle</span>
                <span className="text-label-md text-light-on-surface">{user.fullName}</span>
              </div>
              <button
                type="button"
                onClick={() => { logout(); navigate('/dang-nhap'); }}
                className="px-3 py-1.5 rounded border border-light-outline-variant text-label-md text-light-on-surface-variant hover:bg-light-surface-muted transition-colors"
              >
                Đăng xuất
              </button>
            </>
          ) : (
            <a href="#/dang-nhap" className="px-4 py-1.5 rounded bg-light-primary text-light-on-primary text-label-md hover:bg-brand-blue transition-colors">
              Đăng nhập
            </a>
          )}
        </div>
      </div>

      {/* Thanh điều hướng cho mobile (< md) */}
      <nav className="md:hidden grid grid-cols-4 border-t border-light-outline-variant bg-light-surface-card" aria-label="Điều hướng di động">
        {LINKS.map((l) => {
          const active = pathname === l.path;
          return (
            <a
              key={l.path}
              href={`#${l.path}`}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-label ${
                active ? 'text-light-primary font-semibold bg-light-primary-container/40' : 'text-light-on-surface-variant'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">{l.icon}</span>
              <span>{l.short}</span>
            </a>
          );
        })}
      </nav>
    </header>
  );
}
