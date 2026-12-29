// Các tấm card nghiêng trôi lơ lửng quanh logo — tái hiện màn mở đầu của video tham khảo.
// Thay ảnh chụp bằng các "ảnh" vẽ bằng CSS/SVG theo chủ đề y tế để không phụ thuộc tài nguyên ngoài.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from 'framer-motion';

function Ecg() {
  return (
    <div className="w-full h-full relative" style={{ background: 'linear-gradient(135deg,#031b2e,#063a5c 55%,#0b5a7c)' }}>
      <svg viewBox="0 0 200 100" className="absolute inset-0 w-full h-full" preserveAspectRatio="none">
        {[0, 1, 2].map((k) => (
          <path
            key={k}
            d="M0 55 L40 55 L50 55 L58 30 L66 78 L74 18 L82 60 L92 55 L130 55 L138 45 L146 62 L154 55 L200 55"
            fill="none"
            stroke={['#38bdf8', '#22d3ee', '#a5f3fc'][k]}
            strokeWidth={k === 0 ? 2.4 : 1.2}
            opacity={k === 0 ? 1 : 0.45}
            transform={`translate(0 ${k * 7 - 7})`}
            className="hc-draw"
            style={{ '--len': 420, animationDuration: '2.4s', animationIterationCount: 'infinite', animationDelay: `${k * 0.3}s` }}
          />
        ))}
      </svg>
    </div>
  );
}

function Heart() {
  return (
    <div className="w-full h-full flex items-center justify-center" style={{ background: 'linear-gradient(140deg,#fecdd3,#fb7185 60%,#e11d48)' }}>
      <motion.span
        className="material-symbols-outlined text-white drop-shadow-lg"
        style={{ fontSize: 64, fontVariationSettings: '"FILL" 1' }}
        animate={{ scale: [1, 1.14, 1, 1.08, 1] }}
        transition={{ duration: 1.3, repeat: Infinity, ease: 'easeInOut' }}
      >
        favorite
      </motion.span>
    </div>
  );
}

function Pills() {
  return (
    <div className="w-full h-full relative" style={{ background: 'linear-gradient(135deg,#fef3c7,#fde68a)' }}>
      {[[18, 30, -25, '#0ea5e9'], [55, 22, 20, '#14b8a6'], [35, 62, 60, '#f43f5e'], [70, 60, -10, '#6366f1']].map(([l, t, r, c], i) => (
        <span
          key={i}
          className="absolute h-4 w-10 rounded-full shadow-md"
          style={{ left: `${l}%`, top: `${t}%`, transform: `rotate(${r}deg)`, background: `linear-gradient(90deg, ${c} 50%, #fff 50%)` }}
        />
      ))}
    </div>
  );
}

function Stetho() {
  return (
    <div className="w-full h-full flex items-center justify-center" style={{ background: 'linear-gradient(150deg,#ccfbf1,#5eead4 55%,#0d9488)' }}>
      <span className="material-symbols-outlined text-white/95 drop-shadow" style={{ fontSize: 60 }}>stethoscope</span>
    </div>
  );
}

function Calendar() {
  return (
    <div className="w-full h-full p-3" style={{ background: 'linear-gradient(160deg,#ffffff,#e0f2fe)' }}>
      <div className="grid grid-cols-7 gap-1 h-full">
        {Array.from({ length: 28 }).map((_, i) => (
          <span key={i} className={`rounded-sm ${[3, 9, 10, 16, 22].includes(i) ? 'bg-sky-500' : i === 12 ? 'bg-teal-500' : 'bg-sky-100'}`} />
        ))}
      </div>
    </div>
  );
}

