// SCR-10 Quản trị Nhân sự & Hệ thống: quản lý tài khoản (tạo/sửa/khóa/đặt lại mật khẩu) + nhật ký hệ thống.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { StaffLayout } from '../components/StaffSidebar';
import { Alert, Button, Card, ConfirmDialog, EmptyState, Field, Icon, Menu, Modal, PageHeader, Pill, SearchInput, Segmented, Skeleton, Tabs, UnsavedBadge, inputCls } from '../components/ui';
import { api } from '../lib/api';
import { toast } from '../lib/fx';
import { ROLE_LABEL, fmtDate, fmtDateTime, timeAgo } from '../lib/format';
import { useTab } from '../lib/useTab';
import { useAuth } from '../context/AuthContext';

const ROLE_CLS = {
  ADMIN: 'bg-light-primary-container text-light-on-primary-container',
  DOCTOR: 'bg-light-secondary-container text-light-on-secondary-container',
  RECEPTIONIST: 'bg-warning-container text-on-warning-container',
  PATIENT: 'bg-light-surface-muted text-light-on-surface-variant',
};

const genPassword = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `${s}${Math.floor(1000 + Math.random() * 9000)}`;
};

function UserForm({ open, onClose, user, onSaved }) {
  const blank = { email: '', phone: '', fullName: '', password: '', role: 'RECEPTIONIST' };
  const [form, setForm] = useState(blank);
  const [init, setInit] = useState(blank);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    const f = user ? { email: user.email, phone: user.phone || '', fullName: user.fullName, password: '', role: user.role } : { ...blank, password: genPassword() };
    setForm(f); setInit(f); setErr('');
  }, [open, user]); // eslint-disable-line react-hooks/exhaustive-deps
  const staffRole = !user || user.role === 'ADMIN' || user.role === 'RECEPTIONIST';
  const save = async () => {
    setErr(''); setBusy(true);
    try {
      const saved = user
        ? await api.put(`/users/${user.id}`, { fullName: form.fullName, phone: form.phone || null, role: form.role })
        : await api.post('/users', { ...form, phone: form.phone || null });
      toast(user ? 'Đã cập nhật tài khoản' : `Đã tạo tài khoản ${saved.email}`);
      onSaved(); onClose();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} icon={user ? 'manage_accounts' : 'person_add'} title={user ? 'Sửa tài khoản' : 'Tạo tài khoản nhân sự'}
      subtitle={user ? user.email : 'Tài khoản Lễ tân / Quản trị viên. Bác sĩ được tạo tại Danh mục › Bác sĩ (cần gắn chuyên khoa).'}
      footer={<><UnsavedBadge show={JSON.stringify(form) !== JSON.stringify(init)} /><div className="flex-1" /><Button variant="outline" onClick={onClose}>Hủy bỏ</Button><Button icon="save" loading={busy} onClick={save}>Lưu</Button></>}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Họ và tên *" className="sm:col-span-2"><input className={inputCls} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
        <Field label="Email *"><input type="email" disabled={!!user} className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Số điện thoại"><input className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
        <Field label="Vai trò" hint={!staffRole ? 'Không đổi được vai trò của Bác sĩ/Bệnh nhân.' : undefined}>
          <select className={inputCls} value={form.role} disabled={!staffRole} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            {(staffRole ? ['RECEPTIONIST', 'ADMIN'] : [form.role]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select>
        </Field>
        {!user && (
          <Field label="Mật khẩu tạm" hint="Tối thiểu 8 ký tự, có chữ và số. Gửi cho nhân sự qua kênh an toàn.">
            <div className="flex gap-2">
              <input className={`${inputCls} font-mono`} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <Button variant="outline" icon="casino" onClick={() => setForm({ ...form, password: genPassword() })} aria-label="Tạo mật khẩu ngẫu nhiên" />
            </div>
          </Field>
        )}
      </div>
      <div className="mt-3"><Alert>{err}</Alert></div>
    </Modal>
  );
}

function ResetPassword({ user, onClose }) {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => { if (user) { setPw(genPassword()); setErr(''); setDone(false); } }, [user]);
  const save = async () => {
    setBusy(true); setErr('');
    try { await api.put(`/users/${user.id}/reset-password`, { newPassword: pw }); setDone(true); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal open={!!user} onClose={onClose} size="sm" icon="key" title="Đặt lại mật khẩu" subtitle={user?.email}
      footer={done ? <Button onClick={onClose}>Xong</Button> : <><Button variant="outline" onClick={onClose}>Hủy bỏ</Button><Button icon="lock_reset" loading={busy} onClick={save}>Đặt lại</Button></>}>
      {done ? (
        <div className="flex flex-col items-center gap-2 text-center py-3">
          <Icon name="check_circle" className="text-[40px] text-success" />
          <p className="text-body-md">Mật khẩu mới:</p>
          <button type="button" onClick={() => { navigator.clipboard?.writeText(pw); toast('Đã sao chép', 'content_copy'); }} className="font-mono text-headline-md px-4 py-2 rounded bg-light-surface-muted hover:bg-light-outline-variant">{pw}</button>
          <p className="text-body-sm text-light-on-surface-variant">Bấm để sao chép. Mật khẩu chỉ hiển thị một lần.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <Field label="Mật khẩu mới" hint="Tối thiểu 8 ký tự, có chữ và số.">
            <div className="flex gap-2">
              <input className={`${inputCls} font-mono`} value={pw} onChange={(e) => setPw(e.target.value)} />
              <Button variant="outline" icon="casino" onClick={() => setPw(genPassword())} aria-label="Tạo ngẫu nhiên" />
            </div>
          </Field>
          <Alert>{err}</Alert>
        </div>
      )}
    </Modal>
  );
}

function UsersTab() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState(null);
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(undefined);
  const [reset, setReset] = useState(null);
  const [lock, setLock] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => { api.get('/users').then(setUsers).catch((e) => { setError(e.message); setUsers([]); }); }, []);
  useEffect(load, [load]);

  const filtered = useMemo(() => (users || []).filter((u) => {
    const k = q.trim().toLowerCase();
    return (!role || u.role === role)
      && (!status || (status === 'active' ? u.active : !u.active))
      && (!k || u.fullName.toLowerCase().includes(k) || u.email.toLowerCase().includes(k) || (u.phone || '').includes(k));
  }), [users, role, status, q]);

  const count = (r) => (users || []).filter((u) => u.role === r).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented value={role} onChange={setRole} options={[
          { value: '', label: `Tất cả ${users?.length ?? ''}` },
          { value: 'ADMIN', label: `Quản trị ${count('ADMIN')}` },
          { value: 'RECEPTIONIST', label: `Lễ tân ${count('RECEPTIONIST')}` },
          { value: 'DOCTOR', label: `Bác sĩ ${count('DOCTOR')}` },
          { value: 'PATIENT', label: `Bệnh nhân ${count('PATIENT')}` },
        ]} />
        <select className={`${inputCls} !w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Mọi trạng thái</option><option value="active">Đang hoạt động</option><option value="locked">Đã khóa</option>
        </select>
        <SearchInput value={q} onChange={setQ} placeholder="Tên, email, SĐT…" className="flex-1 min-w-[200px]" />
        <Button icon="person_add" onClick={() => setEdit(null)}>Tạo tài khoản</Button>
      </div>
      <Alert onClose={() => setError('')}>{error}</Alert>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-body-md">
            <thead className="bg-light-surface-muted border-b border-light-outline-variant text-label-md text-light-on-surface-variant uppercase">
              <tr><th className="px-4 py-3">Người dùng</th><th className="px-4 py-3">Vai trò</th><th className="px-4 py-3">Số điện thoại</th><th className="px-4 py-3">Ngày tạo</th><th className="px-4 py-3">Trạng thái</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {users === null && Array.from({ length: 5 }).map((_, i) => <tr key={i}><td colSpan={6} className="px-4 py-3"><Skeleton className="h-6" /></td></tr>)}
              <AnimatePresence initial={false}>
                {filtered.map((u) => (
                  <motion.tr key={u.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className={!u.active ? 'opacity-60' : ''}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="w-9 h-9 rounded-full bg-light-surface-muted flex items-center justify-center text-label-lg text-light-on-surface">{u.fullName.split(' ').slice(-1)[0][0]}</span>
                        <span><span className="font-semibold text-light-on-surface block">{u.fullName}{u.id === me?.userId && <Pill className="ml-1.5 bg-light-primary text-light-on-primary">Bạn</Pill>}</span><span className="text-body-sm text-light-on-surface-variant">{u.email}</span></span>
                      </div>
                    </td>
                    <td className="px-4 py-3"><Pill className={ROLE_CLS[u.role]}>{ROLE_LABEL[u.role]}</Pill></td>
                    <td className="px-4 py-3 font-mono text-mono-sm">{u.phone || '—'}</td>
                    <td className="px-4 py-3 text-body-sm text-light-on-surface-variant">{fmtDate(u.createdAt)}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1.5 text-label-md ${u.active ? 'text-success-text' : 'text-light-error'}`}>
                        <span className={`w-2 h-2 rounded-full ${u.active ? 'bg-success' : 'bg-light-error'}`} />{u.active ? 'Hoạt động' : 'Đã khóa'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Menu items={[
                        { icon: 'edit', label: 'Sửa thông tin', onClick: () => setEdit(u) },
                        { icon: 'key', label: 'Đặt lại mật khẩu', onClick: () => setReset(u) },
                        { divider: true },
                        u.active
                          ? { icon: 'lock', label: 'Khóa tài khoản', danger: true, disabled: u.id === me?.userId, onClick: () => setLock(u) }
                          : { icon: 'lock_open', label: 'Mở khóa tài khoản', onClick: () => setLock(u) },
                      ]} />
                    </td>
                  </motion.tr>
                ))}
              </AnimatePresence>
            </tbody>
          </table>
          {users && filtered.length === 0 && <EmptyState icon="group_off" title="Không có tài khoản phù hợp" />}
        </div>
      </Card>
      <UserForm open={edit !== undefined} user={edit} onClose={() => setEdit(undefined)} onSaved={load} />
      <ResetPassword user={reset} onClose={() => setReset(null)} />
      <ConfirmDialog open={!!lock} onClose={() => setLock(null)} danger={lock?.active}
        title={lock?.active ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
        message={lock && (lock.active ? `${lock.fullName} sẽ không thể đăng nhập cho đến khi được mở khóa.` : `Cho phép ${lock.fullName} đăng nhập trở lại?`)}
        confirmLabel={lock?.active ? 'Khóa' : 'Mở khóa'}
        onConfirm={async () => { await api.patch(`/users/${lock.id}/status?active=${!lock.active}`); toast(lock.active ? 'Đã khóa tài khoản' : 'Đã mở khóa', lock.active ? 'lock' : 'lock_open'); load(); }} />
    </div>
  );
}

