// Biểu đồ SVG nhẹ, không phụ thuộc thư viện — hiệu ứng vẽ dần + tooltip khi rê chuột (theo video Mento).
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CountUp } from './ui';

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** Đường cong mượt (Catmull-Rom → Bezier) */
function smoothPath(pts) {
  if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const t = 0.18;
    const c1 = [p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t];
    const c2 = [p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  return d;
}

const niceMax = (v) => {
  if (v <= 4) return 4;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
};

/** Sparkline nhỏ trong thẻ KPI */
export function Sparkline({ data = [], color = 'rgb(var(--hc-light-secondary))', width = 90, height = 32 }) {
  const id = useId().replace(/:/g, '');
  if (data.length < 2) return <svg width={width} height={height} />;
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const pts = data.map((v, i) => [(i / (data.length - 1)) * width, height - 3 - ((v - min) / (max - min || 1)) * (height - 6)]);
  const line = smoothPath(pts);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible">
      <defs>
        <linearGradient id={`sp${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path className="hc-area" d={`${line} L${width},${height} L0,${height} Z`} fill={`url(#sp${id})`} />
      <path className="hc-draw" style={{ '--len': 400 }} d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Thẻ KPI: số đếm chạy + sparkline + badge % thay đổi */
export function KpiCard({ label, value, suffix = '', decimals = 0, delta, deltaInverse, spark, icon, hint, color }) {
  const up = delta > 0;
  const good = deltaInverse ? !up : up;
  return (
    <motion.div
      whileHover={{ y: -3 }}
      transition={{ type: 'spring', stiffness: 400, damping: 28 }}
      className="bg-light-surface-card border border-light-outline-variant rounded-lg p-4 shadow-sm flex flex-col gap-2"
    >
      <div className="flex items-center justify-between text-body-sm text-light-on-surface-variant">
        <span className="flex items-center gap-1.5">
          {icon && <span className="material-symbols-outlined text-[18px]">{icon}</span>}
          {label}
        </span>
        {hint && <span className="material-symbols-outlined text-[16px] opacity-60" title={hint}>info</span>}
      </div>
      <div className="flex items-end justify-between gap-3">
        <span className="font-headline text-headline-lg text-light-on-surface leading-none">
          <CountUp value={value} decimals={decimals} suffix={suffix} />
        </span>
        {spark && <Sparkline data={spark} color={color} />}
      </div>
      {delta !== undefined && delta !== null && Number.isFinite(delta) && (
        <span
          className={`self-start inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-label-sm ${
            delta === 0 ? 'bg-light-surface-muted text-light-on-surface-variant' : good ? 'bg-success-container text-on-success-container' : 'bg-rose-container text-on-rose-container'
          }`}
        >
          <span className="material-symbols-outlined text-[14px]">{delta === 0 ? 'trending_flat' : up ? 'north_east' : 'south_east'}</span>
          {delta > 0 ? '+' : ''}
          {delta.toFixed(1)}% <span className="opacity-70 ml-0.5">so với kỳ trước</span>
        </span>
      )}
    </motion.div>
  );
}

/**
 * Biểu đồ vùng: series = [{ name, color, values, dashed }], labels = nhãn trục X.
 * Rê chuột hiện đường dóng + tooltip (giống "Revenue overview" trong video).
 */
export function AreaChart({ labels, series, height = 240, formatLabel = (l) => l }) {
  const [ref, w] = useWidth();
  const [hover, setHover] = useState(null);
  const gid = useId().replace(/:/g, '');
  const pad = { l: 34, r: 12, t: 12, b: 26 };
  const iw = w - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const n = labels.length;
  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.values)));
  const x = (i) => pad.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v) => pad.t + ih - (v / max) * ih;
  const paths = series.map((s) => {
    const pts = s.values.map((v, i) => [x(i), y(v)]);
    return { ...s, line: smoothPath(pts), pts };
  });
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((k) => Math.round(max * k));
  const step = Math.max(1, Math.ceil(n / 7));

  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    const i = Math.round(((px - pad.l) / iw) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };

  return (
    <div ref={ref} className="relative w-full select-none">
      <svg width={w} height={height} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <defs>
          {paths.map((p, i) => (
            <linearGradient key={i} id={`ag${gid}${i}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={p.color} stopOpacity={p.dashed ? 0 : 0.3} />
              <stop offset="100%" stopColor={p.color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke="rgb(var(--hc-light-outline-variant))" strokeDasharray={t === 0 ? '' : '3 4'} />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="fill-light-on-surface-variant" fontSize="11">{t}</text>
          </g>
        ))}
        {labels.map((l, i) =>
          i % step === 0 || i === n - 1 ? (
            <text key={i} x={x(i)} y={height - 6} textAnchor="middle" className="fill-light-on-surface-variant" fontSize="11">{formatLabel(l)}</text>
          ) : null,
        )}
        {paths.map((p, i) => (
          <g key={p.name + w}>
            {!p.dashed && <path className="hc-area" d={`${p.line} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#ag${gid}${i})`} />}
            <path
              className={p.dashed ? 'hc-area' : 'hc-draw'}
              style={{ '--len': 3000 }}
              d={p.line}
              fill="none"
              stroke={p.color}
              strokeWidth={p.dashed ? 1.6 : 2.4}
              strokeDasharray={p.dashed ? '5 5' : undefined}
              strokeLinecap="round"
              opacity={p.dashed ? 0.7 : 1}
            />
          </g>
        ))}
        {hover !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="rgb(var(--hc-light-outline))" strokeDasharray="3 3" />
            {paths.map((p) => (
              <circle key={p.name} cx={x(hover)} cy={y(p.values[hover] ?? 0)} r={4.5} fill="rgb(var(--hc-light-surface-card))" stroke={p.color} strokeWidth="2.5" />
            ))}
          </g>
        )}
      </svg>
      <AnimatePresence>
        {hover !== null && (
          <motion.div
            key="tip"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0, left: Math.min(Math.max(x(hover) - 80, 0), w - 170) }}
            exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 500, damping: 40 }}
            className="absolute top-1 w-[170px] pointer-events-none rounded-md bg-light-surface-card border border-light-outline-variant shadow-lg p-2.5 text-body-sm"
          >
            <p className="font-semibold text-light-on-surface mb-1">{formatLabel(labels[hover], true)}</p>
            {paths.map((p) => (
              <p key={p.name} className="flex items-center justify-between gap-2 text-light-on-surface-variant">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />
                  {p.name}
                </span>
                <span className="font-mono text-light-on-surface">{p.values[hover] ?? 0}</span>
              </p>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Biểu đồ cột nhóm: series = [{ name, color, values }] */
export function BarChart({ labels, series, height = 200, formatLabel = (l) => l }) {
  const [ref, w] = useWidth();
  const [hover, setHover] = useState(null);
  const pad = { l: 30, r: 8, t: 10, b: 24 };
  const iw = w - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const n = Math.max(1, labels.length);
  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.values)));
  const groupW = iw / n;
  const barW = Math.max(3, Math.min(16, (groupW * 0.7) / series.length));
  const step = Math.max(1, Math.ceil(n / 8));
  return (
    <div ref={ref} className="relative w-full select-none">
      <svg width={w} height={height}>
        {[0, 0.5, 1].map((k) => (
          <g key={k}>
            <line x1={pad.l} x2={w - pad.r} y1={pad.t + ih - ih * k} y2={pad.t + ih - ih * k} stroke="rgb(var(--hc-light-outline-variant))" strokeDasharray={k ? '3 4' : ''} />
            <text x={pad.l - 6} y={pad.t + ih - ih * k + 4} textAnchor="end" fontSize="11" className="fill-light-on-surface-variant">{Math.round(max * k)}</text>
          </g>
        ))}
        {labels.map((l, i) => {
          const gx = pad.l + groupW * i + (groupW - barW * series.length - 2 * (series.length - 1)) / 2;
          return (
            <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={pad.l + groupW * i} y={pad.t} width={groupW} height={ih} fill={hover === i ? 'rgb(var(--hc-light-surface-muted))' : 'transparent'} rx="4" />
              {series.map((s, j) => {
                const h = ((s.values[i] || 0) / max) * ih;
                return (
                  <rect
                    key={s.name}
                    className="hc-bar"
                    style={{ animationDelay: `${i * 25}ms` }}
                    x={gx + j * (barW + 2)}
                    y={pad.t + ih - h}
                    width={barW}
                    height={Math.max(h, 0)}
                    rx={Math.min(3, barW / 2)}
                    fill={s.color}
                  />
                );
              })}
              {(i % step === 0 || i === n - 1) && (
                <text x={pad.l + groupW * i + groupW / 2} y={height - 6} textAnchor="middle" fontSize="11" className="fill-light-on-surface-variant">{formatLabel(l)}</text>
              )}
            </g>
          );
        })}
      </svg>
      <AnimatePresence>
        {hover !== null && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="absolute top-0 pointer-events-none rounded-md bg-light-surface-card border border-light-outline-variant shadow-lg p-2 text-body-sm"
            style={{ left: Math.min(Math.max(pad.l + groupW * hover + groupW / 2 - 70, 0), w - 150), width: 150 }}
          >
            <p className="font-semibold text-light-on-surface mb-0.5">{formatLabel(labels[hover], true)}</p>
            {series.map((s) => (
              <p key={s.name} className="flex justify-between text-light-on-surface-variant">
                <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-sm" style={{ background: s.color }} />{s.name}</span>
                <span className="font-mono text-light-on-surface">{s.values[hover] || 0}</span>
              </p>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Biểu đồ tròn rỗng có tổng ở giữa (như "Traffic sources" trong video) */
export function Donut({ data, size = 170, thickness = 20, centerLabel = 'Tổng', stack = false }) {
  const [active, setActive] = useState(null);
  const total = data.reduce((a, d) => a + d.value, 0);
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const segs = useMemo(() => {
    let acc = 0;
    return data.map((d) => {
      const len = total ? (d.value / total) * c : 0;
      const seg = { ...d, len, offset: acc };
      acc += len;
      return seg;
    });
  }, [data, total, c]);
  const shown = active !== null ? segs[active] : null;
  return (
    <div className={`flex flex-col items-center gap-5 ${stack ? '' : 'sm:flex-row'}`}>
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--hc-light-surface-muted))" strokeWidth={thickness} />
          {segs.map((s, i) =>
            s.len > 0 ? (
              <motion.circle
                key={s.name}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={active === i ? thickness + 6 : thickness}
                strokeDashoffset={-s.offset}
                initial={{ strokeDasharray: `0 ${c}` }}
                animate={{ strokeDasharray: `${Math.max(s.len - 2, 0)} ${c}` }}
                transition={{ duration: 0.9, delay: 0.1 + i * 0.12, ease: [0.3, 0.7, 0.2, 1] }}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
                style={{ cursor: 'pointer', transition: 'stroke-width .2s' }}
              />
            ) : null,
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="font-headline text-headline-md text-light-on-surface">
            {shown ? shown.value : <CountUp value={total} />}
          </span>
          <span className="text-label-sm text-light-on-surface-variant">{shown ? shown.name : centerLabel}</span>
        </div>
      </div>
      <ul className={`flex flex-col gap-1.5 min-w-[150px] ${stack ? 'w-full' : 'flex-1'}`}>
        {segs.map((s, i) => (
          <li
            key={s.name}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
            className={`flex items-center justify-between gap-3 text-body-sm px-2 py-1 rounded ${active === i ? 'bg-light-surface-muted' : ''}`}
          >
            <span className="flex items-center gap-2 text-light-on-surface-variant whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: s.color }} />
              {s.name}
            </span>
            <span className="font-mono text-light-on-surface tabular-nums whitespace-nowrap">
              {s.value} <span className="text-light-on-surface-variant">({total ? Math.round((s.value / total) * 100) : 0}%)</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Thanh ngang xếp hạng (chuyên khoa, bác sĩ...) */
export function HBarList({ items, color = 'rgb(var(--hc-brand-blue))', format = (v) => v }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((it, i) => (
        <li key={it.name} className="flex flex-col gap-1">
          <div className="flex justify-between text-body-sm">
            <span className="text-light-on-surface truncate">{it.name}</span>
            <span className="font-mono text-light-on-surface-variant tabular-nums">{format(it.value)}</span>
          </div>
          <div className="h-2 rounded-full bg-light-surface-muted overflow-hidden">
            <motion.div
              className="h-full rounded-full"
              style={{ background: it.color || color }}
              initial={{ width: 0 }}
              animate={{ width: `${(it.value / max) * 100}%` }}
              transition={{ duration: 0.8, delay: i * 0.08, ease: [0.2, 0.8, 0.2, 1] }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
