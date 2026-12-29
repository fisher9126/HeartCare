// SCR-07 Quản lý phòng khám (Lễ tân): hồ sơ bệnh nhân, lịch làm việc bác sĩ theo tuần, ngày nghỉ đột xuất (BR-02).
import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { StaffLayout } from '../components/StaffSidebar';
import { DoctorCalendar } from '../components/DoctorCalendar';
import { BookingModal } from '../components/BookingModal';
import { Alert, Button, Card, ConfirmDialog, EmptyState, Field, Icon, Menu, Modal, PageHeader, Pill, SearchInput, Skeleton, Tabs, UnsavedBadge, inputCls } from '../components/ui';
import { api } from '../lib/api';
import { toast } from '../lib/fx';
import { DAY_LABEL, fmtDate, fmtDateTime, hhmm, todayISO } from '../lib/format';
import { useTab } from '../lib/useTab';
import { useAuth } from '../context/AuthContext';

const BLOOD = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const GENDER = { MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' };
const EMPTY_PATIENT = { fullName: '', phone: '', email: '', dateOfBirth: '', gender: 'MALE', bloodType: '', allergies: '', medicalHistory: '', emergencyContact: '' };

/* ============================== Bệnh nhân ============================== */
function PatientForm({ open, onClose, patient, onSaved }) {
  const [form, setForm] = useState(EMPTY_PATIENT);
  const [initial, setInitial] = useState(EMPTY_PATIENT);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    const f = patient
      ? Object.fromEntries(Object.keys(EMPTY_PATIENT).map((k) => [k, patient[k] ?? '']))
      : EMPTY_PATIENT;
    setForm(f); setInitial(f); setErr('');
  }, [open, patient]);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const save = async () => {
    setErr(''); setBusy(true);
    try {
      const body = { ...form, dateOfBirth: form.dateOfBirth || null, phone: form.phone || null, bloodType: form.bloodType || null };
      const saved = patient ? await api.put(`/patients/${patient.id}`, body) : await api.post('/patients', body);
      toast(patient ? 'Đã cập nhật hồ sơ bệnh nhân' : 'Đã tạo hồ sơ bệnh nhân');
      onSaved(saved);
      onClose();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      icon={patient ? 'edit' : 'person_add'}
      title={patient ? `Sửa hồ sơ: ${patient.fullName}` : 'Tạo hồ sơ bệnh nhân tại quầy'}
      subtitle={patient ? patient.email : 'Bệnh nhân đến khám trực tiếp, chưa có tài khoản trực tuyến.'}
      footer={
        <>
          <UnsavedBadge show={dirty} />
          <div className="flex-1" />
          <Button variant="outline" onClick={onClose}>Hủy bỏ</Button>
          <Button icon="save" loading={busy} onClick={save} disabled={!form.fullName || (!patient && !form.email)}>Lưu hồ sơ</Button>
        </>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Họ và tên *"><input className={inputCls} value={form.fullName} onChange={set('fullName')} /></Field>
        <Field label="Số điện thoại" hint="10 số, bắt đầu bằng 0"><input className={inputCls} value={form.phone} onChange={set('phone')} /></Field>
        <Field label={patient ? 'Email (không đổi được)' : 'Email *'}>
          <input type="email" className={inputCls} value={form.email} onChange={set('email')} disabled={!!patient} />
        </Field>
        <Field label="Ngày sinh"><input type="date" max={todayISO()} className={inputCls} value={form.dateOfBirth} onChange={set('dateOfBirth')} /></Field>
        <Field label="Giới tính">
          <select className={inputCls} value={form.gender} onChange={set('gender')}>
            {Object.entries(GENDER).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Nhóm máu">
          <select className={inputCls} value={form.bloodType} onChange={set('bloodType')}>
            {BLOOD.map((b) => <option key={b} value={b}>{b || 'Chưa rõ'}</option>)}
          </select>
        </Field>
        <Field label="Dị ứng" className="sm:col-span-2" hint="Phân tách bằng dấu phẩy. AI kiểm tra đơn thuốc sẽ dùng thông tin này.">
          <input className={inputCls} value={form.allergies} onChange={set('allergies')} placeholder="VD: Penicillin, hải sản" />
        </Field>
        <Field label="Tiền sử bệnh" className="sm:col-span-2"><textarea rows={2} className={inputCls} value={form.medicalHistory} onChange={set('medicalHistory')} /></Field>
        <Field label="Liên hệ khẩn cấp" className="sm:col-span-2"><input className={inputCls} value={form.emergencyContact} onChange={set('emergencyContact')} placeholder="Tên - quan hệ - SĐT" /></Field>
      </div>
      <div className="mt-3"><Alert>{err}</Alert></div>
    </Modal>
  );
}

function PatientsTab() {
  const [q, setQ] = useState('');
  const [list, setList] = useState(null);
  const [edit, setEdit] = useState(undefined); // undefined = đóng, null = tạo mới
  const [bookFor, setBookFor] = useState(null);
  const [detail, setDetail] = useState(null);

  const load = useCallback(() => {
    api.get(`/patients?keyword=${encodeURIComponent(q)}`).then(setList).catch(() => setList([]));
  }, [q]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-3">
        <SearchInput value={q} onChange={setQ} placeholder="Tìm theo tên, SĐT, email…" className="flex-1 min-w-[240px]" />
        <Button icon="person_add" onClick={() => setEdit(null)}>Bệnh nhân mới</Button>
      </div>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-body-md">
            <thead className="bg-light-surface-muted border-b border-light-outline-variant text-label-md text-light-on-surface-variant uppercase">
              <tr>
                <th className="px-4 py-3">Bệnh nhân</th>
                <th className="px-4 py-3">Liên hệ</th>
                <th className="px-4 py-3">Ngày sinh / Giới tính</th>
                <th className="px-4 py-3">Nhóm máu</th>
                <th className="px-4 py-3">Dị ứng</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {list === null && Array.from({ length: 4 }).map((_, i) => <tr key={i}><td colSpan={6} className="px-4 py-3"><Skeleton className="h-6" /></td></tr>)}
              {list?.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3">
                    <button type="button" className="font-semibold text-light-on-surface hover:text-light-primary text-left" onClick={() => setDetail(p)}>{p.fullName}</button>
                    <p className="font-mono text-mono-sm text-light-on-surface-variant">BN-{String(p.id).padStart(5, '0')}</p>
                  </td>
                  <td className="px-4 py-3 text-body-sm">
                    <p className="text-light-on-surface">{p.phone || '—'}</p>
                    <p className="text-light-on-surface-variant">{p.email}</p>
                  </td>
                  <td className="px-4 py-3 text-body-sm">{p.dateOfBirth ? fmtDate(p.dateOfBirth) : '—'} · {GENDER[p.gender] || '—'}</td>
                  <td className="px-4 py-3">{p.bloodType ? <Pill className="bg-rose-container text-on-rose-container">{p.bloodType}</Pill> : '—'}</td>
                  <td className="px-4 py-3 text-body-sm max-w-[200px]">
                    {p.allergies ? <span className="text-rose-alert font-medium">⚠ {p.allergies}</span> : <span className="text-light-on-surface-variant">Không ghi nhận</span>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      <Button size="sm" variant="outline" icon="calendar_add_on" onClick={() => setBookFor(p)}>Đặt lịch</Button>
                      <Menu items={[
                        { icon: 'visibility', label: 'Xem chi tiết', onClick: () => setDetail(p) },
                        { icon: 'edit', label: 'Sửa hồ sơ', onClick: () => setEdit(p) },
                      ]} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {list?.length === 0 && <EmptyState icon="person_search" title="Không tìm thấy bệnh nhân">Tạo hồ sơ mới cho bệnh nhân đến khám trực tiếp.</EmptyState>}
        </div>
      </Card>

      <PatientForm open={edit !== undefined} patient={edit} onClose={() => setEdit(undefined)} onSaved={load} />
      <BookingModal open={!!bookFor} presetPatient={bookFor} onClose={() => setBookFor(null)} />
      <Modal open={!!detail} onClose={() => setDetail(null)} icon="badge" title={detail?.fullName} subtitle={detail && `BN-${String(detail.id).padStart(5, '0')} · ${detail.email}`}
        footer={<><Button variant="outline" icon="edit" onClick={() => { setEdit(detail); setDetail(null); }}>Sửa</Button><Button icon="calendar_add_on" onClick={() => { setBookFor(detail); setDetail(null); }}>Đặt lịch</Button></>}>
        {detail && (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-body-md">
            {[
              ['Số điện thoại', detail.phone || '—'],
              ['Ngày sinh', detail.dateOfBirth ? fmtDate(detail.dateOfBirth) : '—'],
              ['Giới tính', GENDER[detail.gender] || '—'],
              ['Nhóm máu', detail.bloodType || '—'],
              ['Dị ứng', detail.allergies || 'Không ghi nhận'],
              ['Liên hệ khẩn cấp', detail.emergencyContact || '—'],
            ].map(([k, v]) => (
              <div key={k}><dt className="text-label-md text-light-on-surface-variant">{k}</dt><dd className="text-light-on-surface">{v}</dd></div>
            ))}
            <div className="col-span-2"><dt className="text-label-md text-light-on-surface-variant">Tiền sử bệnh</dt><dd className="text-light-on-surface whitespace-pre-line">{detail.medicalHistory || '—'}</dd></div>
          </dl>
        )}
      </Modal>
    </div>
  );
}

/* ============================== Chọn bác sĩ ============================== */
function DoctorSelect({ doctors, value, onChange }) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {doctors.map((d) => {
        const active = String(d.id) === String(value);
        return (
          <button
            key={d.id}
            type="button"
            onClick={() => onChange(String(d.id))}
            className={`relative shrink-0 flex items-center gap-2.5 px-3 py-2 rounded-md border text-left ${active ? 'border-light-primary bg-light-primary-container' : 'border-light-outline-variant bg-light-surface-card hover:bg-light-surface-muted'}`}
          >
            <span className={`w-8 h-8 rounded-full flex items-center justify-center text-label-lg ${active ? 'bg-light-primary text-light-on-primary' : 'bg-light-surface-muted text-light-on-surface-variant'}`}>
              {d.fullName.split(' ').slice(-1)[0][0]}
            </span>
            <span>
              <span className="block text-label-lg text-light-on-surface whitespace-nowrap">{d.fullName}</span>
              <span className="block text-body-sm text-light-on-surface-variant">{d.specialtyName} · {d.slotDurationMinutes}′</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ============================== Lịch làm việc ============================== */
function SchedulesTab({ doctors, doctorId, setDoctorId }) {
  const [list, setList] = useState(null);
  const [absences, setAbsences] = useState([]);
  const [form, setForm] = useState(null); // {id?, dayOfWeek, startTime, endTime}
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(null);

  const load = useCallback(() => {
    if (!doctorId) return;
    setList(null);
    api.get(`/doctors/${doctorId}/schedules`).then(setList).catch(() => setList([]));
    api.get(`/doctors/${doctorId}/absences?from=${todayISO(-30)}`).then(setAbsences).catch(() => setAbsences([]));
  }, [doctorId]);
  useEffect(load, [load]);

  const save = async () => {
    setErr(''); setBusy(true);
    try {
      const body = { dayOfWeek: Number(form.dayOfWeek), startTime: form.startTime, endTime: form.endTime };
      if (form.id) await api.put(`/doctors/${doctorId}/schedules/${form.id}`, body);
      else await api.post(`/doctors/${doctorId}/schedules`, body);
      toast(form.id ? 'Đã cập nhật ca làm việc' : 'Đã thêm ca làm việc');
      setForm(null); load();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-4">
      <DoctorSelect doctors={doctors} value={doctorId} onChange={setDoctorId} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body-md text-light-on-surface-variant">
          Slot khám được sinh tự động từ các ca làm việc bên dưới (bấm + trên từng ngày hoặc rê chuột vào ca để sửa/xóa).
        </p>
        <Button icon="add" onClick={() => { setErr(''); setForm({ dayOfWeek: 1, startTime: '08:00', endTime: '12:00' }); }}>Thêm ca</Button>
      </div>
      <DoctorCalendar
        schedules={list}
        absences={absences}
        editable
        onAdd={(dayOfWeek) => { setErr(''); setForm({ dayOfWeek, startTime: '13:30', endTime: '17:00' }); }}
        onEdit={(s) => { setErr(''); setForm({ id: s.id, dayOfWeek: s.dayOfWeek, startTime: hhmm(s.startTime), endTime: hhmm(s.endTime) }); }}
        onDelete={(s) => setDel(s)}
      />

      <Modal open={!!form} onClose={() => setForm(null)} size="sm" icon="schedule" title={form?.id ? 'Sửa ca làm việc' : 'Thêm ca làm việc'}
        footer={<><Button variant="outline" onClick={() => setForm(null)}>Hủy bỏ</Button><Button icon="save" loading={busy} onClick={save}>Lưu ca</Button></>}>
        {form && (
          <div className="flex flex-col gap-3">
            <Field label="Thứ trong tuần">
              <select className={inputCls} value={form.dayOfWeek} onChange={(e) => setForm({ ...form, dayOfWeek: e.target.value })}>
                {Object.entries(DAY_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Bắt đầu"><input type="time" step="900" className={`${inputCls} font-mono`} value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} /></Field>
              <Field label="Kết thúc"><input type="time" step="900" className={`${inputCls} font-mono`} value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} /></Field>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[['08:00', '12:00', 'Ca sáng'], ['13:30', '17:00', 'Ca chiều'], ['17:30', '20:30', 'Ca tối']].map(([a, b, l]) => (
                <button key={l} type="button" onClick={() => setForm({ ...form, startTime: a, endTime: b })} className="px-2.5 py-1 rounded-full border border-light-outline-variant text-label-md hover:bg-light-surface-muted">{l} {a}–{b}</button>
              ))}
            </div>
            <Alert>{err}</Alert>
          </div>
        )}
      </Modal>
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} danger title="Xóa ca làm việc"
        message={del && `Xóa ca ${DAY_LABEL[del.dayOfWeek]} ${hhmm(del.startTime)}–${hhmm(del.endTime)}? Lịch hẹn đã đặt trước đó vẫn được giữ, nhưng sẽ không sinh slot mới cho ca này.`}
        confirmLabel="Xóa ca"
        onConfirm={async () => { await api.del(`/doctors/${doctorId}/schedules/${del.id}`); toast('Đã xóa ca làm việc', 'delete'); load(); }} />
    </div>
  );
}

/* ============================== Ngày nghỉ ============================== */
function AbsencesTab({ doctors, doctorId, setDoctorId }) {
  const [list, setList] = useState(null);
  const [form, setForm] = useState({ absenceDate: todayISO(1), fullDay: true, startTime: '08:00', endTime: '12:00', reason: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [affected, setAffected] = useState(null);
  const [del, setDel] = useState(null);

  const load = useCallback(() => {
    if (!doctorId) return;
    setList(null);
    api.get(`/doctors/${doctorId}/absences?from=${todayISO(-30)}`).then(setList).catch(() => setList([]));
  }, [doctorId]);
  useEffect(load, [load]);

  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const res = await api.post(`/doctors/${doctorId}/absences`, {
        absenceDate: form.absenceDate,
        startTime: form.fullDay ? null : form.startTime,
        endTime: form.fullDay ? null : form.endTime,
        reason: form.reason || 'Nghỉ phép',
      });
      toast('Đã ghi nhận ngày nghỉ');
      if (res.affectedAppointments?.length) setAffected(res.affectedAppointments);
      setForm({ ...form, reason: '' });
      load();
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };

  const doctor = doctors.find((d) => String(d.id) === String(doctorId));
  return (
    <div className="flex flex-col gap-4">
      <DoctorSelect doctors={doctors} value={doctorId} onChange={setDoctorId} />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <Card className="p-5 flex flex-col gap-3">
          <h3 className="font-headline text-title-md text-light-on-surface flex items-center gap-2"><Icon name="event_busy" className="text-rose-alert" />Đăng ký ngày nghỉ</h3>
          <form onSubmit={submit} className="flex flex-col gap-3">
            <Field label="Ngày nghỉ"><input type="date" min={todayISO()} required className={`${inputCls} font-mono`} value={form.absenceDate} onChange={(e) => setForm({ ...form, absenceDate: e.target.value })} /></Field>
            <label className="flex items-center gap-2 text-body-md">
              <input type="checkbox" className="rounded" checked={form.fullDay} onChange={(e) => setForm({ ...form, fullDay: e.target.checked })} /> Nghỉ cả ngày
            </label>
            <AnimatePresence initial={false}>
              {!form.fullDay && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden grid grid-cols-2 gap-3">
                  <Field label="Từ"><input type="time" className={`${inputCls} font-mono`} value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} /></Field>
                  <Field label="Đến"><input type="time" className={`${inputCls} font-mono`} value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} /></Field>
                </motion.div>
              )}
            </AnimatePresence>
            <Field label="Lý do"><input className={inputCls} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="VD: Hội thảo chuyên ngành" /></Field>
            <Alert>{err}</Alert>
            <Button type="submit" icon="add" loading={busy} disabled={!doctorId}>Ghi nhận ngày nghỉ</Button>
            <p className="text-body-sm text-light-on-surface-variant">Slot trong khoảng nghỉ sẽ tự ẩn khỏi trang đặt lịch. Hệ thống liệt kê các lịch hẹn bị ảnh hưởng để lễ tân liên hệ đổi lịch.</p>
          </form>
        </Card>
        <Card className="lg:col-span-2 overflow-hidden">
          <div className="px-5 py-3 border-b border-light-outline-variant flex items-center justify-between">
            <h3 className="font-headline text-title-md text-light-on-surface">Lịch nghỉ của {doctor?.fullName || '…'}</h3>
            <span className="text-body-sm text-light-on-surface-variant">30 ngày gần đây & sắp tới</span>
          </div>
          {list === null && <div className="p-5"><Skeleton className="h-10" /></div>}
          <ul className="divide-y divide-light-outline-variant">
            <AnimatePresence>
              {list?.map((a) => {
                const past = a.absenceDate < todayISO();
                return (
                  <motion.li key={a.id} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 8 }} className={`px-5 py-3 flex items-center justify-between gap-3 ${past ? 'opacity-55' : ''}`}>
                    <div className="flex items-center gap-3">
                      <div className="w-12 text-center rounded-md border border-light-outline-variant overflow-hidden">
                        <div className="bg-rose-alert text-white text-label-sm py-0.5">T{new Date(a.absenceDate + 'T00:00:00').getMonth() + 1}</div>
                        <div className="font-headline text-title-lg text-light-on-surface">{a.absenceDate.slice(8)}</div>
                      </div>
                      <div>
                        <p className="text-light-on-surface font-medium">{a.fullDay ? 'Nghỉ cả ngày' : `${hhmm(a.startTime)} – ${hhmm(a.endTime)}`}</p>
                        <p className="text-body-sm text-light-on-surface-variant">{a.reason || '—'} · {fmtDate(a.absenceDate)}</p>
                      </div>
                    </div>
                    {!past && <Button size="sm" variant="ghost" icon="delete" onClick={() => setDel(a)}>Hủy nghỉ</Button>}
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
          {list?.length === 0 && <EmptyState icon="beach_access" title="Chưa có ngày nghỉ nào" />}
        </Card>
      </div>

      <Modal open={!!affected} onClose={() => setAffected(null)} icon="warning" title="Có lịch hẹn bị ảnh hưởng"
        subtitle="Các lịch dưới đây vẫn đang hoạt động. Vui lòng liên hệ bệnh nhân để đổi lịch tại Bảng điều phối."
        footer={<Button onClick={() => { window.location.hash = '#/le-tan'; }} icon="arrow_forward">Mở Bảng điều phối</Button>}>
        <ul className="flex flex-col gap-2">
          {affected?.map((a) => (
            <li key={a.id} className="flex justify-between gap-3 p-3 rounded border border-warning/40 bg-warning-container/40">
              <span>
                <span className="font-semibold text-light-on-surface">{a.patientName}</span>
                <span className="block text-body-sm text-light-on-surface-variant">{a.patientPhone || 'Chưa có SĐT'}</span>
              </span>
              <span className="text-right">
                <span className="font-mono text-mono-sm text-light-primary block">{a.bookingCode}</span>
                <span className="text-body-sm text-light-on-surface-variant">{fmtDateTime(a.slotStart)}</span>
              </span>
            </li>
          ))}
        </ul>
      </Modal>
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} title="Hủy ngày nghỉ" message={del && `Mở lại lịch khám ngày ${fmtDate(del.absenceDate)}?`} confirmLabel="Hủy ngày nghỉ"
        onConfirm={async () => { await api.del(`/doctors/${doctorId}/absences/${del.id}`); toast('Đã mở lại lịch khám'); load(); }} />
    </div>
  );
}

export default function Scr07() {
  const { user } = useAuth();
  const [tab, setTab] = useTab('patients');
  const [doctors, setDoctors] = useState([]);
  const [doctorId, setDoctorId] = useState('');
  useEffect(() => {
    api.get('/doctors').then((list) => { setDoctors(list); if (list[0]) setDoctorId(String(list[0].id)); }).catch(() => {});
  }, []);
  return (
    <StaffLayout subtitle={user?.role === 'ADMIN' ? 'Admin Workspace' : 'Reception Workspace'}>
      <PageHeader crumbs={['Lễ tân', 'Quản lý phòng khám']} title="Quản lý phòng khám" description="Hồ sơ bệnh nhân, ca làm việc theo tuần và ngày nghỉ đột xuất của bác sĩ." />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'patients', label: 'Hồ sơ bệnh nhân', icon: 'folder_shared' },
          { value: 'schedules', label: 'Lịch làm việc', icon: 'calendar_view_week' },
          { value: 'absences', label: 'Ngày nghỉ đột xuất', icon: 'event_busy' },
        ]}
      />
      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
          {tab === 'patients' && <PatientsTab />}
          {tab === 'schedules' && <SchedulesTab doctors={doctors} doctorId={doctorId} setDoctorId={setDoctorId} />}
          {tab === 'absences' && <AbsencesTab doctors={doctors} doctorId={doctorId} setDoctorId={setDoctorId} />}
        </motion.div>
      </AnimatePresence>
    </StaffLayout>
  );
}
