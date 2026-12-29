// Chế độ Sáng / Tối — lưu vào localStorage, chuyển mượt bằng View Transitions API (vòng tròn lan từ nút bấm).
import { useEffect, useState } from 'react';

const KEY = 'heartcare_theme';

export function getTheme() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch { /* ignore */ }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

export function initTheme() {
  applyTheme(getTheme());
}

export function setTheme(theme, origin) {
  try { localStorage.setItem(KEY, theme); } catch { /* ignore */ }
  const root = document.documentElement;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || reduce) {
    root.classList.add('hc-theme-fade');
    applyTheme(theme);
    setTimeout(() => root.classList.remove('hc-theme-fade'), 400);
    window.dispatchEvent(new CustomEvent('hc-theme', { detail: theme }));
    return;
  }
  const x = origin?.x ?? window.innerWidth - 40;
  const y = origin?.y ?? 40;
  const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const t = document.startViewTransition(() => {
    applyTheme(theme);
    window.dispatchEvent(new CustomEvent('hc-theme', { detail: theme }));
  });
  t.ready.then(() => {
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 550, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' },
    );
  }).catch(() => {});
}

export function useTheme() {
  const [theme, set] = useState(getTheme);
  useEffect(() => {
    const h = (e) => set(e.detail);
    window.addEventListener('hc-theme', h);
    return () => window.removeEventListener('hc-theme', h);
  }, []);
  const toggle = (e) => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next, e ? { x: e.clientX, y: e.clientY } : undefined);
  };
  return { theme, toggle };
}
