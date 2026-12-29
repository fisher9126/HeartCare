// SCR-06 Bảng điều phối Lễ tân — check-in, đặt lịch tại quầy, đổi lịch, hủy lịch; lọc theo ngày/bác sĩ/trạng thái.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { StaffLayout } from '../components/StaffSidebar';
import { BookingModal } from '../components/BookingModal';
import { Alert, Button, Card, ConfirmDialog, EmptyState, Menu, PageHeader, SearchInput, Skeleton, StatusBadge, inputCls } from '../components/ui';
import { KpiCard } from '../components/charts';
import { api } from '../lib/api';
import { toast } from '../lib/fx';
import { fmtDate, fmtTime, todayISO } from '../lib/format';
import { useAuth } from '../context/AuthContext';

const STATUS_OPTIONS = [
  ['', 'Tất cả trạng thái'],
  ['BOOKED', 'Đã đặt'],
  ['CHECKED_IN', 'Đã check-in'],
  ['IN_PROGRESS', 'Đang khám'],
  ['COMPLETED', 'Hoàn thành'],
  ['CANCELLED', 'Đã hủy'],
];

export default function Scr06() {
  const { user } = useAuth();
  const [date, setDate] = useState(todayISO());
  const [doctorId, setDoctorId] = useState('');
  const [status, setStatus] = useState('');
  const [keyword, setKeyword] = useState('');
  const [doctors, setDoctors] = useState([]);
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [bookOpen, setBookOpen] = useState(false);
  const [reschedule, setReschedule] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [checkInTarget, setCheckInTarget] = useState(null);

  useEffect(() => { api.get('/doctors').then(setDoctors).catch(() => {}); }, []);

  const load = useCallback(() => {
    const p = new URLSearchParams();
    if (date) p.set('date', date);
    if (doctorId) p.set('doctorId', doctorId);
    if (status) p.set('status', status);
    if (keyword.trim()) p.set('keyword', keyword.trim());
    setError('');
    api.get(`/appointments?${p}`).then(setRows).catch((e) => { setError(e.message); setRows([]); });
  }, [date, doctorId, status, keyword]);

  useEffect(() => {
    const t = setTimeout(load, keyword ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, keyword]);

  // Tự làm mới mỗi 30 giây để thấy bác sĩ gọi khám / hoàn tất
  useEffect(() => {
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  const stats = useMemo(() => {
    const list = rows || [];
    const by = (s) => list.filter((a) => a.status === s).length;
    return { total: list.filter((a) => a.status !== 'CANCELLED').length, booked: by('BOOKED'), waiting: by('CHECKED_IN'), inProgress: by('IN_PROGRESS'), done: by('COMPLETED'), cancelled: by('CANCELLED') };
  }, [rows]);

  const doCheckIn = async (a) => {
    await api.patch(`/appointments/${a.id}/check-in`);
    toast(`Đã check-in ${a.patientName}`);
    load();
  };

  const shiftDate = (d) => {
    const base = new Date(date + 'T00:00:00');
    base.setDate(base.getDate() + d);
    setDate(base.toLocaleDateString('en-CA'));
  };

  const isReceptionist = user?.role === 'RECEPTIONIST';

  return (
    <StaffLayout subtitle="Reception Workspace">
      <PageHeader
        crumbs={['Lễ tân', 'Bảng điều phối']}
        title="Bảng điều phối lịch hẹn"
        description="Check-in bệnh nhân, đặt lịch tại quầy, đổi hoặc hủy lịch. Danh sách tự làm mới mỗi 30 giây."
        actions={
          <>
            <Button variant="outline" icon="refresh" onClick={load}>Làm mới</Button>
            {isReceptionist && <Button icon="add" onClick={() => setBookOpen(true)}>Đặt lịch tại quầy</Button>}
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard label="Lịch hẹn" icon="event" value={stats.total} />
        <KpiCard label="Chờ check-in" icon="schedule" value={stats.booked} />
        <KpiCard label="Đang chờ khám" icon="hourglass_top" value={stats.waiting} />
        <KpiCard label="Đang khám" icon="stethoscope" value={stats.inProgress} />
        <KpiCard label="Hoàn thành" icon="task_alt" value={stats.done} />
      </div>

      <Card className="p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" icon="chevron_left" onClick={() => shiftDate(-1)} aria-label="Ngày trước" />
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${inputCls} font-mono w-[160px]`} />
            <Button variant="outline" size="sm" icon="chevron_right" onClick={() => shiftDate(1)} aria-label="Ngày sau" />
            <Button variant="ghost" size="sm" onClick={() => setDate(todayISO())}>Hôm nay</Button>
            <Button variant="ghost" size="sm" onClick={() => setDate('')}>Mọi ngày</Button>
          </div>
          <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} className={`${inputCls} !w-auto min-w-[200px]`}>
            <option value="">Tất cả bác sĩ</option>
            {doctors.map((d) => <option key={d.id} value={d.id}>{d.fullName}</option>)}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputCls} !w-auto`}>
            {STATUS_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <SearchInput value={keyword} onChange={setKeyword} placeholder="Mã lịch, tên hoặc SĐT bệnh nhân…" className="flex-1 min-w-[220px]" />
        </div>
      </Card>

      <Alert onClose={() => setError('')}>{error}</Alert>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-body-md">
            <thead className="bg-light-surface-muted border-b border-light-outline-variant text-label-md text-light-on-surface-variant uppercase">
              <tr>
                <th className="px-4 py-3">Giờ</th>
                <th className="px-4 py-3">Mã lịch hẹn</th>
                <th className="px-4 py-3">Bệnh nhân</th>
                <th className="px-4 py-3">Bác sĩ / Chuyên khoa</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {rows === null &&
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}><td colSpan={6} className="px-4 py-3"><Skeleton className="h-6" /></td></tr>
                ))}
              <AnimatePresence initial={false}>
                {rows?.map((a) => (
                  <motion.tr key={a.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className={a.status === 'CANCELLED' ? 'opacity-60' : ''}>
                    <td className="px-4 py-3 font-mono text-mono-md tabular-nums text-light-on-surface">
                      {fmtTime(a.slotStart)}
                      {!date && <p className="text-body-sm text-light-on-surface-variant font-body">{fmtDate(a.slotStart)}</p>}
                    </td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-light-primary tabular-nums">
                      {a.bookingCode}
                      {a.rescheduledFromId && <p className="text-label-sm text-light-on-surface-variant font-body">↻ đã đổi lịch</p>}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-light-on-surface">{a.patientName}</p>
                      <p className="text-body-sm text-light-on-surface-variant">{a.patientPhone || '—'}</p>
                      {a.symptomNote && <p className="text-body-sm text-light-on-surface-variant truncate max-w-[260px]" title={a.symptomNote}>“{a.symptomNote}”</p>}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-light-on-surface">{a.doctorName}</p>
                      <p className="text-body-sm text-light-on-surface-variant">{a.specialtyName}</p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={a.status} />
                      {a.cancelReason && <p className="text-body-sm text-light-on-surface-variant mt-1 max-w-[200px] truncate" title={a.cancelReason}>{a.cancelReason}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {a.status === 'BOOKED' && isReceptionist && (
                          <Button size="sm" variant="secondary" icon="how_to_reg" onClick={() => setCheckInTarget(a)}>Check-in</Button>
                        )}
                        {(a.status === 'BOOKED' || a.status === 'CHECKED_IN') && (
                          <Menu
                            items={[
                              a.status === 'BOOKED' && { icon: 'event_repeat', label: 'Đổi lịch', onClick: () => setReschedule(a) },
                              { icon: 'content_copy', label: 'Sao chép mã lịch', onClick: () => { navigator.clipboard?.writeText(a.bookingCode); toast('Đã sao chép mã lịch hẹn', 'content_copy'); } },
                              { divider: true },
                              { icon: 'event_busy', label: 'Hủy lịch hẹn', danger: true, onClick: () => setCancelTarget(a) },
                            ]}
                          />
                        )}
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </AnimatePresence>
            </tbody>
          </table>
          {rows?.length === 0 && (
            <EmptyState icon="event_available" title="Không có lịch hẹn phù hợp">
              Thử đổi ngày, bác sĩ hoặc trạng thái. Có thể đặt lịch mới cho bệnh nhân đến khám trực tiếp.
            </EmptyState>
          )}
        </div>
      </Card>

      <BookingModal open={bookOpen} onClose={() => setBookOpen(false)} onDone={load} />
      <BookingModal open={!!reschedule} mode="reschedule" appointment={reschedule} onClose={() => setReschedule(null)} onDone={load} />

      <ConfirmDialog
        open={!!checkInTarget}
        onClose={() => setCheckInTarget(null)}
        icon="how_to_reg"
        title="Xác nhận check-in"
        message={checkInTarget && (
          <span>
            Bệnh nhân <strong className="text-light-on-surface">{checkInTarget.patientName}</strong> đã có mặt cho lịch{' '}
            <span className="font-mono">{checkInTarget.bookingCode}</span> lúc {fmtTime(checkInTarget.slotStart)}?
            <br />Sau khi check-in, bệnh nhân sẽ xuất hiện trong hàng đợi của {checkInTarget.doctorName}.
          </span>
        )}
        confirmLabel="Check-in"
        onConfirm={() => doCheckIn(checkInTarget)}
      />
      <ConfirmDialog
        open={!!cancelTarget}
        onClose={() => setCancelTarget(null)}
        danger
        title="Hủy lịch hẹn"
        message={cancelTarget && <span>Hủy lịch <span className="font-mono">{cancelTarget.bookingCode}</span> của {cancelTarget.patientName}. Khung giờ sẽ được trả lại ngay cho người khác đặt.</span>}
        reason
        reasonLabel="Lý do hủy"
        confirmLabel="Hủy lịch"
        onConfirm={async (reason) => {
          await api.patch(`/appointments/${cancelTarget.id}/cancel`, { reason });
          toast('Đã hủy lịch hẹn', 'event_busy');
          load();
        }}
      />
    </StaffLayout>
  );
}
