// Đặt lịch hộ bệnh nhân tại quầy (lễ tân) & Đổi lịch (đổi giờ hoặc đổi bác sĩ).
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { api } from '../lib/api';
import { fmtDateTime, fmtTime, todayISO } from '../lib/format';
import { Alert, Button, Field, Icon, Modal, SearchInput, Skeleton, inputCls } from './ui';

/** Lưới slot trống theo bác sĩ + ngày */
export function SlotPicker({ doctorId, date, value, onChange, exclude }) {
  const [slots, setSlots] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!doctorId || !date) { setSlots([]); return; }
    setSlots(null); setErr('');
    api.get(`/doctors/${doctorId}/available-slots?date=${date}`)
      .then(setSlots)
      .catch((e) => { setErr(e.message); setSlots([]); });
  }, [doctorId, date]);

  if (!doctorId) return <p className="text-body-sm text-light-on-surface-variant">Chọn bác sĩ để xem khung giờ trống.</p>;
  if (slots === null) {
    return (
      <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
        {Array.from({ length: 12 }).map((_, i) => <Skeleton key={i} className="h-9" />)}
      </div>
    );
  }
  if (err) return <Alert>{err}</Alert>;
  if (!slots.length) {
    return (
      <div className="p-4 rounded border border-dashed border-light-outline-variant text-center text-body-sm text-light-on-surface-variant">
        Bác sĩ không có ca làm việc hoặc nghỉ trong ngày này.
      </div>
    );
  }
  const free = slots.filter((s) => s.available).length;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-body-sm text-light-on-surface-variant">
        Còn <strong className="text-light-on-surface">{free}</strong>/{slots.length} khung giờ trống
      </p>
      <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
        {slots.map((s, i) => {
          const isExcluded = exclude && s.slotStart === exclude;
          const disabled = !s.available || isExcluded;
          const selected = value === s.slotStart;
          return (
            <motion.button
              key={s.slotStart}
              type="button"
              disabled={disabled}
              onClick={() => onChange(s.slotStart)}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1, transition: { delay: Math.min(i * 0.015, 0.3) } }}
              whileTap={{ scale: 0.94 }}
              className={`py-2 rounded border font-mono text-mono-sm tabular-nums ${
                selected
                  ? 'bg-light-primary text-light-on-primary border-light-primary shadow-md'
                  : disabled
                    ? 'bg-light-surface-muted text-light-on-surface-variant/50 border-transparent line-through cursor-not-allowed'
                    : 'bg-light-surface-card border-light-outline-variant text-light-on-surface hover:border-brand-blue hover:text-light-primary'
              }`}
              title={isExcluded ? 'Khung giờ hiện tại' : !s.available ? 'Đã có người đặt / đã qua' : 'Còn trống'}
            >
              {fmtTime(s.slotStart)}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

/** Chọn chuyên khoa → bác sĩ → ngày → slot */
function DoctorDateSlot({ state, setState, exclude }) {
  const [specialties, setSpecialties] = useState([]);
  const [doctors, setDoctors] = useState([]);
  useEffect(() => { api.get('/specialties').then(setSpecialties).catch(() => {}); }, []);
  useEffect(() => {
    api.get(state.specialtyId ? `/doctors?specialtyId=${state.specialtyId}` : '/doctors').then(setDoctors).catch(() => {});
  }, [state.specialtyId]);
  const doctor = doctors.find((d) => String(d.id) === String(state.doctorId));
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Field label="Chuyên khoa">
          <select className={inputCls} value={state.specialtyId || ''} onChange={(e) => setState({ ...state, specialtyId: e.target.value, doctorId: '', slot: null })}>
            <option value="">Tất cả chuyên khoa</option>
            {specialties.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        <Field label="Bác sĩ *">
          <select className={inputCls} value={state.doctorId || ''} onChange={(e) => setState({ ...state, doctorId: e.target.value, slot: null })}>
            <option value="">-- Chọn bác sĩ --</option>
            {doctors.map((d) => <option key={d.id} value={d.id}>{d.fullName} · {d.specialtyName}</option>)}
          </select>
        </Field>
        <Field label="Ngày khám *">
          <input type="date" min={todayISO()} className={`${inputCls} font-mono`} value={state.date} onChange={(e) => setState({ ...state, date: e.target.value, slot: null })} />
        </Field>
      </div>
      {doctor && (
        <p className="text-body-sm text-light-on-surface-variant -mt-1">
          {doctor.degree} · {doctor.experienceYears} năm kinh nghiệm · ca khám {doctor.slotDurationMinutes} phút
        </p>
      )}
      <SlotPicker doctorId={state.doctorId} date={state.date} value={state.slot} onChange={(slot) => setState({ ...state, slot })} exclude={exclude} />
    </div>
  );
}

/** Chọn hoặc tạo nhanh bệnh nhân */
function PatientPicker({ value, onChange }) {
  const [q, setQ] = useState('');
  const [list, setList] = useState([]);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ fullName: '', phone: '', email: '', dateOfBirth: '', gender: 'MALE', allergies: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      api.get(`/patients?keyword=${encodeURIComponent(q)}`).then((r) => setList(r.slice(0, 8))).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const create = async () => {
    setErr(''); setBusy(true);
    try {
      const p = await api.post('/patients', { ...form, dateOfBirth: form.dateOfBirth || null, phone: form.phone || null });
      onChange(p); setCreating(false);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 p-3 rounded border border-brand-blue/40 bg-info-container/40">
        <div>
          <p className="font-semibold text-light-on-surface">{value.fullName}</p>
          <p className="text-body-sm text-light-on-surface-variant">{value.phone || 'Chưa có SĐT'} · {value.email}</p>
          {value.allergies && <p className="text-body-sm text-rose-alert mt-0.5">⚠ Dị ứng: {value.allergies}</p>}
        </div>
        <Button variant="ghost" size="sm" icon="swap_horiz" onClick={() => onChange(null)}>Đổi</Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Tìm theo tên, SĐT hoặc email…" className="flex-1" />
        <Button variant={creating ? 'outline' : 'secondary'} icon={creating ? 'close' : 'person_add'} onClick={() => setCreating((c) => !c)}>
          {creating ? 'Đóng' : 'Bệnh nhân mới'}
        </Button>
      </div>
      <AnimatePresence initial={false} mode="wait">
        {creating ? (
          <motion.div key="create" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded border border-light-outline-variant bg-light-surface">
              <Field label="Họ tên *"><input className={inputCls} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
              <Field label="Số điện thoại"><input className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="0901234567" /></Field>
              <Field label="Email *"><input type="email" className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
              <Field label="Ngày sinh"><input type="date" max={todayISO()} className={inputCls} value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} /></Field>
              <Field label="Giới tính">
                <select className={inputCls} value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                  <option value="MALE">Nam</option><option value="FEMALE">Nữ</option><option value="OTHER">Khác</option>
                </select>
              </Field>
              <Field label="Dị ứng"><input className={inputCls} value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })} placeholder="VD: Penicillin" /></Field>
              <div className="sm:col-span-2 flex flex-col gap-2">
                <Alert>{err}</Alert>
                <Button icon="save" loading={busy} onClick={create} disabled={!form.fullName || !form.email}>Tạo hồ sơ & chọn</Button>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.ul key="list" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col divide-y divide-light-outline-variant rounded border border-light-outline-variant max-h-60 overflow-y-auto">
            {list.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => onChange(p)} className="w-full text-left px-3 py-2 hover:bg-light-surface-muted flex items-center justify-between gap-2">
                  <span>
                    <span className="font-medium text-light-on-surface">{p.fullName}</span>
                    <span className="text-body-sm text-light-on-surface-variant ml-2">{p.phone || p.email}</span>
                  </span>
                  <Icon name="chevron_right" className="text-[18px] text-light-on-surface-variant" />
                </button>
              </li>
            ))}
            {list.length === 0 && <li className="px-3 py-4 text-center text-body-sm text-light-on-surface-variant">Không tìm thấy bệnh nhân. Bấm “Bệnh nhân mới” để tạo hồ sơ.</li>}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * mode = 'book' (đặt hộ) | 'reschedule' (đổi lịch: appointment bắt buộc)
 */
