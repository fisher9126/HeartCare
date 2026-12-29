// SCR-08 Khám bệnh (Bác sĩ): hàng đợi hôm nay, lịch sắp tới, bệnh án đã ghi (sửa trong 24h), lịch làm việc của tôi.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { StaffLayout } from '../components/StaffSidebar';
import { DoctorCalendar } from '../components/DoctorCalendar';
import { Alert, Button, Card, EmptyState, Icon, PageHeader, Pill, Skeleton, StatusBadge, Tabs } from '../components/ui';
import { KpiCard } from '../components/charts';
import { api } from '../lib/api';
import { DAY_LABEL, fmtDate, fmtDateTime, fmtTime, hhmm, remaining, timeAgo, todayISO } from '../lib/format';
import { useTab } from '../lib/useTab';

const dayOf = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });

function QueueCard({ a, onOpen, index }) {
  const canExam = a.status === 'CHECKED_IN' || a.status === 'IN_PROGRESS';
  const waitedMin = a.checkedInAt ? Math.max(0, Math.round((Date.now() - new Date(a.checkedInAt).getTime()) / 60000)) : null;
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0, transition: { delay: index * 0.05 } }}
      exit={{ opacity: 0, scale: 0.95 }}
      whileHover={{ y: -4 }}
      className={`bg-light-surface-card border rounded-lg p-5 flex flex-col justify-between gap-4 shadow-sm ${a.status === 'IN_PROGRESS' ? 'border-clinical-teal ring-2 ring-clinical-teal/20' : 'border-light-outline-variant'}`}
    >
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-mono-md text-light-on-surface tabular-nums">{fmtTime(a.slotStart)}</span>
          <StatusBadge status={a.status} />
        </div>
        <h2 className="font-headline text-title-lg text-light-on-surface">{a.patientName}</h2>
        <p className="font-mono text-mono-sm text-light-on-surface-variant">{a.bookingCode}</p>
        {waitedMin !== null && a.status === 'CHECKED_IN' && (
          <Pill className={waitedMin > 20 ? 'bg-rose-container text-on-rose-container' : 'bg-warning-container text-on-warning-container'}>
            <Icon name="timer" className="text-[14px]" /> Đã chờ {waitedMin} phút
          </Pill>
        )}
        {a.symptomNote && <p className="text-body-sm bg-light-surface p-3 rounded border border-light-outline-variant">Triệu chứng: {a.symptomNote}</p>}
      </div>
      {canExam ? (
        <Button variant="secondary" icon="stethoscope" onClick={() => onOpen(a)} className="w-full">
          {a.status === 'CHECKED_IN' ? 'Gọi vào khám' : 'Tiếp tục khám & kê đơn'}
        </Button>
      ) : a.status === 'COMPLETED' ? (
        <Button variant="outline" icon="description" onClick={() => onOpen(a)} className="w-full">Xem / sửa bệnh án</Button>
      ) : (
        <p className="text-body-sm text-light-on-surface-variant text-center">Chờ lễ tân check-in</p>
      )}
    </motion.article>
  );
}

