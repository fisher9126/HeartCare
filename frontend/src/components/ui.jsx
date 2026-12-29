// Bộ component giao diện dùng chung — phong cách & chuyển động theo video tham khảo (Mento dashboard).
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { STATUS } from '../lib/format';

export const inputCls =
  'w-full rounded border-light-outline-variant bg-light-surface-card text-body-md text-light-on-surface focus:border-brand-blue focus:ring-0';

export function Icon({ name, className = '', fill = false, style }) {
  return (
    <span
      className={`material-symbols-outlined ${className}`}
      style={{ ...(fill ? { fontVariationSettings: '"FILL" 1' } : {}), ...style }}
      aria-hidden="true"
    >
      {name}
    </span>
  );
}

const BTN = {
  primary: 'bg-light-primary text-light-on-primary hover:brightness-110',
  secondary: 'bg-light-secondary text-light-on-secondary hover:bg-clinical-teal',
  outline: 'border border-light-outline-variant bg-light-surface-card text-light-on-surface hover:bg-light-surface-muted',
  ghost: 'text-light-on-surface-variant hover:bg-light-surface-muted hover:text-light-on-surface',
  danger: 'bg-light-error-container text-light-on-error-container hover:bg-rose-container',
  success: 'bg-success text-white hover:brightness-110',
};

export function Button({ variant = 'primary', size = 'md', icon, loading, children, className = '', ...rest }) {
  const sz = size === 'sm' ? 'px-3 py-1.5 text-label-md gap-1.5' : size === 'lg' ? 'px-5 py-3 text-label-lg gap-2' : 'px-4 py-2 text-label-lg gap-2';
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || loading}
      className={`inline-flex items-center justify-center rounded font-label whitespace-nowrap disabled:opacity-55 disabled:cursor-not-allowed ${BTN[variant]} ${sz} ${className}`}
    >
      {loading ? <Icon name="progress_activity" className="animate-spin text-[18px]" /> : icon && <Icon name={icon} className="text-[18px]" />}
      {children}
    </button>
  );
}

export function Field({ label, hint, error, children, className = '' }) {
  return (
    <label className={`flex flex-col gap-1 ${className}`}>
      {label && <span className="text-label-md text-light-on-surface">{label}</span>}
      {children}
      {error ? (
        <span className="text-body-sm text-light-error">{error}</span>
      ) : (
        hint && <span className="text-body-sm text-light-on-surface-variant">{hint}</span>
      )}
    </label>
  );
}

export function Alert({ kind = 'error', children, onClose }) {
  if (!children) return null;
  const cls = {
    error: 'bg-light-error-container text-light-on-error-container border-light-error/30',
    success: 'bg-success-container text-on-success-container border-success/30',
    info: 'bg-info-container text-on-info-container border-brand-blue/30',
    warning: 'bg-warning-container text-on-warning-container border-warning/30',
  }[kind];
  const icon = { error: 'error', success: 'check_circle', info: 'info', warning: 'warning' }[kind];
  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      className={`flex items-start gap-2 p-3 rounded border text-body-sm ${cls}`}
      role={kind === 'error' ? 'alert' : 'status'}
    >
      <Icon name={icon} className="text-[18px] mt-px" />
      <div className="flex-1">{children}</div>
      {onClose && (
        <button type="button" onClick={onClose} className="opacity-70 hover:opacity-100" aria-label="Đóng">
          <Icon name="close" className="text-[18px]" />
        </button>
      )}
    </motion.div>
  );
}

export function StatusBadge({ status }) {
  const s = STATUS[status] || { label: status, cls: 'bg-light-surface-muted text-light-on-surface-variant', dot: 'bg-light-outline' };
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-label-md whitespace-nowrap ${s.cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot} ${status === 'IN_PROGRESS' || status === 'CHECKED_IN' ? 'animate-pulse' : ''}`} />
      {s.label}
    </span>
  );
}

export function Pill({ children, className = 'bg-light-surface-muted text-light-on-surface-variant' }) {
  return <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-label-sm whitespace-nowrap ${className}`}>{children}</span>;
}

