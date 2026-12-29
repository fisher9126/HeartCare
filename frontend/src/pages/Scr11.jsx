// SCR-11 Danh mục Phòng khám (ADMIN): CRUD Chuyên khoa, Bác sĩ, Thuốc + quản lý vô hiệu hóa mềm bệnh án.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { StaffLayout } from '../components/StaffSidebar';
import { Alert, Button, Card, ConfirmDialog, EmptyState, Field, Icon, Menu, Modal, PageHeader, Pill, SearchInput, Skeleton, Tabs, UnsavedBadge, inputCls } from '../components/ui';
import { api } from '../lib/api';
import { toast } from '../lib/fx';
import { fmtDate, fmtDateTime } from '../lib/format';
import { useTab } from '../lib/useTab';

const GRADIENTS = [
  'linear-gradient(135deg,#fecdd3,#fb7185)', 'linear-gradient(135deg,#bae6fd,#0284c7)', 'linear-gradient(135deg,#99f6e4,#0d9488)',
  'linear-gradient(135deg,#fde68a,#f59e0b)', 'linear-gradient(135deg,#c7d2fe,#6366f1)', 'linear-gradient(135deg,#bbf7d0,#16a34a)',
];
const SPEC_ICON = { CARDIOLOGY: 'cardiology', GENERAL: 'stethoscope', ENT: 'hearing', DERMATOLOGY: 'dermatology', NEURO: 'neurology', PEDIATRICS: 'child_care', OPHTHALMOLOGY: 'visibility', DENTAL: 'dentistry' };

function useCrud(path, includeInactive) {
  const [list, setList] = useState(null);
  const load = useCallback(() => {
    api.get(`${path}?includeInactive=${includeInactive}`).then(setList).catch(() => setList([]));
  }, [path, includeInactive]);
  useEffect(load, [load]);
  return [list, load];
}

function InactiveToggle({ value, onChange }) {
  return (
    <label className="inline-flex items-center gap-2 text-body-sm text-light-on-surface-variant cursor-pointer select-none">
      <span className={`relative w-9 h-5 rounded-full transition-colors ${value ? 'bg-light-primary' : 'bg-light-outline'}`}>
        <motion.span layout className="absolute top-0.5 w-4 h-4 rounded-full bg-white shadow" style={{ left: value ? 18 : 2 }} transition={{ type: 'spring', stiffness: 600, damping: 30 }} />
      </span>
      <input type="checkbox" className="sr-only" checked={value} onChange={(e) => onChange(e.target.checked)} />
      Hiện cả mục đã vô hiệu hóa
    </label>
  );
}

