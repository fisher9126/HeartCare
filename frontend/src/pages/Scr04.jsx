// SCR-04 Lịch hẹn của tôi — HeartCare AI — nối API Backend
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { toast } from '../lib/fx';
import { PatientHeader } from '../components/PatientHeader';
import { ConfirmDialog } from '../components/ui';

export default function Scr04() {
  const [appointments, setAppointments] = useState([]);
  const [filter, setFilter] = useState('UPCOMING');
  const [error, setError] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [newDate, setNewDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [slots, setSlots] = useState([]);
  const [newSlot, setNewSlot] = useState('');

  const load = () => {
    api.get('/appointments/my')
      .then(setAppointments)
      .catch((err) => setError(err.message));
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!rescheduleTarget || !newDate) return;
    api.get(`/doctors/${rescheduleTarget.doctorId}/available-slots?date=${newDate}`)
      .then((list) => {
        setSlots(list.filter((s) => s.available));
        setNewSlot('');
      })
      .catch(() => setSlots([]));
  }, [rescheduleTarget, newDate]);

  const handleCancel = async (reason) => {
    if (!cancelTarget) return;
    setError('');
    await api.patch(`/appointments/${cancelTarget.id}/cancel`, { reason });
    toast('Đã hủy lịch hẹn', 'event_busy');
    load();
  };

  const handleReschedule = async () => {
    if (!rescheduleTarget || !newSlot) return;
    setError('');
    try {
      await api.post(`/appointments/${rescheduleTarget.id}/reschedule`, { newSlotStart: newSlot });
      setRescheduleTarget(null);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const filtered = appointments.filter((a) => {
    if (filter === 'UPCOMING') return a.status === 'BOOKED' || a.status === 'CHECKED_IN' || a.status === 'IN_PROGRESS';
    if (filter === 'COMPLETED') return a.status === 'COMPLETED';
    return a.status === 'CANCELLED';
  });

  const countUpcoming = appointments.filter((a) => a.status === 'BOOKED' || a.status === 'CHECKED_IN' || a.status === 'IN_PROGRESS').length;
  const countCompleted = appointments.filter((a) => a.status === 'COMPLETED').length;
  const countCancelled = appointments.filter((a) => a.status === 'CANCELLED').length;

  return (
    <>
      <div className="min-h-[1024px] flex flex-col" data-stitch-vh="min-h-[1024px]===min-h-screen">
        <PatientHeader />

        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="font-headline text-headline-lg text-light-on-surface">Lịch hẹn của tôi</h1>
              <p className="text-body-md text-light-on-surface-variant">Theo dõi trạng thái, đổi giờ khám hoặc hủy lịch trước 2 giờ (BR-01).</p>
            </div>
            <a href="#/dat-lich" className="px-4 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-brand-blue transition-colors flex items-center gap-2">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">add</span>
              <span>Đặt lịch khám mới</span>
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-b border-light-outline-variant pb-3">
            {[
              { id: 'UPCOMING', label: `Sắp tới (${countUpcoming})` },
              { id: 'COMPLETED', label: `Đã hoàn tất (${countCompleted})` },
              { id: 'CANCELLED', label: `Đã hủy (${countCancelled})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={
                  filter === t.id
                    ? 'px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md'
                    : 'px-4 py-2 rounded-full bg-light-surface-card border border-light-outline-variant text-light-on-surface-variant font-label text-label-md hover:bg-light-surface-muted'
                }
              >
                {t.label}
              </button>
            ))}
          </div>

          {error && (
            <div className="p-3.5 rounded bg-light-error-container text-body-sm text-light-on-error-container">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 flex flex-col gap-4">
              {filtered.length === 0 ? (
                <div className="bg-light-surface-card border border-light-outline-variant rounded-lg p-8 text-center text-body-md text-light-on-surface-variant">
                  Không có lịch hẹn nào trong mục này.
                </div>
              ) : (
                filtered.map((a) => {
                  const canModify = a.status === 'BOOKED' || a.status === 'CHECKED_IN';
                  const withinTwoHours = new Date(a.slotStart).getTime() - Date.now() < 2 * 3600 * 1000;
                  return (
                    <article key={a.id} className="bg-light-surface-card border border-light-outline-variant rounded-lg p-6 flex flex-col gap-4 shadow-sm">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono text-mono-md text-light-primary tabular-nums">{a.bookingCode}</span>
                            <span className="px-2.5 py-0.5 rounded-full bg-info-container text-on-info-container text-label-md">{a.status}</span>
                          </div>
                          <h2 className="font-headline text-title-lg text-light-on-surface mt-1">
                            Chuyên khoa {a.specialtyName} — {a.doctorName}
                          </h2>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3.5 rounded-md bg-light-surface border border-light-outline-variant text-body-sm">
                        <div>
                          <span className="text-light-on-surface-variant block">Ngày khám</span>
                          <span className="font-mono font-semibold tabular-nums text-light-on-surface">
                            {new Date(a.slotStart).toLocaleDateString('vi-VN')}
                          </span>
                        </div>
                        <div>
                          <span className="text-light-on-surface-variant block">Khung giờ</span>
                          <span className="font-mono font-semibold tabular-nums text-light-on-surface">
                            {new Date(a.slotStart).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false })} - {new Date(a.slotEnd).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false })}
                          </span>
                        </div>
                        <div>
                          <span className="text-light-on-surface-variant block">Ghi chú</span>
                          <span className="font-medium text-light-on-surface">{a.symptomNote || 'Không có'}</span>
                        </div>
                      </div>
                      {canModify && (
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-light-outline-variant">
                          {withinTwoHours ? (
                            <span className="text-body-sm text-warning flex items-center gap-1.5">
                              <span className="material-symbols-outlined text-title-md" aria-hidden="true">lock_clock</span>
                              Đã quá hạn tự đổi/hủy (&lt; 2 giờ) — vui lòng liên hệ Lễ tân.
                            </span>
                          ) : (
                            <span className="text-body-sm text-success-text flex items-center gap-1.5">
                              <span className="material-symbols-outlined text-title-md" aria-hidden="true">check_circle</span>
                              Đổi/hủy trước giờ khám tối thiểu 2 giờ
                            </span>
                          )}
                          <div className="flex items-center gap-2.5">
                            <button type="button" disabled={withinTwoHours} onClick={() => setRescheduleTarget(a)} className="px-4 py-2 rounded border border-light-outline-variant bg-light-surface-card text-light-on-surface font-label text-label-lg hover:bg-light-surface-muted transition-colors disabled:opacity-45 disabled:cursor-not-allowed">
                              Đổi lịch
                            </button>
                            <button type="button" disabled={withinTwoHours} onClick={() => setCancelTarget(a)} className="px-4 py-2 rounded bg-light-error-container text-light-on-error-container font-label text-label-lg hover:bg-rose-container transition-colors disabled:opacity-45 disabled:cursor-not-allowed">
                              Hủy lịch
                            </button>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </div>

            <aside className="lg:col-span-4 bg-light-surface-card border border-light-outline-variant rounded-lg p-6 flex flex-col gap-3">
              <h3 className="font-headline text-title-md text-light-on-surface">Quy định đổi / hủy lịch (BR-01)</h3>
              <p className="text-body-sm text-light-on-surface-variant">
                Bệnh nhân được tự đổi hoặc hủy lịch trực tuyến trước giờ khám tối thiểu <strong>2 giờ</strong>. Sau khi hủy, khung giờ sẽ tự động mở lại cho người khác đặt.
              </p>
            </aside>
          </div>
        </main>

        {rescheduleTarget && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <div className="bg-light-surface-card rounded-lg max-w-md w-full p-6 flex flex-col gap-4 border border-light-outline-variant">
              <h3 className="font-headline text-title-lg text-light-on-surface">Đổi lịch ({rescheduleTarget.bookingCode})</h3>
              <input
                type="date"
                value={newDate}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setNewDate(e.target.value)}
                className="w-full rounded border-light-outline-variant font-mono"
              />
              <div className="grid grid-cols-3 gap-2 max-h-48 overflow-y-auto">
                {slots.length === 0 ? (
                  <p className="col-span-3 text-body-sm text-light-on-surface-variant">Không có slot trống.</p>
                ) : (
                  slots.map((s) => (
                    <button
                      key={s.slotStart}
                      type="button"
                      onClick={() => setNewSlot(s.slotStart)}
                      className={`py-2 rounded font-mono text-mono-sm border tabular-nums ${
                        newSlot === s.slotStart ? 'bg-light-primary text-white border-light-primary' : 'border-light-outline-variant'
                      }`}
                    >
                      {new Date(s.slotStart).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false })}
                    </button>
                  ))
                )}
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setRescheduleTarget(null)} className="px-4 py-2 rounded border border-light-outline-variant text-label-lg">Đóng</button>
                <button type="button" disabled={!newSlot} onClick={handleReschedule} className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-label-lg disabled:opacity-50">Xác nhận đổi lịch</button>
              </div>
            </div>
          </div>
        )}
        <ConfirmDialog
          open={!!cancelTarget}
          onClose={() => setCancelTarget(null)}
          danger
          title="Hủy lịch hẹn"
          message={cancelTarget && <span>Hủy lịch <span className="font-mono">{cancelTarget.bookingCode}</span> với {cancelTarget.doctorName}? Khung giờ sẽ được trả lại ngay cho người khác đặt.</span>}
          reason
          reasonLabel="Lý do hủy lịch"
          confirmLabel="Xác nhận hủy"
          onConfirm={handleCancel}
        />
      </div>
    </>
  );
}
