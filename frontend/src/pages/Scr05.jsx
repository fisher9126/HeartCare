// SCR-05 Hồ sơ sức khỏe & Lịch sử khám — HeartCare AI — nối API Backend
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { PatientHeader } from '../components/PatientHeader';
import { printPrescription } from '../lib/print';
import { Alert, Button, Field, Icon, inputCls } from '../components/ui';
import { AnimatePresence, motion } from 'framer-motion';

function ChangePassword() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const strength = (() => {
    const p = form.newPassword;
    let s = 0;
    if (p.length >= 8) s++;
    if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++;
    if (/\d/.test(p)) s++;
    if (/[^A-Za-z0-9]/.test(p)) s++;
    return s;
  })();
  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setMsg('');
    if (form.newPassword !== form.confirm) { setErr('Mật khẩu nhập lại không khớp.'); return; }
    setBusy(true);
    try {
      await api.put('/users/me/password', { currentPassword: form.currentPassword, newPassword: form.newPassword });
      setMsg('Đổi mật khẩu thành công.');
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  return (
    <section className="bg-light-surface-card border border-light-outline-variant rounded-lg p-6 shadow-sm flex flex-col gap-3">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex items-center justify-between gap-2 text-left">
        <span className="flex items-center gap-2 font-headline text-title-md text-light-on-surface"><Icon name="lock" />Bảo mật tài khoản</span>
        <motion.span animate={{ rotate: open ? 180 : 0 }}><Icon name="expand_more" /></motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.form onSubmit={submit} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden flex flex-col gap-3">
            <Field label="Mật khẩu hiện tại"><input type="password" required autoComplete="current-password" className={inputCls} value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} /></Field>
            <Field label="Mật khẩu mới" hint="Tối thiểu 8 ký tự, gồm cả chữ và số.">
              <input type="password" required autoComplete="new-password" className={inputCls} value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} />
            </Field>
            <div className="flex gap-1">
              {[0, 1, 2, 3].map((i) => (
                <motion.span key={i} className="h-1.5 flex-1 rounded-full" animate={{ backgroundColor: i < strength ? ['#ef4444', '#f59e0b', '#22c55e', '#16a34a'][strength - 1] : 'rgb(var(--hc-light-surface-muted))' }} />
              ))}
            </div>
            <Field label="Nhập lại mật khẩu mới"><input type="password" required autoComplete="new-password" className={inputCls} value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} /></Field>
            <Alert>{err}</Alert>
            <Alert kind="success">{msg}</Alert>
            <Button type="submit" icon="key" loading={busy}>Đổi mật khẩu</Button>
          </motion.form>
        )}
      </AnimatePresence>
    </section>
  );
}

