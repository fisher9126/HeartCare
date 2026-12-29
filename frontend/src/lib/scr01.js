// Port nguyên logic JS của SCR-01 (tab Đăng nhập/Đăng ký + slide tự chạy)
const slideContent = [
  { title: 'Không gian khám chữa bệnh chuẩn mực, không chờ đợi', desc: 'Đặt lịch trực tuyến theo khung giờ thực tế, phân luồng AI thông minh và theo dõi hồ sơ sức khỏe xuyên suốt.' },
  { title: 'Đội ngũ bác sĩ chuyên khoa Tim mạch giàu kinh nghiệm', desc: 'Tư vấn tận tâm, đồng bộ tiền sử dị ứng và bệnh lý nền giúp mỗi buổi khám chính xác và an toàn hơn.' },
  { title: 'Hỗ trợ AI Triage & Tóm tắt hồ sơ lâm sàng an toàn', desc: 'Gợi ý chuyên khoa phù hợp ngay từ đầu, tích hợp cảnh báo cấp cứu 115 và bảo mật thông tin cá nhân.' },
];

export function initScr01() {
  let currentSlide = 0;
  const $ = id => document.getElementById(id);

  function switchAuthTab(tab) {
    const isLogin = tab === 'login';
    const pl = $('panel-login'), pr = $('panel-register'), lb = $('tab-login'), rb = $('tab-register');
    if (!pl || !pr || !lb || !rb) return;
    pl.classList.toggle('hidden', !isLogin); pl.classList.toggle('flex', isLogin);
    pr.classList.toggle('hidden', isLogin); pr.classList.toggle('flex', !isLogin);
    const shown = isLogin ? pl : pr;
    shown.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,.7,.1,1)' });
    lb.setAttribute('aria-selected', String(isLogin)); rb.setAttribute('aria-selected', String(!isLogin));
    const on = 'py-2 px-3 rounded-sm bg-light-surface-card text-light-on-surface font-label text-label-lg shadow-sm transition-colors duration-state-change';
    const off = 'py-2 px-3 rounded-sm text-light-on-surface-variant font-label text-label-lg hover:text-light-on-surface transition-colors duration-state-change';
    lb.className = isLogin ? on : off; rb.className = isLogin ? off : on;
  }

  function goToSlide(index) {
    currentSlide = index;
    document.querySelectorAll('.auth-slide').forEach((el, idx) => {
      const active = idx === index;
      el.classList.toggle('opacity-100', active); el.classList.toggle('opacity-0', !active); el.classList.toggle('pointer-events-none', !active);
    });
    document.querySelectorAll('.slide-dot').forEach((dot, idx) => {
      dot.className = idx === index ? 'slide-dot w-8 h-2 rounded-full bg-white transition-colors' : 'slide-dot w-2.5 h-2 rounded-full bg-white/40 hover:bg-white transition-colors';
    });
    const t = $('slide-title'), d = $('slide-desc'), c = $('slide-counter');
    if (t) { t.textContent = slideContent[index].title; t.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 500, easing: 'ease-out' }); }
    if (d) { d.textContent = slideContent[index].desc; d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: 80, fill: 'backwards' }); }
    if (c) c.textContent = '0' + (index + 1) + ' / 03';
  }

  window.hc = { switchAuthTab, goToSlide };
  const timer = setInterval(() => goToSlide((currentSlide + 1) % slideContent.length), 4000);
  return () => { clearInterval(timer); delete window.hc; };
}