export function BookingModal({ open, onClose, onDone, mode = 'book', appointment, presetPatient }) {
  const [patient, setPatient] = useState(null);
  const [state, setState] = useState({ specialtyId: '', doctorId: '', date: todayISO(), slot: null });
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!open) return;
    setErr(''); setResult(null); setNote(''); setBusy(false);
    if (mode === 'reschedule' && appointment) {
      setState({
        specialtyId: appointment.specialtyId ? String(appointment.specialtyId) : '',
        doctorId: String(appointment.doctorId),
        date: new Date(appointment.slotStart).toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }),
        slot: null,
      });
    } else {
      setPatient(presetPatient || null);
      setState({ specialtyId: '', doctorId: '', date: todayISO(), slot: null });
    }
  }, [open, mode, appointment, presetPatient]);

  const canSubmit = useMemo(
    () => state.doctorId && state.slot && (mode === 'reschedule' || patient),
    [state, patient, mode],
  );

  const submit = async () => {
    setErr(''); setBusy(true);
    try {
      let res;
      if (mode === 'reschedule') {
        res = await api.post(`/appointments/${appointment.id}/reschedule`, {
          newSlotStart: state.slot,
          newDoctorId: Number(state.doctorId) !== appointment.doctorId ? Number(state.doctorId) : null,
        });
      } else {
        res = await api.post('/appointments', {
          doctorId: Number(state.doctorId),
          slotStart: state.slot,
          symptomNote: note || null,
          patientId: patient.id,
        });
      }
      setResult(res);
      onDone?.(res);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const title = mode === 'reschedule' ? 'Đổi lịch hẹn' : 'Đặt lịch tại quầy';
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      icon={mode === 'reschedule' ? 'event_repeat' : 'calendar_add_on'}
      title={title}
      subtitle={
        mode === 'reschedule' && appointment
          ? `${appointment.bookingCode} · ${appointment.patientName} · hiện tại ${fmtDateTime(appointment.slotStart)}`
          : 'Chọn bệnh nhân, bác sĩ và khung giờ còn trống. Hệ thống chống trùng lịch ở tầng CSDL.'
      }
      footer={
        result ? (
          <Button onClick={onClose} icon="done">Xong</Button>
        ) : (
          <>
            <Button variant="outline" onClick={onClose}>Hủy bỏ</Button>
            <Button onClick={submit} loading={busy} disabled={!canSubmit} icon={mode === 'reschedule' ? 'event_repeat' : 'event_available'}>
              {mode === 'reschedule' ? 'Xác nhận đổi lịch' : 'Xác nhận đặt lịch'}
            </Button>
          </>
        )
      }
    >
      <AnimatePresence mode="wait">
        {result ? (
          <motion.div key="ok" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center gap-3 py-6 text-center">
            <motion.div
              initial={{ scale: 0, rotate: -40 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 14 }}
              className="w-16 h-16 rounded-full bg-success-container text-success flex items-center justify-center"
            >
              <Icon name="check" className="text-[36px]" />
            </motion.div>
            <p className="font-headline text-title-lg text-light-on-surface">{mode === 'reschedule' ? 'Đã đổi lịch thành công' : 'Đặt lịch thành công'}</p>
            <p className="font-mono text-headline-md text-light-primary tracking-wider">{result.bookingCode}</p>
            <p className="text-body-md text-light-on-surface-variant">
              {result.patientName} · {result.doctorName} · {fmtDateTime(result.slotStart)}
            </p>
          </motion.div>
        ) : (
          <motion.div key="form" className="flex flex-col gap-5">
            {mode === 'book' && (
              <section className="flex flex-col gap-2">
                <h3 className="text-label-md uppercase text-light-on-surface-variant">1. Bệnh nhân</h3>
                <PatientPicker value={patient} onChange={setPatient} />
              </section>
            )}
            <section className="flex flex-col gap-2">
              <h3 className="text-label-md uppercase text-light-on-surface-variant">{mode === 'book' ? '2. Bác sĩ & khung giờ' : 'Khung giờ mới'}</h3>
              <DoctorDateSlot state={state} setState={setState} exclude={mode === 'reschedule' ? appointment?.slotStart : undefined} />
            </section>
            {mode === 'book' && (
              <Field label="Ghi chú triệu chứng">
                <textarea rows={2} className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="VD: Đau họng 3 ngày, sốt nhẹ" />
              </Field>
            )}
            <Alert>{err}</Alert>
          </motion.div>
        )}
      </AnimatePresence>
    </Modal>
  );
}