const ACTION_META = {
  AUTH: ['login', 'text-light-primary'],
  USER: ['manage_accounts', 'text-light-primary'],
  APPOINTMENT: ['event', 'text-brand-blue'],
  RECORD: ['description', 'text-clinical-teal'],
  DOCTOR: ['stethoscope', 'text-clinical-teal'],
  SCHEDULE: ['calendar_month', 'text-warning'],
  ABSENCE: ['event_busy', 'text-rose-alert'],
  SPECIALTY: ['category', 'text-light-secondary'],
  MEDICINE: ['medication', 'text-light-secondary'],
  PATIENT: ['person', 'text-brand-blue'],
  AI: ['auto_awesome', 'text-warning'],
};
const ACTION_LABEL = {
  AUTH_LOGIN: 'Đăng nhập', AUTH_LOGIN_FAILED: 'Đăng nhập thất bại', AUTH_REGISTER: 'Đăng ký',
  USER_CREATE: 'Tạo tài khoản', USER_UPDATE: 'Sửa tài khoản', USER_LOCK: 'Khóa tài khoản', USER_UNLOCK: 'Mở khóa', USER_RESET_PASSWORD: 'Đặt lại mật khẩu', USER_CHANGE_PASSWORD: 'Đổi mật khẩu',
  APPOINTMENT_BOOK: 'Đặt lịch', APPOINTMENT_CHECK_IN: 'Check-in', APPOINTMENT_START_EXAM: 'Bắt đầu khám', APPOINTMENT_CANCEL: 'Hủy lịch', APPOINTMENT_RESCHEDULE: 'Đổi lịch',
  RECORD_CREATE: 'Tạo bệnh án', RECORD_UPDATE: 'Sửa bệnh án', RECORD_SOFT_DELETE: 'Vô hiệu bệnh án', RECORD_RESTORE: 'Khôi phục bệnh án',
  DOCTOR_CREATE: 'Thêm bác sĩ', DOCTOR_UPDATE: 'Sửa bác sĩ', DOCTOR_DEACTIVATE: 'Vô hiệu bác sĩ', DOCTOR_RESTORE: 'Khôi phục bác sĩ',
  SCHEDULE_CREATE: 'Thêm ca', SCHEDULE_UPDATE: 'Sửa ca', SCHEDULE_DELETE: 'Xóa ca', ABSENCE_CREATE: 'Đăng ký nghỉ', ABSENCE_DELETE: 'Hủy ngày nghỉ',
  SPECIALTY_CREATE: 'Thêm chuyên khoa', SPECIALTY_UPDATE: 'Sửa chuyên khoa', SPECIALTY_DEACTIVATE: 'Vô hiệu chuyên khoa', SPECIALTY_RESTORE: 'Khôi phục chuyên khoa',
  MEDICINE_CREATE: 'Thêm thuốc', MEDICINE_UPDATE: 'Sửa thuốc', MEDICINE_DEACTIVATE: 'Vô hiệu thuốc', MEDICINE_RESTORE: 'Khôi phục thuốc',
  PATIENT_CREATE: 'Tạo hồ sơ BN', PATIENT_UPDATE: 'Sửa hồ sơ BN', PATIENT_SELF_UPDATE: 'BN cập nhật hồ sơ', PATIENT_DEACTIVATE: 'Khóa hồ sơ BN',
  AI_PRESCRIPTION_CHECK: 'AI cảnh báo đơn thuốc',
};