/** Đếm số chạy lên (KPI) */
export function CountUp({ value, decimals = 0, suffix = '', duration = 900 }) {
  const [v, setV] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    const b = Number(value) || 0;
    let raf;
    const step = (now) => {
      const k = Math.min(1, (now - start) / duration);
      const e = 1 - Math.pow(1 - k, 3);
      setV(a + (b - a) * e);
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = b;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return (
    <span className="tabular-nums">
      {v.toLocaleString('vi-VN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
      {suffix}
    </span>
  );
}

/** Tabs có thanh gạch chân trượt theo tab đang chọn */
export function Tabs({ tabs, value, onChange, className = '' }) {
  const id = useId();
  return (
    <div className={`flex items-center gap-1 border-b border-light-outline-variant overflow-x-auto ${className}`} role="tablist">
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={`relative px-3.5 py-2.5 text-label-lg flex items-center gap-1.5 whitespace-nowrap ${active ? 'text-light-on-surface' : 'text-light-on-surface-variant hover:text-light-on-surface'}`}
          >
            {t.icon && <Icon name={t.icon} className="text-[18px]" />}
            {t.label}
            {t.count !== undefined && (
              <span className={`px-1.5 rounded-full text-label-sm ${active ? 'bg-light-primary text-light-on-primary' : 'bg-light-surface-muted'}`}>{t.count}</span>
            )}
            {active && (
              <motion.span
                layoutId={`tab-${id}`}
                className="absolute left-2 right-2 -bottom-px h-[2.5px] rounded-full bg-light-primary"
                transition={{ type: 'spring', stiffness: 500, damping: 38 }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Segmented control (chọn 7/14/30 ngày...) */
export function Segmented({ options, value, onChange }) {
  const id = useId();
  return (
    <div className="inline-flex p-1 rounded-md bg-light-surface-muted border border-light-outline-variant">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`relative px-3 py-1 text-label-md rounded ${value === o.value ? 'text-light-on-surface' : 'text-light-on-surface-variant'}`}
        >
          {value === o.value && (
            <motion.span layoutId={`seg-${id}`} className="absolute inset-0 rounded bg-light-surface-card shadow-sm" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />
          )}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Hộp thoại: nền mờ, hộp phóng to dần (như hộp "Insert image" trong video) */
export function Modal({ open, onClose, title, subtitle, icon, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return;
    const k = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', k);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  const w = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }[size];
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[9993] flex items-start sm:items-center justify-center p-4 overflow-y-auto"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-[6px]"
            onMouseDown={onClose}
            initial={{ backdropFilter: 'blur(0px)' }}
            animate={{ backdropFilter: 'blur(6px)' }}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            className={`relative w-full ${w} my-8 rounded-lg bg-light-surface-card border border-light-outline-variant shadow-2xl flex flex-col max-h-[calc(100vh-4rem)]`}
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8, transition: { duration: 0.15 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          >
            <div className="flex items-start gap-3 px-5 pt-5 pb-3">
              {icon && (
                <div className="w-9 h-9 rounded-md bg-light-primary-container text-light-on-primary-container flex items-center justify-center shrink-0">
                  <Icon name={icon} className="text-[20px]" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <h2 className="font-headline text-title-lg text-light-on-surface">{title}</h2>
                {subtitle && <p className="text-body-sm text-light-on-surface-variant mt-0.5">{subtitle}</p>}
              </div>
              <button type="button" onClick={onClose} className="p-1 rounded text-light-on-surface-variant hover:bg-light-surface-muted" aria-label="Đóng">
                <Icon name="close" className="text-[20px]" />
              </button>
            </div>
            <div className="px-5 pb-5 overflow-y-auto flex-1">{children}</div>
            {footer && <div className="px-5 py-3.5 border-t border-light-outline-variant flex items-center justify-end gap-2 bg-light-surface/60 rounded-b-lg">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Hộp xác nhận / nhập lý do — thay cho window.confirm / window.prompt */
export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = 'Xác nhận', danger, reason, reasonLabel = 'Lý do', reasonMin = 3, icon }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (open) { setText(''); setErr(''); setBusy(false); }
  }, [open]);
  const submit = async () => {
    if (reason && text.trim().length < reasonMin) { setErr(`Vui lòng nhập ${reasonLabel.toLowerCase()} (tối thiểu ${reasonMin} ký tự).`); return; }
    setBusy(true); setErr('');
    try {
      await onConfirm(reason ? text.trim() : undefined);
      onClose();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={title}
      icon={icon || (danger ? 'warning' : 'help')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Hủy bỏ</Button>
          <Button variant={danger ? 'danger' : 'primary'} loading={busy} onClick={submit}>{confirmLabel}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {message && <div className="text-body-md text-light-on-surface-variant">{message}</div>}
        {reason && (
          <Field label={reasonLabel}>
            <textarea rows={3} autoFocus value={text} onChange={(e) => setText(e.target.value)} className={inputCls} />
          </Field>
        )}
        <Alert>{err}</Alert>
      </div>
    </Modal>
  );
}

/** Menu "⋯" thả xuống, bật lên kiểu pop (như menu card khóa học trong video) */
export function Menu({ items, label = 'Tùy chọn', icon = 'more_horiz', align = 'right' }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const btn = useRef(null);
  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    setPos(align === 'right' ? { top: r.bottom + 6, right: window.innerWidth - r.right } : { top: r.bottom + 6, left: r.left });
  }, [open, align]);
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
  }, [open]);
  const visible = items.filter(Boolean);
  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}
        className={`p-1.5 rounded text-light-on-surface-variant hover:bg-light-surface-muted hover:text-light-on-surface ${open ? 'bg-light-surface-muted' : ''}`}
      >
        <Icon name={icon} className="text-[20px]" />
      </button>
      {createPortal(
        <AnimatePresence>
          {open && pos && (
            <>
              <div className="fixed inset-0 z-[9994]" onMouseDown={() => setOpen(false)} />
              <motion.div
                role="menu"
                className="fixed z-[9995] min-w-[190px] py-1.5 rounded-md bg-light-surface-card border border-light-outline-variant shadow-xl"
                style={{ ...pos, transformOrigin: align === 'right' ? 'top right' : 'top left' }}
                initial={{ opacity: 0, scale: 0.9, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.1 } }}
                transition={{ type: 'spring', stiffness: 600, damping: 32 }}
              >
                {visible.map((it, i) =>
                  it.divider ? (
                    <div key={i} className="my-1 border-t border-light-outline-variant" />
                  ) : (
                    <motion.button
                      key={i}
                      type="button"
                      role="menuitem"
                      disabled={it.disabled}
                      initial={{ opacity: 0, x: -4 }}
                      animate={{ opacity: 1, x: 0, transition: { delay: i * 0.025 } }}
                      onClick={() => { setOpen(false); it.onClick?.(); }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-body-md text-left disabled:opacity-40 ${it.danger ? 'text-light-error hover:bg-light-error-container' : 'text-light-on-surface hover:bg-light-surface-muted'}`}
                    >
                      {it.icon && <Icon name={it.icon} className="text-[18px] opacity-80" />}
                      {it.label}
                    </motion.button>
                  ),
                )}
              </motion.div>
            </>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

/** Nhãn "Thay đổi chưa lưu" cạnh nút Lưu */
export function UnsavedBadge({ show, text = 'Thay đổi chưa lưu' }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.span
          initial={{ opacity: 0, x: 8 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 8 }}
          className="inline-flex items-center gap-1.5 text-label-md text-warning"
        >
          <span className="w-2 h-2 rounded-full bg-warning hc-unsaved-dot" />
          {text}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

export function EmptyState({ icon = 'inbox', title, children }) {
  return (
    <div className="flex flex-col items-center justify-center text-center gap-2 py-12 px-6 text-light-on-surface-variant">
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="w-14 h-14 rounded-full bg-light-surface-muted flex items-center justify-center mb-1"
      >
        <Icon name={icon} className="text-[28px]" />
      </motion.div>
      <p className="text-title-md text-light-on-surface">{title}</p>
      {children && <div className="text-body-sm max-w-md">{children}</div>}
    </div>
  );
}

export function Skeleton({ className = 'h-5 w-full' }) {
  return <div className={`hc-skeleton ${className}`} />;
}

export function Card({ children, className = '', ...rest }) {
  return (
    <div {...rest} className={`bg-light-surface-card border border-light-outline-variant rounded-lg shadow-sm ${className}`}>
      {children}
    </div>
  );
}

/** Tiêu đề trang + breadcrumb "Workspace › ..." */
export function PageHeader({ title, description, crumbs = [], actions }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {crumbs.length > 0 && (
          <nav className="flex items-center gap-1 text-body-sm text-light-on-surface-variant mb-1" aria-label="Breadcrumb">
            {crumbs.map((c, i) => (
              <span key={i} className="flex items-center gap-1">
                {i > 0 && <Icon name="chevron_right" className="text-[16px] opacity-60" />}
                <span className={i === crumbs.length - 1 ? 'text-light-on-surface font-medium' : ''}>{c}</span>
              </span>
            ))}
          </nav>
        )}
        <h1 className="font-headline text-headline-lg text-light-on-surface">{title}</h1>
        {description && <p className="text-body-md text-light-on-surface-variant mt-0.5">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Ô tìm kiếm có icon */
export function SearchInput({ value, onChange, placeholder = 'Tìm kiếm…', className = '' }) {
  return (
    <div className={`relative ${className}`}>
      <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-light-on-surface-variant" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${inputCls} pl-9`}
      />
    </div>
  );
}

/** Theo dõi form có thay đổi chưa lưu */
export function useDirty(value, deps = []) {
  const base = useRef(JSON.stringify(value));
  const reset = (v = value) => { base.current = JSON.stringify(v); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { base.current = JSON.stringify(value); }, deps);
  return { dirty: JSON.stringify(value) !== base.current, reset };
}