export default function Scr05() {
  const [profile, setProfile] = useState(null);
  const [records, setRecords] = useState([]);
  const [bloodType, setBloodType] = useState('O+');
  const [gender, setGender] = useState('MALE');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [allergies, setAllergies] = useState('');
  const [medicalHistory, setMedicalHistory] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/patients/me').then((p) => {
      setProfile(p);
      setBloodType(p.bloodType || 'O+');
      setGender(p.gender || 'MALE');
      setDateOfBirth(p.dateOfBirth || '');
      setEmergencyContact(p.emergencyContact || '');
      setAllergies(p.allergies || '');
      setMedicalHistory(p.medicalHistory || '');
    }).catch(() => {});

    api.get('/medical-records/my').then(setRecords).catch(() => {});
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setMsg('');
    setError('');
    try {
      await api.put('/patients/me', {
        dateOfBirth: dateOfBirth || null,
        gender,
        bloodType,
        allergies,
        medicalHistory,
        emergencyContact,
      });
      setMsg('Đã đồng bộ cập nhật hồ sơ sức khỏe.');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <>
      <div className="min-h-[1024px] flex flex-col" data-stitch-vh="min-h-[1024px]===min-h-screen">
        <PatientHeader />

        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="font-headline text-headline-lg text-light-on-surface">Hồ sơ sức khỏe &amp; Lịch sử khám</h1>
              <p className="text-body-md text-light-on-surface-variant">Cập nhật nhóm máu, dị ứng, tiền sử bệnh và xem lại đơn thuốc từ các lần khám trước.</p>
            </div>
            <span className="font-mono text-mono-md text-light-on-surface-variant tabular-nums">
              Mã BN: {profile ? `BN-${String(profile.id).padStart(5, '0')}` : '—'}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 flex flex-col gap-6">
            <section className="bg-light-surface-card border border-light-outline-variant rounded-lg p-6 shadow-sm flex flex-col gap-5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-light-outline-variant">
                <h2 className="font-headline text-title-lg text-light-on-surface">Thông tin y tế cá nhân</h2>
                <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container text-label-md">Đã đồng bộ</span>
              </div>

              {msg && <div className="p-3 rounded bg-success-container text-body-sm text-on-success-container">{msg}</div>}
              {error && <div className="p-3 rounded bg-light-error-container text-body-sm text-light-on-error-container">{error}</div>}

              <form className="flex flex-col gap-4" onSubmit={handleSave}>
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-label-md text-light-on-surface">Nhóm máu</span>
                    <select value={bloodType} onChange={(e) => setBloodType(e.target.value)} className="w-full rounded border-light-outline-variant bg-light-surface-card text-body-md text-light-on-surface font-mono">
                      <option value="O+">O+</option>
                      <option value="A+">A+</option>
                      <option value="B+">B+</option>
                      <option value="AB+">AB+</option>
                      <option value="O-">O-</option>
                      <option value="A-">A-</option>
                      <option value="B-">B-</option>
                      <option value="AB-">AB-</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-label-md text-light-on-surface">Giới tính</span>
                    <select value={gender} onChange={(e) => setGender(e.target.value)} className="w-full rounded border-light-outline-variant bg-light-surface-card text-body-md text-light-on-surface">
                      <option value="MALE">Nam</option>
                      <option value="FEMALE">Nữ</option>
                      <option value="OTHER">Khác</option>
                    </select>
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-label-md text-light-on-surface">Ngày sinh</span>
                    <input type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className="w-full rounded border-light-outline-variant bg-light-surface-card text-body-md font-mono" />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-label-md text-light-on-surface">Liên hệ khẩn cấp</span>
                    <input type="text" value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} placeholder="SĐT người thân" className="w-full rounded border-light-outline-variant bg-light-surface-card text-body-md" />
                  </label>
                </div>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-light-error flex items-center gap-1">
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">warning</span>
                    Dị ứng thuốc / Thực phẩm
                  </span>
                  <textarea rows={2} value={allergies} onChange={(e) => setAllergies(e.target.value)} className="w-full rounded border-light-error bg-light-error-container text-body-md text-light-on-error-container" />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-light-on-surface">Tiền sử bệnh lý nền</span>
                  <textarea rows={3} value={medicalHistory} onChange={(e) => setMedicalHistory(e.target.value)} className="w-full rounded border-light-outline-variant bg-light-surface text-body-md text-light-on-surface" />
                </label>
                <button type="submit" className="w-full py-2.5 px-5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-brand-blue transition-colors">
                  Lưu cập nhật hồ sơ
                </button>
              </form>
            </section>
            <ChangePassword />
            </div>

            <section className="lg:col-span-7 flex flex-col gap-4">
              <h2 className="font-headline text-title-lg text-light-on-surface">Lịch sử khám &amp; Đơn thuốc ({records.length})</h2>
              {records.length === 0 ? (
                <div className="bg-light-surface-card border border-light-outline-variant rounded-lg p-8 text-center text-body-md text-light-on-surface-variant">
                  Chưa có hồ sơ khám bệnh nào.
                </div>
              ) : (
                records.map((r) => (
                  <article key={r.id} className="bg-light-surface-card border border-light-outline-variant rounded-lg p-6 flex flex-col gap-4 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-light-outline-variant">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-mono-sm text-light-primary tabular-nums">Bệnh án #{r.id}</span>
                          <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container text-label-md">COMPLETED</span>
                        </div>
                        <h3 className="font-headline text-title-md text-light-on-surface mt-1">{r.diagnosis}</h3>
                        <p className="text-body-sm text-light-on-surface-variant">{r.doctorName}</p>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                          {new Date(r.createdAt).toLocaleDateString('vi-VN')}
                        </span>
                        {r.prescriptionItems?.length > 0 && (
                          <Button size="sm" variant="outline" icon="print" onClick={() => printPrescription(r, profile)}>In đơn thuốc</Button>
                        )}
                      </div>
                    </div>
                    {r.followUpDate && (
                      <p className={`text-body-sm flex items-center gap-1.5 ${r.followUpDate >= new Date().toLocaleDateString('en-CA') ? 'text-light-primary font-medium' : 'text-light-on-surface-variant'}`}>
                        <Icon name="event_repeat" className="text-[18px]" />Hẹn tái khám: {new Date(r.followUpDate + 'T00:00:00').toLocaleDateString('vi-VN')}
                        {r.followUpDate >= new Date().toLocaleDateString('en-CA') && <a href={`#/dat-lich?specialtyId=&doctorId=${r.doctorId}`} className="underline ml-1">Đặt lịch tái khám</a>}
                      </p>
                    )}
                    {r.symptoms && <p className="text-body-sm text-light-on-surface-variant">Triệu chứng: {r.symptoms}</p>}
                    {r.clinicalNotes && <p className="text-body-sm text-light-on-surface bg-light-surface p-3 rounded">{r.clinicalNotes}</p>}
                    {r.prescriptionItems?.length > 0 && (
                      <div className="flex flex-col gap-2">
                        <span className="text-label-md text-light-secondary">Đơn thuốc đã kê:</span>
                        {r.prescriptionItems.map((m, idx) => (
                          <div key={m.id || idx} className="px-3 py-2 rounded bg-light-surface border border-light-outline-variant flex flex-wrap justify-between gap-2 text-body-sm">
                            <span className="font-semibold">{m.medicineName}</span>
                            <span className="font-mono text-mono-sm tabular-nums text-light-on-surface-variant">
                              {m.dosage} • {m.frequency} • {m.durationDays} ngày
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                ))
              )}
            </section>
          </div>
        </main>
      </div>
    </>
  );
}
