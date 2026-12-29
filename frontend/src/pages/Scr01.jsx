// SCR-01 Đăng nhập / Đăng ký — HeartCare AI — nối API Backend
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { SplashIntro } from '../components/FloatingCards';
import { ThemeToggle } from '../components/StaffSidebar';
import { getDefaultRouteForRole, useAuth } from '../context/AuthContext';

export default function Scr01() {
  const [tab, setTab] = useState('login');
  const [email, setEmail] = useState('patient.an@heartcare.vn');
  const [password, setPassword] = useState('Password@123');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const auth = await api.post('/auth/login', { email, password });
      login(auth);
      navigate(getDefaultRouteForRole(auth.role));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const auth = await api.post('/auth/register', { email, phone, fullName, password });
      login(auth);
      navigate(getDefaultRouteForRole(auth.role));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (demoEmail) => {
    setTab('login');
    window.hc?.switchAuthTab?.('login');
    setEmail(demoEmail);
    setPassword('Password@123');
    setError('');
  };

  return (
    <>
      <SplashIntro />
      <div className="min-h-[1024px] flex flex-col justify-between" data-stitch-vh="min-h-[1024px]===min-h-screen">
        {/* Top Emergency Notice */}
        <div className="bg-light-error-container border-b border-light-error px-6 py-2.5">
          <div className="max-w-5xl mx-auto flex items-center justify-center gap-2 text-light-on-error-container">
            <span className="material-symbols-outlined text-title-md text-light-error" aria-hidden="true">emergency</span>
            <p className="text-body-sm font-medium">
              <span className="font-semibold">Cảnh báo cấp cứu:</span> Nếu bạn đang đau ngực dữ dội, khó thở cấp hoặc ngất xỉu, vui lòng gọi ngay <span className="font-mono font-semibold tabular-nums">115</span> hoặc đến khoa Cấp cứu gần nhất.
            </p>
          </div>
        </div>
        {/* Split Auth & Slideshow Main */}
        <main className="flex-1 grid grid-cols-1 lg:grid-cols-12">
          {/* Left Column: Login / Register Form */}
          <section className="relative lg:col-span-5 flex items-center justify-center p-6 lg:p-10 bg-light-surface">
            <div className="absolute top-4 right-4"><ThemeToggle /></div>
            <div className="w-full max-w-md flex flex-col gap-6">
              {/* Brand Header */}
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shadow-sm shrink-0">
                  <span className="material-symbols-outlined text-headline-md" style={{ fontVariationSettings: '"FILL" 1' }} aria-hidden="true">favorite</span>
                </div>
                <div className="flex flex-col">
                  <h1 className="font-headline text-headline-md text-light-on-surface">HeartCare AI</h1>
                  <p className="text-body-sm text-light-on-surface-variant">Đặt lịch phòng khám &amp; hỗ trợ lâm sàng thông minh</p>
                </div>
              </div>
              {/* Auth Card */}
              <div className="bg-light-surface-card border border-light-outline-variant rounded-lg p-6 shadow-sm flex flex-col gap-5">
                {/* Tabs */}
                <div className="grid grid-cols-2 gap-1 p-1 bg-light-surface-muted rounded" role="tablist">
                  <button
                    id="tab-login"
                    type="button"
                    role="tab"
                    aria-selected={tab === 'login'}
                    onClick={() => { setTab('login'); setError(''); window.hc?.switchAuthTab?.('login'); }}
                    className="py-2 px-3 rounded-sm bg-light-surface-card text-light-on-surface font-label text-label-lg shadow-sm transition-colors duration-state-change"
                  >
                    Đăng nhập
                  </button>
                  <button
                    id="tab-register"
                    type="button"
                    role="tab"
                    aria-selected={tab === 'register'}
                    onClick={() => { setTab('register'); setError(''); window.hc?.switchAuthTab?.('register'); }}
                    className="py-2 px-3 rounded-sm text-light-on-surface-variant font-label text-label-lg hover:text-light-on-surface transition-colors duration-state-change"
                  >
                    Đăng ký bệnh nhân
                  </button>
                </div>

                {error && (
                  <div className="p-3 rounded bg-light-error-container border border-light-error/30 text-body-sm text-light-on-error-container">
                    {error}
                  </div>
                )}

                {/* Login Form */}
                <form id="panel-login" className="flex flex-col gap-4" onSubmit={handleLogin}>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-label-md text-light-on-surface">Email</span>
                    <div className="relative flex items-center">
                      <span className="material-symbols-outlined absolute left-3 text-light-on-surface-variant text-title-lg pointer-events-none" aria-hidden="true">person</span>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Nhập email đã đăng ký"
                        className="w-full pl-10 rounded border-light-outline-variant bg-light-surface-card text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-light-primary"
                      />
                    </div>
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-label-md text-light-on-surface">Mật khẩu</span>
                    </div>
                    <div className="relative flex items-center">
                      <span className="material-symbols-outlined absolute left-3 text-light-on-surface-variant text-title-lg pointer-events-none" aria-hidden="true">lock</span>
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Nhập mật khẩu"
                        className="w-full pl-10 rounded border-light-outline-variant bg-light-surface-card text-body-md text-light-on-surface focus:border-light-primary focus:ring-light-primary"
                      />
                    </div>
                  </label>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-brand-blue transition-colors duration-state-change flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">login</span>
                    <span>{loading ? 'Đang đăng nhập...' : 'Đăng nhập hệ thống'}</span>
                  </button>
                </form>

                {/* Register Form */}
                <form id="panel-register" className="hidden flex-col gap-4" onSubmit={handleRegister}>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-label-md text-light-on-surface">Họ và tên (theo CCCD)</span>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ví dụ: Trần Thị Lan Anh"
                      className="w-full rounded border-light-outline-variant bg-light-surface-card text-body-md text-light-on-surface focus:border-light-primary focus:ring-light-primary"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-label-md text-light-on-surface">Email</span>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="email@example.com"
                        className="w-full rounded border-light-outline-variant bg-light-surface-card text-body-md text-light-on-surface focus:border-light-primary focus:ring-light-primary"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-label-md text-light-on-surface">Số điện thoại</span>
                      <input
                        type="tel"
                        required
                        pattern="^0[0-9]{9}$"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="0912345678"
                        className="w-full rounded border-light-outline-variant bg-light-surface-card text-body-md text-light-on-surface focus:border-light-primary focus:ring-light-primary"
                      />
                    </label>
                  </div>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-label-md text-light-on-surface">Mật khẩu</span>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Tối thiểu 8 ký tự"
                      className="w-full rounded border-light-outline-variant bg-light-surface-card text-body-md text-light-on-surface focus:border-light-primary focus:ring-light-primary"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-5 rounded bg-light-secondary text-light-on-secondary font-label text-label-lg hover:bg-clinical-teal transition-colors duration-state-change disabled:opacity-60"
                  >
                    {loading ? 'Đang tạo...' : 'Tạo tài khoản Bệnh nhân'}
                  </button>
                </form>

                {/* Role Quick Access for Demo / Staff */}
                <div className="pt-4 border-t border-light-outline-variant flex flex-col gap-2.5">
                  <span className="text-label-md text-light-on-surface-variant">
                    Điền nhanh theo vai trò (Mật khẩu: <span className="font-mono">Password@123</span>):
                  </span>
                  <div className="grid grid-cols-4 gap-2">
                    <button type="button" onClick={() => fillDemo('patient.an@heartcare.vn')} className="py-2 px-2 rounded border border-light-outline-variant bg-light-surface text-center text-label-md text-light-on-surface hover:border-brand-blue transition-colors">Bệnh nhân</button>
                    <button type="button" onClick={() => fillDemo('receptionist@heartcare.vn')} className="py-2 px-2 rounded border border-light-outline-variant bg-light-surface text-center text-label-md text-light-on-surface hover:border-brand-blue transition-colors">Lễ tân</button>
                    <button type="button" onClick={() => fillDemo('doctor.quan@heartcare.vn')} className="py-2 px-2 rounded border border-light-outline-variant bg-light-surface text-center text-label-md text-light-on-surface hover:border-brand-blue transition-colors">Bác sĩ</button>
                    <button type="button" onClick={() => fillDemo('admin@heartcare.vn')} className="py-2 px-2 rounded border border-light-outline-variant bg-light-surface text-center text-label-md text-light-on-surface hover:border-brand-blue transition-colors">Quản trị</button>
                  </div>
                </div>
              </div>
              {/* Privacy Reminder */}
              <div className="flex items-center gap-2 text-body-sm text-light-on-surface-variant">
                <span className="material-symbols-outlined text-title-md text-clinical-teal shrink-0" aria-hidden="true">verified_user</span>
                <span>Dữ liệu y tế được mã hóa và bảo mật theo tiêu chuẩn phòng khám</span>
              </div>
            </div>
          </section>
          {/* Right Column: Auto-Sliding Medical Background Showcase */}
          <section className="lg:col-span-7 relative min-h-[480px] overflow-hidden bg-slate-900" aria-label="Hình ảnh phòng khám HeartCare AI">
            <div className="auth-slide absolute inset-0 transition-opacity duration-500 opacity-100" data-slide={0}>
              <img src="https://lh3.googleusercontent.com/aida/ALJJyrCvqJrieY1t5sJ73xPjdk5tmq4uPwUgYzNOJBhshjsNxD5hRxOmMzFyMONViRvmVWPQ59E7JJraSQpaySKy-iGTBzj24mVlPKJ0xSwn6ktotGl-HCBvZQirblD0mn1n81WnqLP_XMsOcZRMfQ0gRcqO1zXcjE96oFDTlF12mqqHVOKUo_RNgAal9QdgvIvnYDRUGRXrAjYLSMYLuL6LynzrdvDJUOnZOUHUGDTVi089tuZXa696QCsnSvav" alt="Không gian phòng khám hiện đại HeartCare AI" className="w-full h-full object-cover" />
            </div>
            <div className="auth-slide absolute inset-0 transition-opacity duration-500 opacity-0 pointer-events-none" data-slide={1}>
              <img src="https://lh3.googleusercontent.com/aida/ALJJyrAV3g1pph2Im3Z-ybpJs6CyRmaz7nJgqCOKKSz58-FpABpldn1lkI7vmEpQqslw2TLXbppNpXk2Y8Lj3-BRD7EKtHCn-9Y1s8mqUCBQD13KMx2zFpPqn-T8utx1TSdyd2go_6YhL5V1_Ixx6hZBGqYrcxiRsI_lBnX2Zl3hhGcuaGpO8pGeLoGO_z0twGoSEJC4toIzruz8Yqpm9LnW_hZtgrW7pb80NDOg7K8XNTDql3ScC0YMG8Jnllc" alt="Bác sĩ chuyên khoa Tim mạch tư vấn tận tâm cùng bệnh nhân" className="w-full h-full object-cover" />
            </div>
            <div className="auth-slide absolute inset-0 transition-opacity duration-500 opacity-0 pointer-events-none" data-slide={2}>
              <img src="https://lh3.googleusercontent.com/aida/ALJJyrDihjNpj2KWycU1iuDNZ9qqLLGggUaWTbJOc1E2HlRsMWpVZI7zoOTv7uVjzVV81uvIhs9K8HIHstoSxy2UYMTDVqDpl3k0u2fHTB6uV_RMMDj6KEB0J1q15fqLdEr1KWnLLj2z6S6BTwaioNytVb-1kx4AE3kBRG6aZiUMAWxlSvj1dtlh4P2-nJI03Oa94lNvnX0ZGhaThvq9g545kr42yYHHLa4axdsDL6easaM3tHb9j8zgziRyop4KTg" alt="Công nghệ AI hỗ trợ phân luồng và theo dõi sức khỏe tim mạch" className="w-full h-full object-cover" />
            </div>
            <div className="absolute inset-x-0 bottom-0 px-8 pb-8 pt-24 bg-gradient-to-t from-slate-950/95 via-slate-950/80 to-transparent flex flex-col gap-4">
              <div className="max-w-lg flex flex-col gap-1.5">
                <span className="px-3 py-1 rounded-full bg-light-secondary text-light-on-secondary text-label-md w-fit">Chăm sóc Tim mạch &amp; Đa khoa</span>
                <h2 id="slide-title" className="font-headline text-headline-md text-white">Không gian khám chữa bệnh chuẩn mực, không chờ đợi</h2>
                <p id="slide-desc" className="text-body-md text-slate-200">Đặt lịch trực tuyến theo khung giờ thực tế, phân luồng AI thông minh và theo dõi hồ sơ sức khỏe xuyên suốt.</p>
              </div>
              <div className="flex items-center justify-between gap-4 pt-2">
                <div className="flex items-center gap-2" role="tablist" aria-label="Chọn ảnh nền">
                  <button type="button" onClick={() => window.hc && window.hc.goToSlide(0)} aria-label="Ảnh 1" className="slide-dot w-8 h-2 rounded-full bg-white transition-colors" />
                  <button type="button" onClick={() => window.hc && window.hc.goToSlide(1)} aria-label="Ảnh 2" className="slide-dot w-2.5 h-2 rounded-full bg-white/40 hover:bg-white transition-colors" />
                  <button type="button" onClick={() => window.hc && window.hc.goToSlide(2)} aria-label="Ảnh 3" className="slide-dot w-2.5 h-2 rounded-full bg-white/40 hover:bg-white transition-colors" />
                </div>
                <span id="slide-counter" className="font-mono text-mono-sm text-white tabular-nums">01 / 03</span>
              </div>
            </div>
          </section>
        </main>
        <footer className="py-4 px-6 text-center text-body-sm text-light-on-surface-variant border-t border-light-outline-variant bg-light-surface-card">
          © 2026 HeartCare AI Clinic • Hỗ trợ đặt lịch: <span className="font-mono tabular-nums font-medium">1900 6868</span>
        </footer>
      </div>
    </>
  );
}