function FormModal({ open, onClose, title, icon, subtitle, initial, fields, onSubmit }) {
  const [form, setForm] = useState(initial);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setForm(initial); setErr(''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async () => {
    setErr(''); setBusy(true);
    try { await onSubmit(form); onClose(); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title={title} icon={icon} subtitle={subtitle} size={fields.length > 6 ? 'lg' : 'md'}
      footer={<><UnsavedBadge show={JSON.stringify(form) !== JSON.stringify(initial)} /><div className="flex-1" /><Button variant="outline" onClick={onClose}>Hủy bỏ</Button><Button icon="save" loading={busy} onClick={submit}>Lưu</Button></>}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {fields.map((f) => (
          <Field key={f.key} label={f.label} hint={f.hint} className={f.wide ? 'sm:col-span-2' : ''}>
            {f.type === 'select' ? (
              <select className={inputCls} value={form[f.key] ?? ''} disabled={f.disabled} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}>
                {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            ) : f.type === 'textarea' ? (
              <textarea rows={3} className={inputCls} value={form[f.key] ?? ''} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
            ) : (
              <input type={f.type || 'text'} className={`${inputCls} ${f.mono ? 'font-mono' : ''}`} value={form[f.key] ?? ''} disabled={f.disabled} placeholder={f.placeholder}
                onChange={(e) => setForm({ ...form, [f.key]: f.upper ? e.target.value.toUpperCase() : e.target.value })} />
            )}
          </Field>
        ))}
      </div>
      <div className="mt-3"><Alert>{err}</Alert></div>
    </Modal>
  );
}

/* ============================== Chuyên khoa ============================== */
function SpecialtiesTab() {
  const [inactive, setInactive] = useState(false);
  const [list, load] = useCrud('/specialties', inactive);
  const [edit, setEdit] = useState(undefined);
  const [del, setDel] = useState(null);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <InactiveToggle value={inactive} onChange={setInactive} />
        <Button icon="add" onClick={() => setEdit(null)}>Thêm chuyên khoa</Button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
        {list === null && [0, 1, 2].map((i) => <Skeleton key={i} className="h-52" />)}
        <AnimatePresence>
          {list?.map((s, i) => (
            <motion.article key={s.id} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0, transition: { delay: i * 0.05 } }} exit={{ opacity: 0, scale: 0.95 }}
              className={`hc-tile bg-light-surface-card border border-light-outline-variant rounded-lg overflow-hidden flex flex-col ${!s.active ? 'opacity-60 grayscale' : ''}`}>
              <div className="h-28 overflow-hidden relative">
                <div className="hc-tile-media absolute inset-0 flex items-center justify-center" style={{ background: GRADIENTS[s.id % GRADIENTS.length] }}>
                  <Icon name={SPEC_ICON[s.code] || 'medical_services'} className="text-white/90 drop-shadow" style={{ fontSize: 52 }} />
                </div>
              </div>
              <div className="p-4 flex flex-col gap-2 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-label-sm text-light-on-surface-variant">{s.code}</span>
                  <span className="flex items-center gap-1">
                    {s.active ? <Pill className="bg-success-container text-on-success-container">Hoạt động</Pill> : <Pill>Đã vô hiệu</Pill>}
                    <Menu items={[
                      { icon: 'edit', label: 'Sửa chuyên khoa', onClick: () => setEdit(s) },
                      s.active
                        ? { icon: 'block', label: 'Vô hiệu hóa', danger: true, onClick: () => setDel(s) }
                        : { icon: 'restore', label: 'Khôi phục', onClick: async () => { await api.patch(`/specialties/${s.id}/restore`); toast('Đã khôi phục chuyên khoa'); load(); } },
                    ]} />
                  </span>
                </div>
                <h3 className="font-headline text-title-lg text-light-on-surface">{s.name}</h3>
                <p className="text-body-sm text-light-on-surface-variant line-clamp-2 flex-1">{s.description || 'Chưa có mô tả.'}</p>
                <p className="text-body-sm text-light-on-surface-variant flex items-center gap-1"><Icon name="groups" className="text-[16px]" />{s.doctorCount} bác sĩ</p>
              </div>
            </motion.article>
          ))}
        </AnimatePresence>
      </div>
      <FormModal
        open={edit !== undefined}
        onClose={() => setEdit(undefined)}
        icon="category"
        title={edit ? 'Sửa chuyên khoa' : 'Thêm chuyên khoa'}
        initial={edit ? { code: edit.code, name: edit.name, description: edit.description || '' } : { code: '', name: '', description: '' }}
        fields={[
          { key: 'code', label: 'Mã chuyên khoa *', placeholder: 'NEUROLOGY', mono: true, upper: true, hint: 'AI gợi ý chuyên khoa dùng mã này' },
          { key: 'name', label: 'Tên chuyên khoa *', placeholder: 'Thần kinh' },
          { key: 'description', label: 'Mô tả', type: 'textarea', wide: true },
        ]}
        onSubmit={async (f) => {
          if (edit) await api.put(`/specialties/${edit.id}`, f); else await api.post('/specialties', f);
          toast(edit ? 'Đã cập nhật chuyên khoa' : 'Đã thêm chuyên khoa'); load();
        }}
      />
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} danger title="Vô hiệu hóa chuyên khoa"
        message={del && `Ẩn chuyên khoa “${del.name}” khỏi trang đặt lịch và AI gợi ý. Dữ liệu lịch sử vẫn được giữ nguyên.`}
        confirmLabel="Vô hiệu hóa" onConfirm={async () => { await api.del(`/specialties/${del.id}`); toast('Đã vô hiệu hóa', 'block'); load(); }} />
    </div>
  );
}