function LogsTab() {
  const [logs, setLogs] = useState(null);
  const [group, setGroup] = useState('');
  const [q, setQ] = useState('');
  const [days, setDays] = useState(7);
  const load = useCallback(() => {
    setLogs(null);
    const p = new URLSearchParams({ days, limit: 500 });
    if (q.trim()) p.set('keyword', q.trim());
    api.get(`/admin/audit-logs?${p}`).then(setLogs).catch(() => setLogs([]));
  }, [days, q]);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [load]);

  const shown = (logs || []).filter((l) => !group || l.action.startsWith(group));
  const failedLogins = (logs || []).filter((l) => l.action === 'AUTH_LOGIN_FAILED').length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented value={days} onChange={setDays} options={[{ value: 1, label: '24 giờ' }, { value: 7, label: '7 ngày' }, { value: 30, label: '30 ngày' }]} />
        <select className={`${inputCls} !w-auto`} value={group} onChange={(e) => setGroup(e.target.value)}>
          <option value="">Mọi loại thao tác</option>
          {[['AUTH', 'Đăng nhập'], ['USER', 'Tài khoản'], ['APPOINTMENT', 'Lịch hẹn'], ['RECORD', 'Bệnh án'], ['DOCTOR', 'Bác sĩ'], ['SCHEDULE', 'Ca làm việc'], ['ABSENCE', 'Ngày nghỉ'], ['SPECIALTY', 'Chuyên khoa'], ['MEDICINE', 'Thuốc'], ['PATIENT', 'Bệnh nhân'], ['AI', 'AI']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <SearchInput value={q} onChange={setQ} placeholder="Email người thao tác hoặc nội dung…" className="flex-1 min-w-[220px]" />
        <Button variant="outline" icon="refresh" onClick={load}>Làm mới</Button>
      </div>
      {failedLogins >= 3 && <Alert kind="warning">Có {failedLogins} lần đăng nhập thất bại trong khoảng thời gian này. Kiểm tra các tài khoản bị thử mật khẩu.</Alert>}
      <Card className="p-2 sm:p-4">
        {logs === null && <div className="p-3 flex flex-col gap-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>}
        <ol className="relative">
          {shown.map((l, i) => {
            const [icon, color] = ACTION_META[Object.keys(ACTION_META).find((k) => l.action.startsWith(k))] || ['bolt', 'text-light-on-surface-variant'];
            const failed = l.action.includes('FAILED');
            return (
              <motion.li key={l.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0, transition: { delay: Math.min(i * 0.015, 0.4) } }}
                className="flex gap-3 px-2 py-2.5 rounded hover:bg-light-surface-muted/60">
                <div className={`w-8 h-8 shrink-0 rounded-full bg-light-surface-muted flex items-center justify-center ${failed ? 'text-light-error' : color}`}><Icon name={failed ? 'gpp_bad' : icon} className="text-[18px]" /></div>
                <div className="flex-1 min-w-0">
                  <p className="text-body-md text-light-on-surface">
                    <span className="font-semibold">{ACTION_LABEL[l.action] || l.action}</span>
                    {l.detail && <span className="text-light-on-surface-variant"> — {l.detail}</span>}
                  </p>
                  <p className="text-body-sm text-light-on-surface-variant">
                    {l.actorEmail || 'system'}{l.actorRole && ` · ${ROLE_LABEL[l.actorRole] || l.actorRole}`}
                    {l.entityId && <span className="font-mono"> · {l.entityType}#{l.entityId}</span>}
                  </p>
                </div>
                <span className="text-body-sm text-light-on-surface-variant whitespace-nowrap" title={fmtDateTime(l.createdAt)}>{timeAgo(l.createdAt)}</span>
              </motion.li>
            );
          })}
        </ol>
        {logs && shown.length === 0 && <EmptyState icon="receipt_long" title="Chưa có nhật ký" />}
      </Card>
    </div>
  );
}

export default function Scr10() {
  const [tab, setTab] = useTab('users');
  return (
    <StaffLayout subtitle="Admin Workspace">
      <PageHeader crumbs={['Quản trị', 'Nhân sự & Hệ thống']} title="Nhân sự & Hệ thống" description="Quản lý tài khoản, phân quyền và theo dõi nhật ký thao tác trên toàn hệ thống." />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'users', label: 'Tài khoản', icon: 'group' }, { value: 'logs', label: 'Nhật ký hệ thống', icon: 'receipt_long' }]} />
      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          {tab === 'users' ? <UsersTab /> : <LogsTab />}
        </motion.div>
      </AnimatePresence>
    </StaffLayout>
  );
}
