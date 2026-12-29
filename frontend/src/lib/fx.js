// Hiệu ứng dùng chung: xuất hiện dần, thẻ nổi, gợn sóng khi bấm, đếm số, toast, thanh tiến trình.

const MAX_REVEAL = 48;

export function toast(msg, icon = 'check_circle') {
  let box = document.getElementById('hc-toasts');
  if (!box) { box = document.createElement('div'); box.id = 'hc-toasts'; document.body.appendChild(box); }
  const el = document.createElement('div');
  el.className = 'hc-toast';
  el.innerHTML = `<span class="material-symbols-outlined" style="color:#34d399;font-size:20px">${icon}</span><span></span>`;
  el.lastChild.textContent = msg;
  box.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, 2600);
}

// Các form trong bản thiết kế chỉ là demo: chặn gửi và báo toast
export function hcSubmit(e) {
  e.preventDefault();
  const btn = e.currentTarget.querySelector('button[type="submit"], button:not([type])');
  const label = btn ? btn.textContent.replace(/\s+/g, ' ').trim() : '';
  toast(label ? `${label.replace(/^[a-z_]+\s/, '')} — thành công (demo)` : 'Đã gửi (demo)');
}

/** Chạy sau khi một trang vừa hiển thị. Trả về hàm dọn dẹp. */
export function enhancePage(root) {
  if (!root) return () => {};
  const timers = [];

  // 1) Xuất hiện dần theo thứ tự
  const cands = root.querySelectorAll('header, aside, main > *, main section, main article, section, [class*="rounded"][class*="border"], [class*="rounded"][class*="shadow"]');
  const picked = [];
  for (const el of cands) {
    if (picked.length >= MAX_REVEAL) break;
    if (el.closest('.fixed')) continue;
    // bỏ phần tử nằm sâu trong phần tử đã chọn quá 1 cấp để tránh nhấp nháy
    const parentPicked = picked.find(p => p !== el && p.contains(el));
    if (parentPicked && parentPicked.querySelectorAll('.hc-reveal').length > 10) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 40 || r.height < 24) continue;
    picked.push(el);
  }
  picked.forEach((el, i) => {
    el.classList.add('hc-reveal');
    el.style.animationDelay = `${Math.min(i * 35, 700)}ms`;
  });

  // hàng bảng / danh sách trượt vào
  root.querySelectorAll('tbody tr, ul > li').forEach((el, i) => {
    if (i > 40) return;
    el.classList.add('hc-row');
    el.style.animationDelay = `${180 + Math.min(i * 28, 600)}ms`;
  });

  // 2) Thẻ nổi khi rê chuột (thẻ trắng có viền, không phải khung lớn)
  root.querySelectorAll('[class*="bg-light-surface-card"][class*="border"], [class*="bg-white"][class*="border"]').forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.height > 0 && r.height < 520 && r.width < 900 && !el.closest('header') && el.tagName !== 'INPUT') el.classList.add('hc-card');
  });

  // 3) Đếm số cho các con số lớn
  root.querySelectorAll('[class*="text-display"], [class*="text-headline"], [class*="text-title-lg"], [class*="font-mono"]').forEach(el => {
    if (el.children.length) return;
    const t = el.textContent.trim();
    const m = t.match(/^(\d{1,3}(?:[.,]\d{3})*|\d{1,5})(%?)$/);
    if (!m) return;
    const target = parseInt(m[1].replace(/[.,]/g, ''), 10);
    if (!target || target < 3) return;
    const sep = m[1].includes('.') ? '.' : m[1].includes(',') ? ',' : '';
    const fmt = n => (sep ? n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, sep) : String(n)) + m[2];
    const pad = m[1].length;
    const start = performance.now(), dur = 900;
    const step = now => {
      const k = Math.min(1, (now - start) / dur), v = Math.round(target * (1 - Math.pow(1 - k, 3)));
      let s = fmt(v); if (!sep && t.startsWith('0')) s = s.padStart(pad, '0');
      el.textContent = s;
      if (k < 1) timers.push(requestAnimationFrame(step));
    };
    timers.push(requestAnimationFrame(step));
  });

  return () => timers.forEach(cancelAnimationFrame);
}

// 4) Gợn sóng khi bấm (gắn 1 lần cho toàn trang)
export function installRipple() {
  if (window.__hcRipple) return; window.__hcRipple = true;
  document.addEventListener('pointerdown', e => {
    const host = e.target.closest('button, a[class*="bg-"], a[class*="rounded"]');
    if (!host || host.disabled) return;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    const r = host.getBoundingClientRect();
    const size = Math.max(r.width, r.height);
    const wrap = document.createElement('span'); wrap.className = 'hc-ripple-wrap';
    const dot = document.createElement('span'); dot.className = 'hc-ripple';
    dot.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
    wrap.appendChild(dot); host.appendChild(wrap);
    setTimeout(() => wrap.remove(), 650);
  }, { passive: true });
}

// 5) Thanh tiến trình khi chuyển trang
export function progress() {
  let bar = document.getElementById('hc-progress');
  if (!bar) { bar = document.createElement('div'); bar.id = 'hc-progress'; document.body.appendChild(bar); }
  bar.style.transition = 'none'; bar.style.opacity = '1'; bar.style.width = '0%';
  requestAnimationFrame(() => {
    bar.style.transition = 'width .35s ease, opacity .4s ease .3s';
    bar.style.width = '70%';
    setTimeout(() => { bar.style.width = '100%'; bar.style.opacity = '0'; }, 260);
  });
}
