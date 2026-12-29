// Định dạng ngày giờ, nhãn trạng thái dùng chung.
export const TZ = 'Asia/Ho_Chi_Minh';

export const fmtTime = (iso) =>
  iso ? new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ }) : '';

export const fmtDate = (iso) =>
  iso ? new Date(iso.length === 10 ? iso + 'T00:00:00' : iso).toLocaleDateString('vi-VN', iso.length === 10 ? {} : { timeZone: TZ }) : '';

export const fmtDateTime = (iso) => (iso ? `${fmtTime(iso)} · ${fmtDate(iso)}` : '');

export const fmtWeekday = (iso) =>
  new Date(iso.length === 10 ? iso + 'T00:00:00' : iso).toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit' });

/** yyyy-MM-dd theo giờ Việt Nam */
export const todayISO = (offsetDays = 0) => {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.toLocaleDateString('en-CA', { timeZone: TZ });
};

export const timeAgo = (iso) => {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'vừa xong';
  if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
  if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`;
  return `${Math.floor(s / 86400)} ngày trước`;
};

export const remaining = (iso) => {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return null;
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return h > 0 ? `${h} giờ ${m} phút` : `${m} phút`;
};

export const STATUS = {
  BOOKED: { label: 'Đã đặt', cls: 'bg-info-container text-on-info-container', dot: 'bg-brand-blue' },
  CHECKED_IN: { label: 'Đã check-in', cls: 'bg-warning-container text-on-warning-container', dot: 'bg-warning' },
  IN_PROGRESS: { label: 'Đang khám', cls: 'bg-light-secondary-container text-light-on-secondary-container', dot: 'bg-clinical-teal' },
  COMPLETED: { label: 'Hoàn thành', cls: 'bg-success-container text-on-success-container', dot: 'bg-success' },
  CANCELLED: { label: 'Đã hủy', cls: 'bg-light-surface-muted text-light-on-surface-variant', dot: 'bg-light-outline' },
};

export const ROLE_LABEL = {
  PATIENT: 'Bệnh nhân',
  DOCTOR: 'Bác sĩ',
  RECEPTIONIST: 'Lễ tân',
  ADMIN: 'Quản trị viên',
};

export const DAY_LABEL = { 1: 'Thứ 2', 2: 'Thứ 3', 3: 'Thứ 4', 4: 'Thứ 5', 5: 'Thứ 6', 6: 'Thứ 7', 7: 'Chủ nhật' };

export const hhmm = (t) => (t ? String(t).slice(0, 5) : '');

export const SEVERITY = {
  HIGH: { label: 'Nguy cơ cao', cls: 'bg-rose-container text-on-rose-container border-rose-alert/40', icon: 'gpp_maybe' },
  MEDIUM: { label: 'Cần lưu ý', cls: 'bg-warning-container text-on-warning-container border-warning/40', icon: 'warning' },
  LOW: { label: 'Tham khảo', cls: 'bg-info-container text-on-info-container border-brand-blue/30', icon: 'info' },
};