function RecordsTab() {
  const [list, setList] = useState(null);
  const [, tick] = useState(0);
  const navigate = useNavigate();
  useEffect(() => { api.get('/medical-records/doctor/my?days=7').then(setList).catch(() => setList([])); }, []);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 30000); return () => clearInterval(t); }, []);
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-body-md">
          <thead className="bg-light-surface-muted border-b border-light-outline-variant text-label-md text-light-on-surface-variant uppercase">
            <tr>
              <th className="px-4 py-3">Thời gian</th>
              <th className="px-4 py-3">Bệnh nhân</th>
              <th className="px-4 py-3">Chẩn đoán</th>
              <th className="px-4 py-3">Đơn thuốc</th>
              <th className="px-4 py-3">Quyền sửa (BR-04)</th>
              <th className="px-4 py-3 text-right" />
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant">
            {list === null && <tr><td colSpan={6} className="px-4 py-3"><Skeleton className="h-6" /></td></tr>}
            {list?.map((r) => {
              const left = remaining(r.editableUntil);
              return (
                <tr key={r.id}>
                  <td className="px-4 py-3 text-body-sm"><p className="text-light-on-surface">{fmtDateTime(r.createdAt)}</p><p className="text-light-on-surface-variant">{timeAgo(r.createdAt)}</p></td>
                  <td className="px-4 py-3"><p className="font-semibold text-light-on-surface">{r.patientName}</p><p className="font-mono text-mono-sm text-light-on-surface-variant">{r.bookingCode}</p></td>
                  <td className="px-4 py-3 max-w-[260px]">{r.diagnosis}</td>
                  <td className="px-4 py-3 text-body-sm text-light-on-surface-variant">{r.prescriptionItems.length} thuốc</td>
                  <td className="px-4 py-3">
                    {left ? (
                      <Pill className="bg-success-container text-on-success-container"><Icon name="lock_open" className="text-[14px]" />Còn {left}</Pill>
                    ) : (
                      <Pill><Icon name="lock" className="text-[14px]" />Đã khóa</Pill>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button size="sm" variant={left ? 'primary' : 'outline'} icon={left ? 'edit' : 'visibility'} onClick={() => navigate(`/kham-benh?appointmentId=${r.appointmentId}`)}>
                      {left ? 'Sửa' : 'Xem'}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {list?.length === 0 && <EmptyState icon="description" title="Chưa có bệnh án trong 7 ngày qua" />}
      </div>
    </Card>
  );
}

function MyScheduleTab() {
  const [schedules, setSchedules] = useState(null);
  const [absences, setAbsences] = useState([]);
  const [me, setMe] = useState(null);
  useEffect(() => {
    api.get('/doctors/me').then(setMe).catch(() => {});
    api.get('/doctors/me/schedules').then(setSchedules).catch(() => setSchedules([]));
    api.get('/doctors/me/absences').then(setAbsences).catch(() => {});
  }, []);
  return (
    <div className="flex flex-col gap-4">
      {me && (
        <Card className="p-5 flex flex-wrap items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center font-headline text-title-lg">{me.fullName.split(' ').slice(-1)[0][0]}</div>
          <div className="flex-1 min-w-[200px]">
            <p className="font-headline text-title-lg text-light-on-surface">{me.fullName}</p>
            <p className="text-body-sm text-light-on-surface-variant">{me.specialtyName} · {me.degree} · {me.experienceYears} năm kinh nghiệm · ca khám {me.slotDurationMinutes} phút</p>
          </div>
          <p className="text-body-sm text-light-on-surface-variant max-w-md">Lịch làm việc do Lễ tân/Quản trị cấu hình. Liên hệ lễ tân để đăng ký ngày nghỉ.</p>
        </Card>
      )}
      <DoctorCalendar schedules={schedules} absences={absences} />
    </div>
  );
}

export default function Scr08() {
  const [tab, setTab] = useTab('queue');
  const [appointments, setAppointments] = useState(null);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const load = useCallback(() => {
    api.get('/appointments/my').then(setAppointments).catch((err) => { setError(err.message); setAppointments([]); });
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, [load]);

  const today = todayISO();
  const todayList = useMemo(() => (appointments || []).filter((a) => dayOf(a.slotStart) === today && a.status !== 'CANCELLED'), [appointments, today]);
  const queue = todayList.filter((a) => a.status !== 'COMPLETED').sort((a, b) => {
    const rank = { IN_PROGRESS: 0, CHECKED_IN: 1, BOOKED: 2 };
    return rank[a.status] - rank[b.status] || a.slotStart.localeCompare(b.slotStart);
  });
  const upcoming = (appointments || []).filter((a) => dayOf(a.slotStart) > today && a.status === 'BOOKED');

  const open = async (a) => {
    setError('');
    try {
      if (a.status === 'CHECKED_IN') await api.patch(`/appointments/${a.id}/start`);
      navigate(`/kham-benh?appointmentId=${a.id}`, { state: { appointment: { ...a, status: a.status === 'CHECKED_IN' ? 'IN_PROGRESS' : a.status } } });
    } catch (err) {
      setError(err.message);
    }
  };

  const byDay = upcoming.reduce((m, a) => { (m[dayOf(a.slotStart)] ||= []).push(a); return m; }, {});

  return (
    <StaffLayout subtitle="Doctor Workspace">
      <PageHeader crumbs={['Bác sĩ', 'Khám bệnh']} title="Khám bệnh" description="Bệnh nhân đã được lễ tân check-in sẽ xuất hiện trong hàng đợi. Danh sách tự làm mới mỗi 20 giây."
        actions={<Button variant="outline" icon="refresh" onClick={load}>Làm mới</Button>} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Lịch hôm nay" icon="today" value={todayList.length} />
        <KpiCard label="Đang chờ khám" icon="hourglass_top" value={todayList.filter((a) => a.status === 'CHECKED_IN').length} />
        <KpiCard label="Đã khám xong" icon="task_alt" value={todayList.filter((a) => a.status === 'COMPLETED').length} />
        <KpiCard label="Lịch sắp tới" icon="event_upcoming" value={upcoming.length} />
      </div>

      <Tabs value={tab} onChange={setTab} tabs={[
        { value: 'queue', label: 'Hàng đợi hôm nay', icon: 'groups', count: queue.length },
        { value: 'upcoming', label: 'Lịch hẹn sắp tới', icon: 'event_upcoming', count: upcoming.length },
        { value: 'records', label: 'Bệnh án đã ghi', icon: 'description' },
        { value: 'schedule', label: 'Lịch làm việc của tôi', icon: 'calendar_view_week' },
      ]} />

      <Alert onClose={() => setError('')}>{error}</Alert>

      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          {tab === 'queue' && (
            appointments === null ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-48" />)}</div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                  <AnimatePresence>
                    {queue.map((a, i) => <QueueCard key={a.id} a={a} index={i} onOpen={open} />)}
                  </AnimatePresence>
                </div>
                {queue.length === 0 && <Card><EmptyState icon="self_care" title="Hàng đợi trống">Chưa có bệnh nhân nào cần khám lúc này.</EmptyState></Card>}
                {todayList.some((a) => a.status === 'COMPLETED') && (
                  <div className="mt-6">
                    <h3 className="text-label-md uppercase text-light-on-surface-variant mb-3">Đã khám hôm nay</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                      {todayList.filter((a) => a.status === 'COMPLETED').map((a, i) => <QueueCard key={a.id} a={a} index={i} onOpen={open} />)}
                    </div>
                  </div>
                )}
              </>
            )
          )}
          {tab === 'upcoming' && (
            <div className="flex flex-col gap-5">
              {Object.entries(byDay).map(([d, list]) => (
                <Card key={d} className="overflow-hidden">
                  <div className="px-5 py-3 border-b border-light-outline-variant flex justify-between">
                    <span className="font-headline text-title-md text-light-on-surface">{new Date(d + 'T00:00:00').toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}</span>
                    <Pill>{list.length} lịch hẹn</Pill>
                  </div>
                  <ul className="divide-y divide-light-outline-variant">
                    {list.map((a) => (
                      <li key={a.id} className="px-5 py-3 flex items-center gap-4">
                        <span className="font-mono text-mono-md w-14 text-light-on-surface">{fmtTime(a.slotStart)}</span>
                        <span className="flex-1"><span className="font-medium text-light-on-surface">{a.patientName}</span>{a.symptomNote && <span className="text-body-sm text-light-on-surface-variant"> — {a.symptomNote}</span>}</span>
                        <span className="font-mono text-mono-sm text-light-on-surface-variant">{a.bookingCode}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              ))}
              {upcoming.length === 0 && <Card><EmptyState icon="event_available" title="Chưa có lịch hẹn sắp tới" /></Card>}
            </div>
          )}
          {tab === 'records' && <RecordsTab />}
          {tab === 'schedule' && <MyScheduleTab />}
        </motion.div>
      </AnimatePresence>
    </StaffLayout>
  );
}
