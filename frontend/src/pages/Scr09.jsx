// SCR-09 Khám bệnh & Kê đơn — AI tóm tắt hồ sơ (F08), lịch sử khám, AI kiểm tra an toàn đơn thuốc (F10),
// tạo mới hoặc sửa bệnh án trong 24 giờ (BR-04).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { StaffLayout } from '../components/StaffSidebar';
import { Alert, Button, Card, ConfirmDialog, EmptyState, Field, Icon, PageHeader, Pill, Skeleton, StatusBadge, UnsavedBadge, inputCls } from '../components/ui';
import { api } from '../lib/api';
import { toast } from '../lib/fx';
import { SEVERITY, fmtDate, fmtDateTime, remaining, todayISO } from '../lib/format';

const EMPTY_ITEM = { medicineId: null, medicineName: '', dosage: '', frequency: '', durationDays: 7, instructions: '' };
const FREQ = ['Sáng 1 lần', 'Sáng - Tối', 'Sáng - Trưa - Tối', 'Tối trước khi ngủ', 'Khi đau/sốt'];

function AiSummaryCard({ summary, loading }) {
  return (
    <section className="bg-info-container/50 border border-brand-blue/30 rounded-lg p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="font-headline text-title-md text-on-info-container flex items-center gap-1.5">
          <Icon name="auto_awesome" className="text-title-lg" />AI Tóm tắt hồ sơ
        </h2>
        {summary && <Pill className="bg-light-surface-card text-on-info-container font-mono">{summary.latencyMs}ms{summary.cached ? ' · cache' : ''}</Pill>}
      </div>
      {loading ? (
        <div className="flex flex-col gap-2"><Skeleton className="h-4" /><Skeleton className="h-4 w-4/5" /><Skeleton className="h-16" /></div>
      ) : !summary ? (
        <p className="text-body-sm text-light-on-surface-variant">Không tải được bản tóm tắt.</p>
      ) : (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col gap-2.5 text-body-sm text-light-on-surface">
          <p><strong>Bệnh nền:</strong> {summary.summary.chronicConditions.join(', ') || 'Chưa ghi nhận'}</p>
          <p><strong>Thuốc gần đây:</strong> {summary.summary.recentMedications.join(', ') || 'Không có'}</p>
          <p className="p-3 rounded bg-light-surface-card/80">{summary.summary.clinicalSummary}</p>
          <p className="font-medium text-warning">Lưu ý: {summary.summary.attentionNotes}</p>
        </motion.div>
      )}
      <p className="text-label-sm text-light-on-surface-variant">Dữ liệu gửi AI đã được ẩn danh thông tin cá nhân.</p>
    </section>
  );
}