/* ============================== Bác sĩ ============================== */
function DoctorsTab() {
  const [inactive, setInactive] = useState(false);
  const [list, load] = useCrud('/doctors', inactive);
  const [specialties, setSpecialties] = useState([]);
  const [filter, setFilter] = useState('');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(undefined);
  const [del, setDel] = useState(null);
  useEffect(() => { api.get('/specialties').then(setSpecialties).catch(() => {}); }, []);
  const shown = useMemo(() => (list || []).filter((d) => (!filter || String(d.specialtyId) === filter) && (!q || d.fullName.toLowerCase().includes(q.toLowerCase()) || d.email.includes(q.toLowerCase()))), [list, filter, q]);
  const specOptions = specialties.map((s) => [String(s.id), s.name]);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <select className={`${inputCls} !w-auto`} value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">Mọi chuyên khoa</option>{specOptions.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <SearchInput value={q} onChange={setQ} placeholder="Tên hoặc email bác sĩ…" className="flex-1 min-w-[200px]" />
        <InactiveToggle value={inactive} onChange={setInactive} />
        <Button icon="person_add" onClick={() => setEdit(null)}>Thêm bác sĩ</Button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {list === null && [0, 1, 2].map((i) => <Skeleton key={i} className="h-56" />)}
        <AnimatePresence>
          {shown.map((d, i) => (
            <motion.article key={d.id} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0, transition: { delay: i * 0.05 } }} exit={{ opacity: 0 }}
              className={`hc-tile bg-light-surface-card border border-light-outline-variant rounded-lg p-5 flex flex-col gap-3 ${!d.active ? 'opacity-60' : ''}`}>
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-full flex items-center justify-center text-white font-headline text-title-lg shrink-0" style={{ background: GRADIENTS[d.specialtyId % GRADIENTS.length] }}>
                  {d.fullName.split(' ').slice(-1)[0][0]}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-headline text-title-md text-light-on-surface truncate">{d.fullName}</h3>
                  <p className="text-body-sm text-light-on-surface-variant truncate">{d.email}</p>
                </div>
                <Menu items={[
                  { icon: 'edit', label: 'Sửa hồ sơ', onClick: () => setEdit(d) },
                  { icon: 'calendar_month', label: 'Lịch làm việc', onClick: () => { window.location.hash = '#/lich-bac-si?tab=schedules'; } },
                  { divider: true },
                  d.active
                    ? { icon: 'block', label: 'Vô hiệu hóa', danger: true, onClick: () => setDel(d) }
                    : { icon: 'restore', label: 'Khôi phục', onClick: async () => { await api.patch(`/doctors/${d.id}/restore`); toast('Đã khôi phục bác sĩ'); load(); } },
                ]} />
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Pill className="bg-light-primary-container text-light-on-primary-container">{d.specialtyName}</Pill>
                {d.degree && <Pill>{d.degree}</Pill>}
                <Pill>{d.experienceYears} năm KN</Pill>
                <Pill><Icon name="timer" className="text-[13px]" />{d.slotDurationMinutes} phút/ca</Pill>
                {!d.active && <Pill className="bg-light-error-container text-light-on-error-container">Đã vô hiệu</Pill>}
              </div>
              <p className="text-body-sm text-light-on-surface-variant line-clamp-2">{d.bio || 'Chưa có giới thiệu.'}</p>
            </motion.article>
          ))}
        </AnimatePresence>
      </div>
      {list && shown.length === 0 && <Card><EmptyState icon="person_off" title="Không có bác sĩ phù hợp" /></Card>}
      <FormModal
        open={edit !== undefined}
        onClose={() => setEdit(undefined)}
        icon="stethoscope"
        title={edit ? `Sửa hồ sơ: ${edit.fullName}` : 'Thêm bác sĩ'}
        subtitle={edit ? edit.email : 'Tạo đồng thời tài khoản đăng nhập vai trò Bác sĩ.'}
        initial={edit
          ? { fullName: edit.fullName, phone: edit.phone || '', specialtyId: String(edit.specialtyId), degree: edit.degree || '', experienceYears: edit.experienceYears, slotDurationMinutes: String(edit.slotDurationMinutes), bio: edit.bio || '' }
          : { fullName: '', email: '', phone: '', password: '', specialtyId: specOptions[0]?.[0] || '', degree: '', experienceYears: 0, slotDurationMinutes: '30', bio: '' }}
        fields={[
          { key: 'fullName', label: 'Họ tên (kèm học hàm) *', placeholder: 'BS.CKI Nguyễn Văn A', wide: true },
          ...(edit ? [] : [{ key: 'email', label: 'Email đăng nhập *', type: 'email' }, { key: 'password', label: 'Mật khẩu tạm *', mono: true, hint: '≥ 8 ký tự, có chữ và số' }]),
          { key: 'phone', label: 'Số điện thoại' },
          { key: 'specialtyId', label: 'Chuyên khoa *', type: 'select', options: specOptions },
          { key: 'degree', label: 'Học vị', placeholder: 'Thạc sĩ, BSCKI…' },
          { key: 'experienceYears', label: 'Số năm kinh nghiệm', type: 'number' },
          { key: 'slotDurationMinutes', label: 'Thời lượng mỗi ca khám', type: 'select', options: [15, 20, 30, 45, 60].map((m) => [String(m), `${m} phút`]) },
          { key: 'bio', label: 'Giới thiệu', type: 'textarea', wide: true },
        ]}
        onSubmit={async (f) => {
          const body = { ...f, specialtyId: Number(f.specialtyId), experienceYears: Number(f.experienceYears) || 0, slotDurationMinutes: Number(f.slotDurationMinutes), phone: f.phone || null };
          if (edit) await api.put(`/doctors/${edit.id}`, body); else await api.post('/doctors', body);
          toast(edit ? 'Đã cập nhật bác sĩ' : 'Đã thêm bác sĩ. Hãy cấu hình lịch làm việc.'); load();
        }}
      />
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} danger title="Vô hiệu hóa bác sĩ"
        message={del && `${del.fullName} sẽ không nhận lịch mới và không đăng nhập được. Nếu bác sĩ còn lịch hẹn sắp tới, hệ thống sẽ từ chối.`}
        confirmLabel="Vô hiệu hóa" onConfirm={async () => { await api.del(`/doctors/${del.id}`); toast('Đã vô hiệu hóa bác sĩ', 'block'); load(); }} />
    </div>
  );
}