function Dna() {
  return (
    <div className="w-full h-full relative overflow-hidden" style={{ background: 'linear-gradient(135deg,#1e1b4b,#4338ca)' }}>
      <svg viewBox="0 0 200 100" className="absolute inset-0 w-full h-full">
        {Array.from({ length: 14 }).map((_, i) => {
          const x = 10 + i * 13.5;
          const y1 = 50 + Math.sin(i * 0.7) * 30;
          const y2 = 50 - Math.sin(i * 0.7) * 30;
          return (
            <g key={i}>
              <line x1={x} x2={x} y1={y1} y2={y2} stroke="#a5b4fc" strokeWidth="1.5" opacity=".6" />
              <circle cx={x} cy={y1} r="3.4" fill="#f0abfc" />
              <circle cx={x} cy={y2} r="3.4" fill="#67e8f9" />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

const DEFAULT_CARDS = [
  { C: Pills, x: '4%', y: '6%', w: 190, h: 120, r: -14, depth: 26, d: 0 },
  { C: Heart, x: '74%', y: '3%', w: 170, h: 120, r: 12, depth: 34, d: 0.6 },
  { C: Ecg, x: '-2%', y: '66%', w: 200, h: 115, r: -18, depth: 40, d: 1.1 },
  { C: Stetho, x: '80%', y: '62%', w: 175, h: 125, r: -10, depth: 30, d: 0.3 },
  { C: Calendar, x: '30%', y: '82%', w: 150, h: 100, r: 9, depth: 18, d: 0.9 },
  { C: Dna, x: '56%', y: '-6%', w: 160, h: 100, r: -8, depth: 22, d: 1.4 },
];

function FloatCard({ card, mx, my, index, scale }) {
  const tx = useTransform(mx, (v) => v * card.depth);
  const ty = useTransform(my, (v) => v * card.depth);
  const { C } = card;
  return (
    <motion.div
      className="hc-float-card"
      style={{ left: card.x, top: card.y, width: card.w * scale, height: card.h * scale, x: tx, y: ty, rotate: card.r, animation: `hc-bob ${5 + (index % 3)}s ease-in-out ${card.d}s infinite` }}
      initial={{ opacity: 0, scale: 0.6, rotate: card.r * 2, filter: 'blur(8px)' }}
      animate={{ opacity: 1, scale: 1, rotate: card.r, filter: 'blur(0px)' }}
      transition={{ type: 'spring', stiffness: 90, damping: 16, delay: 0.15 + index * 0.09 }}
    >
      <div>
        <C />
      </div>
    </motion.div>
  );
}

/** Nền card trôi nổi lệch theo chuột (parallax). Đặt trong phần tử `relative`. */
export function FloatingCards({ cards = DEFAULT_CARDS, scale = 1, className = '' }) {
  const ref = useRef(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const mx = useSpring(rawX, { stiffness: 60, damping: 18 });
  const my = useSpring(rawY, { stiffness: 60, damping: 18 });
  useEffect(() => {
    const host = ref.current?.parentElement;
    if (!host) return;
    const move = (e) => {
      const r = host.getBoundingClientRect();
      rawX.set(((e.clientX - r.left) / r.width - 0.5) * -1);
      rawY.set(((e.clientY - r.top) / r.height - 0.5) * -1);
    };
    const leave = () => { rawX.set(0); rawY.set(0); };
    host.addEventListener('pointermove', move);
    host.addEventListener('pointerleave', leave);
    return () => { host.removeEventListener('pointermove', move); host.removeEventListener('pointerleave', leave); };
  }, [rawX, rawY]);
  return (
    <div ref={ref} className={`hc-float-stage ${className}`} aria-hidden="true">
      {cards.map((c, i) => (
        <FloatCard key={i} card={c} mx={mx} my={my} index={i} scale={scale} />
      ))}
    </div>
  );
}

/** Logo HeartCare dạng lớn cho màn mở đầu */
export function HeroLogo({ subtitle = 'Clinic Booking & AI Studio' }) {
  return (
    <motion.div
      className="relative z-10 flex flex-col items-center gap-2 text-center"
      initial={{ opacity: 0, y: 20, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 120, damping: 16, delay: 0.1 }}
    >
      <div className="flex items-center gap-3">
        <motion.div
          className="w-14 h-14 rounded-xl bg-light-primary text-light-on-primary flex items-center justify-center shadow-lg"
          initial={{ rotate: -20, scale: 0.4 }}
          animate={{ rotate: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 200, damping: 12, delay: 0.2 }}
        >
          <span className="material-symbols-outlined" style={{ fontSize: 32, fontVariationSettings: '"FILL" 1' }}>favorite</span>
        </motion.div>
        <span className="font-display text-[44px] leading-none font-bold tracking-tight text-light-on-surface">HeartCare</span>
      </div>
      <motion.span
        className="text-body-lg text-light-on-surface-variant"
        initial={{ opacity: 0, letterSpacing: '0.3em' }}
        animate={{ opacity: 1, letterSpacing: '0.02em' }}
        transition={{ duration: 0.8, delay: 0.45 }}
      >
        {subtitle}
      </motion.span>
    </motion.div>
  );
}

/** Màn mở đầu (splash) như đầu video: logo + card trôi nổi, tự mờ dần. Mỗi phiên chỉ hiện 1 lần. */
export function SplashIntro({ duration = 2200 }) {
  const [show, setShow] = useState(() => {
    try { return !sessionStorage.getItem('hc_splash_seen'); } catch { return false; }
  });
  useEffect(() => {
    if (!show) return;
    try { sessionStorage.setItem('hc_splash_seen', '1'); } catch { /* ignore */ }
    const t = setTimeout(() => setShow(false), duration);
    return () => clearTimeout(t);
  }, [show, duration]);
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="fixed inset-0 z-[9999] flex items-center justify-center cursor-pointer"
          style={{ background: 'radial-gradient(900px 500px at 50% 45%, rgb(var(--hc-light-primary-container)), rgb(var(--hc-light-surface)))' }}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.04, filter: 'blur(6px)', transition: { duration: 0.6, ease: [0.4, 0, 0.2, 1] } }}
          onClick={() => setShow(false)}
        >
          <FloatingCards />
          <HeroLogo />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
