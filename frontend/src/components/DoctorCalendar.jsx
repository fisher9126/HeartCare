// Lịch làm việc dạng iPhone Calendar (lưới tuần theo giờ) & Apple Reminders (danh sách nhắc việc theo ngày).
import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { DAY_LABEL, TZ, fmtDate, hhmm, todayISO } from '../lib/format';
import { Card, Icon, Pill, Segmented, Skeleton } from './ui';

const START_HOUR = 7;
const END_HOUR = 21;
const HOUR_PX = 48;
const HOURS = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => START_HOUR + i);
const SHORT_DAY = { 1: 'T2', 2: 'T3', 3: 'T4', 4: 'T5', 5: 'T6', 6: 'T7', 7: 'CN' };

const toMinutes = (t) => {
  const [h, m] = hhmm(t).split(':').map(Number);
  return h * 60 + (m || 0);
};

const shiftMeta = (startTime) => {
  const h = Number(hhmm(startTime).split(':')[0]);
  if (h < 12) return { label: 'Ca sáng', bar: 'border-l-clinical-teal bg-light-secondary-container/75 text-light-on-secondary-container', dot: 'bg-clinical-teal' };
  if (h < 17) return { label: 'Ca chiều', bar: 'border-l-brand-blue bg-info-container/80 text-on-info-container', dot: 'bg-brand-blue' };
  return { label: 'Ca tối', bar: 'border-l-indigo-500 bg-indigo-500/15 text-light-on-surface', dot: 'bg-indigo-500' };
};

const mondayOf = (isoDate) => {
  const d = new Date(isoDate + 'T00:00:00');
  const dow = d.getDay() || 7;
  d.setDate(d.getDate() - (dow - 1));
  return d.toLocaleDateString('en-CA');
};