/* ============================== Thuốc ============================== */
function MedicinesTab() {
  const [inactive, setInactive] = useState(false);
  const [list, load] = useCrud('/medicines', inactive);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(undefined);
  const [del, setDel] = useState(null);
  const shown = (list || []).filter((m) => !q || m.name.toLowerCase().includes(q.toLowerCase()) || m.code.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={q} onChange={setQ} placeholder="Tên hoặc mã thuốc…" className="flex-1 min-w-[200px]" />
        <InactiveToggle value={inactive} onChange={setInactive} />
        <Button icon="add" onClick={() => setEdit(null)}>Thêm thuốc</Button>
      </div>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-body-md">
            <thead className="bg-light-surface-muted border-b border-light-outline-variant text-label-md text-light-on-surface-variant uppercase">
              <tr><th className="px-4 py-3">Mã</th><th className="px-4 py-3">Tên thuốc</th><th className="px-4 py-3">Đơn vị</th><th className="px-4 py-3">Liều mặc định</th><th className="px-4 py-3">Trạng thái</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {list === null && <tr><td colSpan={6} className="px-4 py-3"><Skeleton className="h-6" /></td></tr>}
              {shown.map((m) => (
                <tr key={m.id} className={!m.active ? 'opacity-55' : ''}>
                  <td className="px-4 py-3 font-mono text-mono-sm text-light-primary">{m.code}</td>
                  <td className="px-4 py-3 font-medium text-light-on-surface"><span className="inline-flex items-center gap-2"><Icon name="medication" className="text-[18px] text-light-secondary" />{m.name}</span></td>
                  <td className="px-4 py-3">{m.unit}</td>
                  <td className="px-4 py-3 text-body-sm text-light-on-surface-variant">{m.defaultDosage || '—'}</td>
                  <td className="px-4 py-3">{m.active ? <Pill className="bg-success-container text-on-success-container">Đang dùng</Pill> : <Pill>Ngừng</Pill>}</td>
                  <td className="px-4 py-3 text-right">
                    <Menu items={[
                      { icon: 'edit', label: 'Sửa', onClick: () => setEdit(m) },
                      m.active
                        ? { icon: 'block', label: 'Ngừng sử dụng', danger: true, onClick: () => setDel(m) }
                        : { icon: 'restore', label: 'Khôi phục', onClick: async () => { await api.patch(`/medicines/${m.id}/restore`); toast('Đã khôi phục thuốc'); load(); } },
                    ]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {list && shown.length === 0 && <EmptyState icon="medication" title="Không có thuốc phù hợp" />}
        </div>
      </Card>
      <FormModal
        open={edit !== undefined}
        onClose={() => setEdit(undefined)}
        icon="medication"
        title={edit ? 'Sửa thuốc' : 'Thêm thuốc vào danh mục'}
        subtitle="Đơn thuốc cũ lưu tên thuốc tại thời điểm kê nên không bị ảnh hưởng khi sửa danh mục."
        initial={edit ? { code: edit.code, name: edit.name, unit: edit.unit, defaultDosage: edit.defaultDosage || '' } : { code: 'MED-', name: '', unit: 'Viên', defaultDosage: '' }}
        fields={[
          { key: 'code', label: 'Mã thuốc *', mono: true, upper: true },
          { key: 'name', label: 'Tên thuốc (kèm hàm lượng) *', placeholder: 'Paracetamol 500mg' },
          { key: 'unit', label: 'Đơn vị *', type: 'select', options: ['Viên', 'Gói', 'Chai', 'Ống', 'Tuýp', 'Lọ'].map((u) => [u, u]) },
          { key: 'defaultDosage', label: 'Liều mặc định', placeholder: '1 viên x 2 lần/ngày' },
        ]}
        onSubmit={async (f) => {
          if (edit) await api.put(`/medicines/${edit.id}`, f); else await api.post('/medicines', f);
          toast(edit ? 'Đã cập nhật thuốc' : 'Đã thêm thuốc'); load();
        }}
      />
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} danger title="Ngừng sử dụng thuốc" message={del && `Ẩn “${del.name}” khỏi danh mục kê đơn. Đơn thuốc cũ vẫn giữ nguyên.`}
        confirmLabel="Ngừng sử dụng" onConfirm={async () => { await api.del(`/medicines/${del.id}`); toast('Đã ngừng sử dụng thuốc', 'block'); load(); }} />
    </div>
  );
}

/* ============================== Bệnh án ============================== */
function RecordsTab() {
  const [list, setList] = useState(null);
  const [q, setQ] = useState('');
  const [onlyDeleted, setOnlyDeleted] = useState(false);
  const [view, setView] = useState(null);
  const [del, setDel] = useState(null);
  const load = useCallback(() => { api.get(`/medical-records/admin?keyword=${encodeURIComponent(q)}`).then(setList).catch(() => setList([])); }, [q]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  const shown = (list || []).filter((r) => !onlyDeleted || r.deleted);
  return (
    <div className="flex flex-col gap-4">
      <Alert kind="info">Bệnh án không bao giờ bị xóa cứng. Quản trị viên chỉ vô hiệu hóa mềm hồ sơ nhập nhầm (bắt buộc ghi lý do) và có thể khôi phục.</Alert>
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={q} onChange={setQ} placeholder="Bệnh nhân, bác sĩ, mã lịch hoặc chẩn đoán…" className="flex-1 min-w-[220px]" />
        <label className="flex items-center gap-2 text-body-sm"><input type="checkbox" className="rounded" checked={onlyDeleted} onChange={(e) => setOnlyDeleted(e.target.checked)} />Chỉ hiện bệnh án đã vô hiệu</label>
      </div>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-body-md">
            <thead className="bg-light-surface-muted border-b border-light-outline-variant text-label-md text-light-on-surface-variant uppercase">
              <tr><th className="px-4 py-3">Ngày khám</th><th className="px-4 py-3">Bệnh nhân</th><th className="px-4 py-3">Bác sĩ</th><th className="px-4 py-3">Chẩn đoán</th><th className="px-4 py-3">Trạng thái</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {list === null && <tr><td colSpan={6} className="px-4 py-3"><Skeleton className="h-6" /></td></tr>}
              {shown.map((r) => (
                <tr key={r.id} className={r.deleted ? 'bg-light-error-container/30' : ''}>
                  <td className="px-4 py-3 text-body-sm"><p>{fmtDate(r.createdAt)}</p><p className="font-mono text-light-on-surface-variant">{r.bookingCode}</p></td>
                  <td className="px-4 py-3 font-medium text-light-on-surface">{r.patientName}</td>
                  <td className="px-4 py-3 text-body-sm"><p>{r.doctorName}</p><p className="text-light-on-surface-variant">{r.specialtyName}</p></td>
                  <td className="px-4 py-3 max-w-[240px]">{r.diagnosis}</td>
                  <td className="px-4 py-3">
                    {r.deleted
                      ? <span title={r.deletedReason}><Pill className="bg-light-error-container text-light-on-error-container">Đã vô hiệu</Pill><p className="text-body-sm text-light-on-surface-variant mt-1 max-w-[180px] truncate">{r.deletedReason}</p></span>
                      : <Pill className="bg-success-container text-on-success-container">Hiệu lực</Pill>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Menu items={[
                      { icon: 'visibility', label: 'Xem chi tiết', onClick: () => setView(r) },
                      r.deleted
                        ? { icon: 'restore', label: 'Khôi phục', onClick: async () => { await api.patch(`/medical-records/${r.id}/restore`); toast('Đã khôi phục bệnh án'); load(); } }
                        : { icon: 'block', label: 'Vô hiệu hóa (nhập nhầm)', danger: true, onClick: () => setDel(r) },
                    ]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {list && shown.length === 0 && <EmptyState icon="description" title="Không có bệnh án phù hợp" />}
        </div>
      </Card>
      <Modal open={!!view} onClose={() => setView(null)} icon="description" size="lg" title={view && `Bệnh án ${view.bookingCode}`} subtitle={view && `${view.patientName} · ${view.doctorName} · ${fmtDateTime(view.createdAt)}`}>
        {view && (
          <div className="flex flex-col gap-3 text-body-md">
            {view.deleted && <Alert>Đã vô hiệu hóa lúc {fmtDateTime(view.deletedAt)} — Lý do: {view.deletedReason}</Alert>}
            <p><strong>Triệu chứng:</strong> {view.symptoms || '—'}</p>
            <p><strong>Chẩn đoán:</strong> {view.diagnosis}</p>
            <p><strong>Ghi chú:</strong> {view.clinicalNotes || '—'}</p>
            <p><strong>Tái khám:</strong> {view.followUpDate ? fmtDate(view.followUpDate) : '—'}</p>
            <table className="w-full text-body-sm border border-light-outline-variant rounded">
              <thead className="bg-light-surface-muted"><tr><th className="p-2 text-left">Thuốc</th><th className="p-2 text-left">Liều</th><th className="p-2 text-left">Tần suất</th><th className="p-2 text-left">Ngày</th></tr></thead>
              <tbody>{view.prescriptionItems.map((i) => <tr key={i.id} className="border-t border-light-outline-variant"><td className="p-2">{i.medicineName}</td><td className="p-2">{i.dosage}</td><td className="p-2">{i.frequency}</td><td className="p-2">{i.durationDays}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </Modal>
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} danger title="Vô hiệu hóa bệnh án" reason reasonMin={5} reasonLabel="Lý do vô hiệu hóa"
        message={del && `Bệnh án ${del.bookingCode} của ${del.patientName} sẽ bị ẩn khỏi bệnh nhân và bác sĩ. Thao tác được ghi vào nhật ký hệ thống.`}
        confirmLabel="Vô hiệu hóa" onConfirm={async (reason) => { await api.del(`/medical-records/${del.id}?reason=${encodeURIComponent(reason)}`); toast('Đã vô hiệu hóa bệnh án', 'block'); load(); }} />
    </div>
  );
}

export default function Scr11() {
  const [tab, setTab] = useTab('specialties');
  return (
    <StaffLayout subtitle="Admin Workspace">
      <PageHeader crumbs={['Quản trị', 'Danh mục phòng khám']} title="Danh mục phòng khám" description="Chuyên khoa, bác sĩ, thuốc và bệnh án. Mọi thao tác xóa đều là vô hiệu hóa mềm để bảo toàn lịch sử khám (BR-05)." />
      <Tabs value={tab} onChange={setTab} tabs={[
        { value: 'specialties', label: 'Chuyên khoa', icon: 'category' },
        { value: 'doctors', label: 'Bác sĩ', icon: 'stethoscope' },
        { value: 'medicines', label: 'Danh mục thuốc', icon: 'medication' },
        { value: 'records', label: 'Bệnh án', icon: 'description' },
      ]} />
      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          {tab === 'specialties' && <SpecialtiesTab />}
          {tab === 'doctors' && <DoctorsTab />}
          {tab === 'medicines' && <MedicinesTab />}
          {tab === 'records' && <RecordsTab />}
        </motion.div>
      </AnimatePresence>
    </StaffLayout>
  );
}