function HistoryCard({ records, currentId }) {
  const [open, setOpen] = useState(null);
  const list = (records || []).filter((r) => r.id !== currentId);
  return (
    <Card className="p-5 flex flex-col gap-3">
      <h2 className="font-headline text-title-md text-light-on-surface flex items-center gap-1.5"><Icon name="history" />Lịch sử khám ({list.length})</h2>
      {records === null && <Skeleton className="h-16" />}
      {records && list.length === 0 && <p className="text-body-sm text-light-on-surface-variant">Đây là lần khám đầu tiên của bệnh nhân.</p>}
      <ol className="relative border-l border-light-outline-variant ml-2 flex flex-col gap-3">
        {list.slice(0, 8).map((r) => (
          <li key={r.id} className="ml-4">
            <span className="absolute -left-[5px] mt-1.5 w-2.5 h-2.5 rounded-full bg-light-primary" />
            <button type="button" onClick={() => setOpen(open === r.id ? null : r.id)} className="w-full text-left">
              <p className="text-label-md text-light-on-surface-variant">{fmtDate(r.createdAt)} · {r.doctorName}</p>
              <p className="text-body-md text-light-on-surface font-medium flex items-center justify-between gap-2">
                {r.diagnosis}
                <motion.span animate={{ rotate: open === r.id ? 180 : 0 }}><Icon name="expand_more" className="text-[18px]" /></motion.span>
              </p>
            </button>
            <AnimatePresence initial={false}>
              {open === r.id && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="mt-2 p-3 rounded bg-light-surface text-body-sm flex flex-col gap-1.5">
                    {r.symptoms && <p><strong>Triệu chứng:</strong> {r.symptoms}</p>}
                    {r.clinicalNotes && <p><strong>Ghi chú:</strong> {r.clinicalNotes}</p>}
                    {r.prescriptionItems.length > 0 && (
                      <ul className="list-disc ml-4">
                        {r.prescriptionItems.map((i) => <li key={i.id}>{i.medicineName} — {i.dosage}, {i.frequency}, {i.durationDays} ngày</li>)}
                      </ul>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function SafetyPanel({ result, checking }) {
  if (!result && !checking) return null;
  const warnings = result?.warnings || [];
  return (
    <motion.div layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
      className={`rounded-lg border p-4 flex flex-col gap-2.5 ${warnings.some((w) => w.severity === 'HIGH') ? 'border-rose-alert/50 bg-rose-container/40' : warnings.length ? 'border-warning/40 bg-warning-container/30' : 'border-success/40 bg-success-container/40'}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-headline text-title-md text-light-on-surface flex items-center gap-1.5">
          <Icon name="health_and_safety" className={checking ? 'animate-pulse' : ''} />
          AI kiểm tra an toàn đơn thuốc
        </h3>
        {checking ? <Pill><Icon name="progress_activity" className="text-[14px] animate-spin" />Đang phân tích…</Pill> : (
          <Pill className="bg-light-surface-card text-light-on-surface-variant font-mono">
            {result.llmUsed ? 'AI + quy tắc' : 'Quy tắc nội bộ'} · {result.latencyMs}ms
          </Pill>
        )}
      </div>
      {!checking && warnings.length === 0 && (
        <p className="text-body-sm text-on-success-container flex items-center gap-1.5"><Icon name="verified" className="text-[18px]" />Không phát hiện dị ứng, tương tác hay trùng nhóm thuốc.</p>
      )}
      <AnimatePresence>
        {warnings.map((w, i) => {
          const s = SEVERITY[w.severity] || SEVERITY.LOW;
          return (
            <motion.div key={w.type + w.medicines.join() + i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0, transition: { delay: i * 0.06 } }} exit={{ opacity: 0 }}
              className={`flex gap-2.5 p-3 rounded border ${s.cls}`}>
              <Icon name={s.icon} className="text-[20px] mt-px" />
              <div className="flex-1 text-body-sm">
                <p className="font-semibold">
                  {s.label} · {{ ALLERGY: 'Dị ứng', INTERACTION: 'Tương tác thuốc', DUPLICATE: 'Trùng nhóm', CONTRAINDICATION: 'Chống chỉ định', DOSAGE: 'Liều dùng' }[w.type] || w.type}
                  {w.source === 'AI' && <span className="ml-1.5 text-label-sm opacity-75">(AI)</span>}
                </p>
                <p>{w.message}</p>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
      {result && (result.patientAllergies.length > 0 || result.activeMedications.length > 0) && (
        <p className="text-label-sm text-light-on-surface-variant">
          Đối chiếu với: dị ứng [{result.patientAllergies.join(', ') || 'không'}] · thuốc đang dùng [{result.activeMedications.join(', ') || 'không'}]
        </p>
      )}
      {result && <p className="text-label-sm text-light-on-surface-variant italic">{result.disclaimer}</p>}
    </motion.div>
  );
}

export default function Scr09() {
  const [searchParams] = useSearchParams();
  const appointmentId = searchParams.get('appointmentId');
  const location = useLocation();
  const navigate = useNavigate();

  const [appointment, setAppointment] = useState(location.state?.appointment || null);
  const [record, setRecord] = useState(undefined); // undefined = đang tải, null = chưa có
  const [aiSummary, setAiSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [history, setHistory] = useState(null);
  const [medicines, setMedicines] = useState([]);
  const [form, setForm] = useState({ symptoms: '', diagnosis: '', clinicalNotes: '', followUpDate: '', items: [{ ...EMPTY_ITEM }] });
  const baseline = useRef('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [safety, setSafety] = useState(null);
  const [checking, setChecking] = useState(false);
  const [confirmHigh, setConfirmHigh] = useState(false);

  useEffect(() => {
    if (appointmentId && (!appointment || String(appointment.id) !== appointmentId)) {
      api.get(`/appointments/${appointmentId}`).then(setAppointment).catch((err) => setError(err.message));
    }
    api.get('/medicines').then(setMedicines).catch(() => {});
  }, [appointmentId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!appointment) return;
    setSummaryLoading(true);
    api.get(`/ai/summary/patient/${appointment.patientId}`).then(setAiSummary).catch(() => setAiSummary(null)).finally(() => setSummaryLoading(false));
    api.get(`/medical-records/patient/${appointment.patientId}`).then(setHistory).catch(() => setHistory([]));
    const fill = (r) => {
      const f = r
        ? {
            symptoms: r.symptoms || '',
            diagnosis: r.diagnosis || '',
            clinicalNotes: r.clinicalNotes || '',
            followUpDate: r.followUpDate || '',
            items: r.prescriptionItems.length
              ? r.prescriptionItems.map((i) => ({ medicineId: i.medicineId, medicineName: i.medicineName, dosage: i.dosage, frequency: i.frequency, durationDays: i.durationDays, instructions: i.instructions || '' }))
              : [{ ...EMPTY_ITEM }],
          }
        : { symptoms: appointment.symptomNote || '', diagnosis: '', clinicalNotes: '', followUpDate: '', items: [{ ...EMPTY_ITEM }] };
      setForm(f);
      baseline.current = JSON.stringify(f);
    };
    if (appointment.status === 'COMPLETED') {
      api.get(`/medical-records/by-appointment/${appointment.id}`).then((r) => { setRecord(r); fill(r); }).catch((e) => { setRecord(null); setError(e.message); });
    } else {
      setRecord(null);
      fill(null);
    }
  }, [appointment]);

  const isEdit = !!record;
  const readOnly = isEdit && !record.editable;
  const dirty = JSON.stringify(form) !== baseline.current;

  // Cảnh báo khi rời trang có thay đổi chưa lưu
  useEffect(() => {
    const h = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  // AI kiểm tra đơn thuốc tự động (debounce 700ms) khi danh sách thuốc thay đổi
  const medNames = useMemo(() => form.items.map((i) => i.medicineName.trim()).filter(Boolean), [form.items]);
  const medKey = medNames.join('|');
  useEffect(() => {
    if (!appointment || readOnly) return;
    if (!medNames.length) { setSafety(null); return; }
    setChecking(true);
    const t = setTimeout(() => {
      api.post('/ai/prescription-check', { patientId: appointment.patientId, medicineNames: medNames })
        .then(setSafety).catch(() => setSafety(null)).finally(() => setChecking(false));
    }, 700);
    return () => { clearTimeout(t); };
  }, [medKey, appointment, readOnly]); // eslint-disable-line react-hooks/exhaustive-deps

  const setField = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const updateItem = (idx, patch) => setForm((f) => ({ ...f, items: f.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)) }));
  const onMedName = (idx, name) => {
    const med = medicines.find((m) => m.name.toLowerCase() === name.trim().toLowerCase());
    const cur = form.items[idx];
    updateItem(idx, med
      ? { medicineName: med.name, medicineId: med.id, dosage: cur.dosage || med.defaultDosage || '1 viên' }
      : { medicineName: name, medicineId: null });
  };

  const doSave = async () => {
    setError(''); setSaving(true);
    const body = {
      symptoms: form.symptoms,
      diagnosis: form.diagnosis,
      clinicalNotes: form.clinicalNotes,
      followUpDate: form.followUpDate || null,
      prescriptionItems: form.items.filter((i) => i.medicineName.trim() !== '').map((i) => ({ ...i, durationDays: Number(i.durationDays) || 1 })),
    };
    try {
      if (isEdit) {
        const r = await api.put(`/medical-records/${record.id}`, body);
        setRecord(r);
        baseline.current = JSON.stringify(form);
        toast('Đã cập nhật bệnh án');
      } else {
        await api.post('/medical-records', { ...body, appointmentId: appointment.id });
        baseline.current = JSON.stringify(form);
        toast('Đã hoàn tất khám & lưu đơn thuốc');
        navigate('/hang-doi');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (safety?.overallRisk === 'HIGH') { setConfirmHigh(true); return; }
    doSave();
  };

  if (!appointment) {
    return (
      <StaffLayout subtitle="Doctor Workspace">
        {error ? <Alert>{error}</Alert> : appointmentId ? <Skeleton className="h-40" /> : (
          <Card><EmptyState icon="stethoscope" title="Chưa chọn bệnh nhân">
            Vui lòng chọn một bệnh nhân từ hàng đợi.
            <div className="mt-3"><Button icon="groups" onClick={() => navigate('/hang-doi')}>Về hàng đợi khám</Button></div>
          </EmptyState></Card>
        )}
      </StaffLayout>
    );
  }

  const left = isEdit ? remaining(record.editableUntil) : null;
  const allergies = aiSummary?.summary?.allergiesHighlight || [];

  return (
    <StaffLayout subtitle="Doctor Workspace">
      <PageHeader
        crumbs={['Bác sĩ', 'Khám bệnh', appointment.bookingCode]}
        title={`${isEdit ? 'Bệnh án' : 'Khám bệnh'}: ${appointment.patientName}`}
        description={`${appointment.bookingCode} · ${appointment.specialtyName} · ${fmtDateTime(appointment.slotStart)}`}
        actions={
          <>
            <StatusBadge status={appointment.status} />
            {allergies.length > 0 && (
              <motion.span initial={{ scale: 0.8 }} animate={{ scale: [1, 1.06, 1] }} transition={{ duration: 1.2, repeat: 2 }}
                className="px-3 py-1.5 rounded-full bg-rose-container text-on-rose-container text-label-md font-bold">
                ⚠ DỊ ỨNG: {allergies.join(', ')}
              </motion.span>
            )}
            <Button variant="outline" icon="arrow_back" onClick={() => navigate('/hang-doi')}>Hàng đợi</Button>
          </>
        }
      />

      {isEdit && (
        <Alert kind={readOnly ? 'info' : 'warning'}>
          {readOnly
            ? 'Bệnh án đã quá 24 giờ và bị khóa chỉnh sửa để đảm bảo tính pháp lý (BR-04). Đang ở chế độ chỉ xem.'
            : `Bạn đang sửa bệnh án đã lưu. Còn ${left} trước khi bệnh án bị khóa chỉnh sửa (BR-04).`}
        </Alert>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-4 flex flex-col gap-5 xl:sticky xl:top-20">
          <AiSummaryCard summary={aiSummary} loading={summaryLoading} />
          <HistoryCard records={history} currentId={record?.id} />
        </div>

        <form onSubmit={handleSubmit} className="xl:col-span-8 flex flex-col gap-5">
          <Card className="p-6 flex flex-col gap-4">
            <h2 className="font-headline text-title-lg text-light-on-surface">Kết quả khám</h2>
            <fieldset disabled={readOnly || record === undefined} className="flex flex-col gap-4">
              <Field label="Triệu chứng thực tế">
                <textarea rows={2} value={form.symptoms} onChange={setField('symptoms')} className={inputCls} />
              </Field>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Field label="Chẩn đoán lâm sàng *" className="sm:col-span-2">
                  <input type="text" required value={form.diagnosis} onChange={setField('diagnosis')} placeholder="VD: Tăng huyết áp nguyên phát (I10)" className={inputCls} />
                </Field>
                <Field label="Ngày tái khám">
                  <input type="date" min={todayISO(1)} value={form.followUpDate} onChange={setField('followUpDate')} className={`${inputCls} font-mono`} />
                </Field>
              </div>
              <div className="flex flex-wrap gap-1.5 -mt-2">
                {[7, 14, 30].map((d) => (
                  <button key={d} type="button" onClick={() => setForm({ ...form, followUpDate: todayISO(d) })} className="px-2.5 py-1 rounded-full border border-light-outline-variant text-label-md hover:bg-light-surface-muted">Tái khám sau {d} ngày</button>
                ))}
              </div>
              <Field label="Ghi chú lâm sàng">
                <textarea rows={2} value={form.clinicalNotes} onChange={setField('clinicalNotes')} className={inputCls} />
              </Field>
            </fieldset>
          </Card>

          <Card className="p-6 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-lg text-light-on-surface">Đơn thuốc điện tử</h2>
              {!readOnly && (
                <Button size="sm" variant="ghost" icon="add" onClick={() => setForm((f) => ({ ...f, items: [...f.items, { ...EMPTY_ITEM }] }))}>Thêm thuốc</Button>
              )}
            </div>
            <datalist id="hc-medicines">{medicines.map((m) => <option key={m.id} value={m.name}>{m.unit} · {m.defaultDosage}</option>)}</datalist>
            <datalist id="hc-freq">{FREQ.map((f) => <option key={f} value={f} />)}</datalist>
            <fieldset disabled={readOnly} className="flex flex-col gap-2">
              <div className="hidden sm:grid grid-cols-12 gap-2 px-3 text-label-sm uppercase text-light-on-surface-variant">
                <span className="col-span-4">Thuốc (danh mục hoặc nhập tay)</span><span className="col-span-2">Liều</span><span className="col-span-3">Tần suất</span><span className="col-span-2">Số ngày</span>
              </div>
              <AnimatePresence initial={false}>
                {form.items.map((it, idx) => {
                  const flagged = safety?.warnings?.some((w) => w.severity === 'HIGH' && w.medicines.some((m) => m.toLowerCase() === it.medicineName.trim().toLowerCase()));
                  return (
                    <motion.div key={idx} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                      <div className={`p-3 rounded border grid grid-cols-1 sm:grid-cols-12 gap-2 items-center ${flagged ? 'border-rose-alert bg-rose-container/30' : 'bg-light-surface border-light-outline-variant'}`}>
                        <div className="sm:col-span-4 relative">
                          <input list="hc-medicines" placeholder="Tên thuốc" value={it.medicineName} onChange={(e) => onMedName(idx, e.target.value)} className={`${inputCls} text-body-sm pr-8`} />
                          {it.medicineId != null && <Icon name="verified" className="absolute right-2 top-1/2 -translate-y-1/2 text-[16px] text-success" title="Thuốc trong danh mục" />}
                        </div>
                        <input type="text" placeholder="1 viên" value={it.dosage} onChange={(e) => updateItem(idx, { dosage: e.target.value })} className={`sm:col-span-2 ${inputCls} text-body-sm`} />
                        <input list="hc-freq" type="text" placeholder="Sáng - Tối" value={it.frequency} onChange={(e) => updateItem(idx, { frequency: e.target.value })} className={`sm:col-span-3 ${inputCls} text-body-sm`} />
                        <input type="number" min={1} max={365} value={it.durationDays} onChange={(e) => updateItem(idx, { durationDays: e.target.value })} className={`sm:col-span-2 ${inputCls} text-body-sm font-mono`} />
                        {!readOnly && (
                          <button type="button" onClick={() => setForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }))} className="sm:col-span-1 justify-self-end p-1.5 rounded text-light-error hover:bg-light-error-container" aria-label="Xóa thuốc">
                            <Icon name="delete" className="text-[18px]" />
                          </button>
                        )}
                        <input type="text" placeholder="Hướng dẫn: uống sau ăn, tránh rượu bia…" value={it.instructions} onChange={(e) => updateItem(idx, { instructions: e.target.value })} className={`sm:col-span-12 ${inputCls} text-body-sm`} />
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </fieldset>
            {!readOnly && <SafetyPanel result={safety} checking={checking && medNames.length > 0} />}
          </Card>

          <Alert onClose={() => setError('')}>{error}</Alert>

          {!readOnly && (
            <div className="sticky bottom-4 z-20 flex items-center gap-3 p-3 rounded-lg bg-light-surface-card/90 backdrop-blur border border-light-outline-variant shadow-lg">
              <UnsavedBadge show={dirty} />
              <div className="flex-1" />
              {isEdit && <span className="text-body-sm text-light-on-surface-variant hidden sm:inline">Lần sửa cuối: {fmtDateTime(record.updatedAt)}</span>}
              <Button type="submit" variant="secondary" size="lg" icon={isEdit ? 'save' : 'task_alt'} loading={saving} disabled={isEdit && !dirty}>
                {isEdit ? 'Lưu thay đổi' : 'Hoàn tất khám & lưu đơn thuốc'}
              </Button>
            </div>
          )}
        </form>
      </div>

      <ConfirmDialog
        open={confirmHigh}
        onClose={() => setConfirmHigh(false)}
        danger
        title="Đơn thuốc có cảnh báo nguy cơ cao"
        message={
          <span>
            AI phát hiện {safety?.warnings?.filter((w) => w.severity === 'HIGH').length} cảnh báo mức cao (dị ứng / tương tác nghiêm trọng).
            Bạn vẫn muốn lưu đơn này theo đánh giá chuyên môn của mình?
          </span>
        }
        confirmLabel="Vẫn lưu đơn thuốc"
        onConfirm={doSave}
      />
    </StaffLayout>
  );
}