const addDays = (isoDate, n) => {
  const d = new Date(isoDate + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString('en-CA');
};

export function DoctorCalendar({
  schedules,
  absences = [],
  editable = false,
  onAdd,
  onEdit,
  onDelete,
}) {
  const [view, setView] = useState('week'); // 'week' (iPhone Calendar) | 'reminders' (Lời nhắc)
  const [weekStart, setWeekStart] = useState(() => mondayOf(todayISO()));
  const todayStr = todayISO();

  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => {
      const date = addDays(weekStart, i);
      return { dayOfWeek: i + 1, date, dayNum: Number(date.slice(8, 10)), isToday: date === todayStr };
    }),
    [weekStart, todayStr]
  );

  const monthTitle = useMemo(() => {
    const d = new Date(weekStart + 'T00:00:00');
    return d.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' });
  }, [weekStart]);

  const nowMinutes = useMemo(() => {
    const parts = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ }).split(':');
    return Number(parts[0]) * 60 + Number(parts[1]);
  }, []);
  const nowTop = ((nowMinutes - START_HOUR * 60) / 60) * HOUR_PX;
  const showNowLine = nowMinutes >= START_HOUR * 60 && nowMinutes <= END_HOUR * 60;

  const upcomingAbsences = useMemo(
    () => (absences || []).filter((a) => a.absenceDate >= todayStr).sort((a, b) => a.absenceDate.localeCompare(b.absenceDate)),
    [absences, todayStr]
  );

  const totalHours = (schedules || []).reduce((acc, s) => acc + (toMinutes(s.endTime) - toMinutes(s.startTime)) / 60, 0);

  return (
    <div className="flex flex-col gap-4">
      {/* Thanh điều khiển kiểu iOS Calendar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setWeekStart((w) => addDays(w, -7))}
            className="w-8 h-8 rounded-full border border-light-outline-variant bg-light-surface-card hover:bg-light-surface-muted flex items-center justify-center text-light-on-surface"
            aria-label="Tuần trước"
          >
            <Icon name="chevron_left" className="text-[20px]" />
          </button>
          <button
            type="button"
            onClick={() => setWeekStart(mondayOf(todayStr))}
            className="px-3 py-1.5 rounded-full border border-light-outline-variant bg-light-surface-card hover:bg-light-surface-muted text-label-md text-light-on-surface"
          >
            Hôm nay
          </button>
          <button
            type="button"
            onClick={() => setWeekStart((w) => addDays(w, 7))}
            className="w-8 h-8 rounded-full border border-light-outline-variant bg-light-surface-card hover:bg-light-surface-muted flex items-center justify-center text-light-on-surface"
            aria-label="Tuần sau"
          >
            <Icon name="chevron_right" className="text-[20px]" />
          </button>
          <span className="ml-2 font-headline text-title-md text-light-on-surface capitalize">{monthTitle}</span>
          <Pill className="hidden sm:inline-flex font-mono">{totalHours.toFixed(1)}h/tuần</Pill>
        </div>

        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'week', label: 'Lịch tuần', icon: 'calendar_view_week' },
            { value: 'reminders', label: 'Lời nhắc', icon: 'checklist' },
          ]}
        />
      </div>

      {schedules === null ? (
        <Skeleton className="h-[460px] rounded-xl" />
      ) : view === 'week' ? (
        /* ====== IPHONE CALENDAR WEEKLY TIME-GRID ====== */
        <Card className="overflow-hidden rounded-xl border border-light-outline-variant">
          <div className="overflow-x-auto">
            <div className="min-w-[740px]">
              {/* Header các ngày trong tuần */}
              <div className="grid grid-cols-[60px_repeat(7,minmax(0,1fr))] border-b border-light-outline-variant bg-light-surface-muted/60">
                <div className="p-2 text-[11px] font-mono text-light-on-surface-variant flex items-end justify-center">GMT+7</div>
                {weekDays.map((wd) => {
                  const dayAbsences = (absences || []).filter((a) => a.absenceDate === wd.date);
                  return (
                    <div
                      key={wd.date}
                      className={`px-2 py-2.5 border-l border-light-outline-variant flex flex-col items-center gap-1 ${
                        wd.isToday ? 'bg-light-primary/5' : ''
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className={`text-label-sm uppercase ${wd.dayOfWeek === 7 ? 'text-rose-alert' : 'text-light-on-surface-variant'}`}>
                          {SHORT_DAY[wd.dayOfWeek]}
                        </span>
                        {editable && (
                          <button
                            type="button"
                            onClick={() => onAdd?.(wd.dayOfWeek)}
                            className="w-5 h-5 rounded-full hover:bg-light-surface-muted text-light-on-surface-variant flex items-center justify-center"
                            title={`Thêm ca ${DAY_LABEL[wd.dayOfWeek]}`}
                            aria-label={`Thêm ca ${DAY_LABEL[wd.dayOfWeek]}`}
                          >
                            <Icon name="add" className="text-[15px]" />
                          </button>
                        )}
                      </div>
                      <span
                        className={`w-8 h-8 rounded-full flex items-center justify-center font-mono text-title-sm tabular-nums ${
                          wd.isToday
                            ? 'bg-rose-alert text-white font-bold shadow-sm'
                            : 'text-light-on-surface'
                        }`}
                      >
                        {wd.dayNum}
                      </span>
                      {dayAbsences.some((a) => a.fullDay) && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-container text-on-rose-container text-[10px] font-semibold truncate max-w-full">
                          Nghỉ cả ngày
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Lưới giờ dọc 07:00 → 21:00 */}
              <div className="relative grid grid-cols-[60px_repeat(7,minmax(0,1fr))]" style={{ height: (END_HOUR - START_HOUR) * HOUR_PX }}>
                {/* Cột giờ bên trái */}
                <div className="relative bg-light-surface-card">
                  {HOURS.slice(0, -1).map((h, idx) => (
                    <div
                      key={h}
                      className="absolute right-2 -translate-y-2 font-mono text-[11px] text-light-on-surface-variant tabular-nums"
                      style={{ top: idx * HOUR_PX + (idx === 0 ? 8 : 0) }}
                    >
                      {String(h).padStart(2, '0')}:00
                    </div>
                  ))}
                </div>

                {/* 7 cột ngày */}
                {weekDays.map((wd) => {
                  const items = (schedules || []).filter((s) => s.dayOfWeek === wd.dayOfWeek);
                  const dayAbsences = (absences || []).filter((a) => a.absenceDate === wd.date);
                  const fullDayOff = dayAbsences.find((a) => a.fullDay);

                  return (
                    <div
                      key={wd.date}
                      className={`relative border-l border-light-outline-variant ${
                        wd.isToday ? 'bg-light-primary/[0.03]' : ''
                      }`}
                    >
                      {/* Đường kẻ ngang từng giờ */}
                      {HOURS.slice(0, -1).map((h, idx) => (
                        <div
                          key={h}
                          className="absolute inset-x-0 border-t border-light-outline-variant/50 pointer-events-none"
                          style={{ top: idx * HOUR_PX }}
                        />
                      ))}

                      {/* Đường kẻ giờ hiện tại (iOS red line) */}
                      {wd.isToday && showNowLine && (
                        <div className="absolute inset-x-0 z-20 pointer-events-none flex items-center" style={{ top: nowTop }}>
                          <span className="-ml-1.5 w-2.5 h-2.5 rounded-full bg-rose-alert shrink-0" />
                          <span className="flex-1 h-[2px] bg-rose-alert" />
                        </div>
                      )}

                      {/* Lớp phủ nghỉ cả ngày */}
                      {fullDayOff && (
                        <div
                          className="absolute inset-1 z-10 rounded-lg border border-dashed border-rose-alert/60 bg-rose-container/50 p-2 flex flex-col justify-center items-center text-center pointer-events-none"
                          title={fullDayOff.reason}
                        >
                          <Icon name="event_busy" className="text-rose-alert text-[20px]" />
                          <span className="text-label-sm font-semibold text-on-rose-container mt-1">Nghỉ phép</span>
                          <span className="text-[11px] text-on-rose-container/80 line-clamp-2">{fullDayOff.reason}</span>
                        </div>
                      )}

                      {/* Các khối ca làm việc */}
                      {items.map((s) => {
                        const startM = Math.max(START_HOUR * 60, toMinutes(s.startTime));
                        const endM = Math.min(END_HOUR * 60, toMinutes(s.endTime));
                        const top = ((startM - START_HOUR * 60) / 60) * HOUR_PX + 2;
                        const height = Math.max(30, ((endM - startM) / 60) * HOUR_PX - 4);
                        const meta = shiftMeta(s.startTime);

                        return (
                          <motion.div
                            key={s.id}
                            initial={{ opacity: 0, scale: 0.96 }}
                            animate={{ opacity: 1, scale: 1 }}
                            style={{ top, height }}
                            className={`group absolute inset-x-1 z-10 rounded-lg border-l-4 px-2 py-1.5 shadow-sm overflow-hidden flex flex-col justify-between ${meta.bar} ${fullDayOff ? 'opacity-35' : ''}`}
                          >
                            <div className="flex items-start justify-between gap-1">
                              <div className="min-w-0">
                                <p className="text-label-sm font-semibold truncate">{meta.label}</p>
                                <p className="font-mono text-[11px] tabular-nums opacity-90">{hhmm(s.startTime)}–{hhmm(s.endTime)}</p>
                              </div>
                              {editable && (
                                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => onEdit?.(s)}
                                    className="p-0.5 rounded hover:bg-black/10"
                                    aria-label="Sửa ca"
                                  >
                                    <Icon name="edit" className="text-[14px]" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDelete?.(s)}
                                    className="p-0.5 rounded hover:bg-black/10"
                                    aria-label="Xóa ca"
                                  >
                                    <Icon name="delete" className="text-[14px]" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </motion.div>
                        );
                      })}

                      {/* Khối nghỉ theo khung giờ (partial absence) */}
                      {dayAbsences.filter((a) => !a.fullDay && a.startTime && a.endTime).map((a) => {
                        const startM = Math.max(START_HOUR * 60, toMinutes(a.startTime));
                        const endM = Math.min(END_HOUR * 60, toMinutes(a.endTime));
                        const top = ((startM - START_HOUR * 60) / 60) * HOUR_PX + 2;
                        const height = Math.max(26, ((endM - startM) / 60) * HOUR_PX - 4);
                        return (
                          <div
                            key={a.id}
                            style={{ top, height }}
                            className="absolute inset-x-1 z-20 rounded-lg border border-rose-alert/60 bg-rose-container/90 text-on-rose-container px-2 py-1 shadow-sm overflow-hidden"
                          >
                            <p className="text-[11px] font-semibold truncate">Nghỉ: {a.reason}</p>
                            <p className="font-mono text-[10px] tabular-nums">{hhmm(a.startTime)}–{hhmm(a.endTime)}</p>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Card>
      ) : (
        /* ====== APPLE REMINDERS STYLE LIST VIEW ====== */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Card className="lg:col-span-8 p-5 flex flex-col gap-3 rounded-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-title-md text-light-on-surface flex items-center gap-2">
                <Icon name="notifications_active" className="text-brand-blue" />
                Lịch trực theo thứ trong tuần
              </h3>
              <span className="text-body-sm text-light-on-surface-variant">{schedules.length} ca cố định</span>
            </div>
            <div className="divide-y divide-light-outline-variant">
              {weekDays.map((wd) => {
                const items = (schedules || []).filter((s) => s.dayOfWeek === wd.dayOfWeek);
                const dayAbs = (absences || []).filter((a) => a.absenceDate === wd.date);
                return (
                  <div key={wd.date} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-[160px]">
                      <span className={`w-3 h-3 rounded-full shrink-0 ${dayAbs.some((a) => a.fullDay) ? 'bg-rose-alert' : items.length ? 'bg-clinical-teal' : 'bg-light-outline-variant'}`} />
                      <div>
                        <p className={`text-body-md font-semibold ${wd.isToday ? 'text-light-primary' : 'text-light-on-surface'}`}>
                          {DAY_LABEL[wd.dayOfWeek]} {wd.isToday && <span className="ml-1 text-label-sm text-rose-alert">• Hôm nay</span>}
                        </p>
                        <p className="text-label-sm text-light-on-surface-variant font-mono">{fmtDate(wd.date)}</p>
                      </div>
                    </div>
                    <div className="flex-1 flex flex-wrap items-center gap-2">
                      {items.length === 0 ? (
                        <span className="text-body-sm italic text-light-on-surface-variant">Không có ca trực</span>
                      ) : (
                        items.map((s) => {
                          const meta = shiftMeta(s.startTime);
                          return (
                            <span key={s.id} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-light-surface-muted border border-light-outline-variant text-body-sm">
                              <span className={`w-2 h-2 rounded-full ${meta.dot}`} />
                              <span className="font-medium text-light-on-surface">{meta.label}</span>
                              <span className="font-mono text-mono-sm text-light-on-surface-variant">{hhmm(s.startTime)}–{hhmm(s.endTime)}</span>
                              {editable && (
                                <span className="flex items-center gap-1 ml-1">
                                  <button type="button" onClick={() => onEdit?.(s)} aria-label="Sửa ca" className="text-light-on-surface-variant hover:text-light-primary"><Icon name="edit" className="text-[14px]" /></button>
                                  <button type="button" onClick={() => onDelete?.(s)} aria-label="Xóa ca" className="text-light-on-surface-variant hover:text-rose-alert"><Icon name="delete" className="text-[14px]" /></button>
                                </span>
                              )}
                            </span>
                          );
                        })
                      )}
                      {dayAbs.map((a) => (
                        <Pill key={a.id} className="bg-rose-container text-on-rose-container">
                          Nghỉ {a.fullDay ? 'cả ngày' : `${hhmm(a.startTime)}–${hhmm(a.endTime)}`} ({a.reason})
                        </Pill>
                      ))}
                    </div>
                    {editable && (
                      <button
                        type="button"
                        onClick={() => onAdd?.(wd.dayOfWeek)}
                        className="self-start sm:self-center px-2.5 py-1 rounded-full border border-light-outline-variant text-label-sm hover:bg-light-surface-muted flex items-center gap-1"
                      >
                        <Icon name="add" className="text-[14px]" />Thêm ca
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="lg:col-span-4 p-5 flex flex-col gap-3 rounded-xl">
            <h3 className="font-headline text-title-md text-light-on-surface flex items-center gap-2">
              <Icon name="event_busy" className="text-rose-alert" />
              Nhắc nhở ngày nghỉ sắp tới
            </h3>
            {upcomingAbsences.length === 0 ? (
              <p className="text-body-sm text-light-on-surface-variant">Chưa có ngày nghỉ đột xuất nào sắp tới.</p>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {upcomingAbsences.map((a) => (
                  <li key={a.id} className="p-3 rounded-lg bg-rose-container/50 border border-rose-alert/30 flex items-start gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-alert mt-1.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-body-sm font-semibold text-on-rose-container">{fmtDate(a.absenceDate)} · {a.fullDay ? 'Cả ngày' : `${hhmm(a.startTime)}–${hhmm(a.endTime)}`}</p>
                      <p className="text-body-sm text-on-rose-container/85">{a.reason}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
