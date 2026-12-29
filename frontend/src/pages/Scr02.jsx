// SCR-02 Trang chủ & AI Triage — HeartCare AI — nối API Backend
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { api } from '../lib/api';
import { FloatingCards, HeroLogo } from '../components/FloatingCards';
import { PatientHeader } from '../components/PatientHeader';
import { fmtTime } from '../lib/format';

/** Gợi ý bác sĩ có giờ trống sớm nhất cho chuyên khoa AI đề xuất */
function EarliestSlots({ specialtyCode }) {
  const [list, setList] = useState(null);
  useEffect(() => {
    if (!specialtyCode) return;
    setList(null);
    api.get(`/doctors/earliest-slots?specialtyCode=${specialtyCode}&days=7`).then(setList).catch(() => setList([]));
  }, [specialtyCode]);
  if (!specialtyCode) return null;
  return (
    <div className="flex flex-col gap-2">
      <span className="text-label-md text-light-on-surface-variant uppercase flex items-center gap-1.5">
        <span className="material-symbols-outlined text-[16px]">bolt</span>Giờ khám trống sớm nhất (7 ngày tới)
      </span>
      {list === null && <div className="hc-skeleton h-14" />}
      {list?.length === 0 && <p className="text-body-sm text-light-on-surface-variant">Chưa có bác sĩ phù hợp, vui lòng chọn chuyên khoa khác.</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {list?.slice(0, 4).map((x, i) => (
          <motion.a
            key={x.doctor.id}
            href={x.earliestSlotStart ? `#/dat-lich?specialtyId=${x.doctor.specialtyId}&doctorId=${x.doctor.id}&date=${new Date(x.earliestSlotStart).toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })}&slot=${encodeURIComponent(x.earliestSlotStart)}` : `#/dat-lich?specialtyId=${x.doctor.specialtyId}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0, transition: { delay: 0.1 + i * 0.07 } }}
            whileHover={{ y: -2 }}
            className="p-3 rounded-md border border-light-outline-variant bg-light-surface-card hover:border-brand-blue flex items-center justify-between gap-2"
          >
            <span className="min-w-0">
              <span className="block font-medium text-light-on-surface truncate">{x.doctor.fullName}</span>
              <span className="block text-body-sm text-light-on-surface-variant">{x.doctor.experienceYears} năm KN · còn {x.availableSlots} slot (3 ngày)</span>
            </span>
            {x.earliestSlotStart ? (
              <span className="text-right shrink-0">
                <span className="block font-mono text-mono-md text-light-primary">{fmtTime(x.earliestSlotStart)}</span>
                <span className="block text-label-sm text-light-on-surface-variant">{new Date(x.earliestSlotStart).toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit' })}</span>
              </span>
            ) : <span className="text-label-sm text-light-on-surface-variant">Kín lịch</span>}
          </motion.a>
        ))}
      </div>
    </div>
  );
}
import { useAuth } from '../context/AuthContext';

export default function Scr02() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [symptoms, setSymptoms] = useState('');
  const [triage, setTriage] = useState(null);
  const [specialties, setSpecialties] = useState([]);
  const [upcoming, setUpcoming] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/specialties').then(setSpecialties).catch(() => {});
    if (user?.role === 'PATIENT') {
      api.get('/appointments/my')
        .then((list) => {
          const next = list.find((a) => a.status === 'BOOKED' || a.status === 'CHECKED_IN');
          setUpcoming(next || null);
        })
        .catch(() => {});
    }
  }, [user]);

  const handleAnalyze = async () => {
    if (!user) {
      navigate('/dang-nhap');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/ai/triage', { symptoms });
      setTriage(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="min-h-[1024px] flex flex-col" data-stitch-vh="min-h-[1024px]===min-h-screen">
        {/* Top Emergency Bar */}
        <div className="bg-light-error-container border-b border-light-error px-6 py-2">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 text-light-on-error-container">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-title-md text-light-error" aria-hidden="true">emergency</span>
              <span className="text-body-sm font-medium">Cảnh báo cấp cứu: Đau ngực dữ dội, khó thở cấp, yếu liệt nửa người — gọi ngay <span className="font-mono font-semibold tabular-nums">115</span>.</span>
            </div>
            <span className="text-label-md font-mono tabular-nums text-light-on-error-container">Cấp cứu 24/7: 115</span>
          </div>
        </div>
        {/* Patient Portal Header */}
        <PatientHeader />
        {/* Main Content */}
        <section className="relative overflow-hidden border-b border-light-outline-variant" style={{ background: 'radial-gradient(1200px 400px at 50% 0%, rgb(var(--hc-light-primary-container)), rgb(var(--hc-light-surface)))' }}>
          <FloatingCards scale={0.85} />
          <div className="relative max-w-6xl mx-auto px-6 py-16 sm:py-20 flex flex-col items-center gap-5">
            <HeroLogo subtitle="Đặt lịch khám thông minh · AI phân luồng chuyên khoa" />
            <motion.div className="flex flex-wrap justify-center gap-3" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}>
              <a href="#triage-input" onClick={(e) => { e.preventDefault(); document.getElementById('triage-input')?.focus(); document.getElementById('triage-input')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}
                className="px-5 py-2.5 rounded bg-light-secondary text-light-on-secondary font-label text-label-lg flex items-center gap-2 shadow-md">
                <span className="material-symbols-outlined text-[20px]">auto_awesome</span>Hỏi AI nên khám khoa nào
              </a>
              <a href="#/dat-lich" className="px-5 py-2.5 rounded bg-light-surface-card border border-light-outline-variant text-light-on-surface font-label text-label-lg flex items-center gap-2 shadow-sm">
                <span className="material-symbols-outlined text-[20px]">calendar_add_on</span>Đặt lịch ngay
              </a>
            </motion.div>
          </div>
        </section>
        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 flex flex-col gap-8">
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: AI Triage Interactive Card */}
            <div className="lg:col-span-7 bg-light-surface-card border border-light-outline-variant rounded-lg p-6 shadow-sm flex flex-col gap-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">smart_toy</span>
                  </div>
                  <div>
                    <h1 className="font-headline text-headline-md text-light-on-surface">Trợ lý AI Phân luồng Triệu chứng (AI Triage)</h1>
                    <p className="text-body-sm text-light-on-surface-variant">Mô tả triệu chứng để được gợi ý chuyên khoa phù hợp trước khi đặt lịch</p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container text-label-md shrink-0">AI Triage</span>
              </div>
              {/* R02 & R03 Guardrails */}
              <div className="flex flex-col gap-2.5">
                <div role="alert" className="flex items-start gap-2.5 p-3.5 rounded-md bg-info-container border border-light-outline-variant text-on-info-container">
                  <span className="material-symbols-outlined text-title-md shrink-0 mt-0.5" aria-hidden="true">info</span>
                  <p className="text-body-sm">
                    <span className="font-semibold">Miễn trừ trách nhiệm (R02):</span> Kết quả phân luồng của AI chỉ mang tính tham khảo hỗ trợ đặt lịch, không thay thế chẩn đoán hoặc chỉ định của bác sĩ.
                  </p>
                </div>
                <div role="alert" className="flex items-start gap-2.5 p-3.5 rounded-md bg-warning-container border border-warning text-on-warning-container">
                  <span className="material-symbols-outlined text-title-md shrink-0 mt-0.5" aria-hidden="true">privacy_tip</span>
                  <p className="text-body-sm">
                    <span className="font-semibold">Bảo mật PII (R03):</span> Không nhập họ tên, số CCCD, số điện thoại hay địa chỉ nhà vào khung mô tả triệu chứng.
                  </p>
                </div>
              </div>
              {/* Symptom Input */}
              <div className="flex flex-col gap-2">
                <label htmlFor="triage-input" className="text-label-md text-light-on-surface">Mô tả triệu chứng bạn đang gặp phải</label>
                <textarea
                  id="triage-input"
                  rows={3}
                  value={symptoms}
                  onChange={(e) => setSymptoms(e.target.value)}
                  className="w-full rounded border-light-outline-variant bg-light-surface text-body-md text-light-on-surface focus:border-light-primary focus:ring-light-primary"
                  placeholder="Ví dụ: Tôi bị hồi hộp đánh trống ngực nhẹ vào buổi tối, kèm choáng váng khi đứng dậy khoảng 3 ngày nay..."
                />
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap gap-2">
                    {[
                      { label: 'Đánh trống ngực', text: 'Tôi bị hồi hộp đánh trống ngực, đau nhói ngực trái khi leo cầu thang.' },
                      { label: 'Huyết áp cao', text: 'Tôi bị huyết áp cao, đau đầu âm ỉ và chóng mặt từ sáng nay.' },
                      { label: 'Ho kéo dài', text: 'Tôi bị ho kéo dài, đau rát họng và nghẹt mũi khoảng 5 ngày nay.' },
                    ].map((c) => (
                      <button
                        key={c.label}
                        type="button"
                        onClick={() => setSymptoms(c.text)}
                        className="px-3 py-1 rounded-full bg-light-surface-muted border border-light-outline-variant text-label-md text-light-on-surface-variant hover:border-brand-blue"
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={loading || symptoms.trim().length < 10}
                    onClick={handleAnalyze}
                    className="px-5 py-2.5 rounded bg-light-secondary text-light-on-secondary font-label text-label-lg hover:bg-clinical-teal transition-colors flex items-center gap-2 disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">auto_awesome</span>
                    <span>{loading ? 'Đang phân tích...' : 'Phân tích triệu chứng'}</span>
                  </button>
                </div>
                {error && (
                  <div className="mt-1 p-3 rounded bg-light-error-container text-body-sm text-light-on-error-container">
                    {error}
                  </div>
                )}
              </div>
              {/* AI Triage Result Card */}
              <AnimatePresence mode="wait">
              {triage && (
                <motion.div
                  key={triage.reasoning + triage.suggestedSpecialtyCode}
                  initial={{ opacity: 0, y: 14, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                  className={`p-4 rounded-md bg-light-surface border flex flex-col gap-3 ${triage.isEmergency ? 'border-rose-alert bg-rose-container/40' : 'border-brand-blue'}`}>
                  {triage.isEmergency && (
                    <motion.a href="tel:115" animate={{ scale: [1, 1.02, 1] }} transition={{ duration: 1.2, repeat: Infinity }}
                      className="flex items-center gap-3 p-3 rounded-md bg-rose-alert text-white">
                      <span className="material-symbols-outlined text-[28px]">call</span>
                      <span><strong className="block">Có dấu hiệu nguy hiểm — gọi cấp cứu 115 ngay</strong><span className="text-body-sm opacity-90">Hoặc đến cơ sở cấp cứu gần nhất. Không chờ đặt lịch khám thường.</span></span>
                    </motion.a>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-label-md text-light-primary uppercase">Gợi ý phân luồng từ AI</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-label-md ${triage.isEmergency ? 'bg-rose-container text-on-rose-container font-bold' : 'bg-success-container text-on-success-container'}`}>
                      {triage.isEmergency ? 'CẢNH BÁO KHẨN CẤP (115)' : `Mức độ: ${triage.priorityLevel}`}
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex flex-col gap-1">
                      <h2 className="font-headline text-title-lg text-light-on-surface">
                        {triage.usedFallback ? 'Chế độ dự phòng: Chọn chuyên khoa thủ công' : `Đề xuất: Chuyên khoa ${triage.suggestedSpecialtyName}`}
                      </h2>
                      <p className="text-body-sm text-light-on-surface-variant">{triage.reasoning}</p>
                    </div>
                    <a href={triage.suggestedSpecialtyCode ? `#/dat-lich?specialtyCode=${triage.suggestedSpecialtyCode}` : '#/dat-lich'} className="shrink-0 px-4 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-brand-blue transition-colors text-center">
                      {triage.usedFallback ? 'Chọn chuyên khoa' : 'Đặt lịch chuyên khoa này'}
                    </a>
                  </div>
                  {!triage.usedFallback && <EarliestSlots specialtyCode={triage.suggestedSpecialtyCode} />}
                  {triage.usedFallback && specialties.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {specialties.map((sp) => (
                        <a key={sp.id} href={`#/dat-lich?specialtyId=${sp.id}`} className="px-3 py-1.5 rounded-full border border-light-outline-variant bg-light-surface-card text-label-md hover:border-brand-blue">{sp.name}</a>
                      ))}
                    </div>
                  )}
                  <p className="text-label-sm text-light-on-surface-variant italic">{triage.disclaimer}</p>
                </motion.div>
              )}
              </AnimatePresence>
            </div>
            {/* Right: Upcoming Appointment & Emergency */}
            <div className="lg:col-span-5 flex flex-col gap-6">
              <article className="bg-light-surface-card border border-light-outline-variant rounded-lg p-6 shadow-sm flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-label-md text-light-on-surface-variant">Lịch hẹn sắp tới</span>
                    <h2 className="font-headline text-title-lg text-light-on-surface mt-0.5">
                      {upcoming ? `Khám ${upcoming.specialtyName}` : 'Chưa có lịch hẹn sắp tới'}
                    </h2>
                  </div>
                  {upcoming && (
                    <span className="px-3 py-1 rounded-full bg-info-container text-on-info-container text-label-md">{upcoming.status}</span>
                  )}
                </div>
                {upcoming ? (
                  <>
                    <div className="grid grid-cols-2 gap-3 p-3.5 rounded-md bg-light-surface border border-light-outline-variant">
                      <div>
                        <span className="text-label-md text-light-on-surface-variant block">Mã đặt lịch</span>
                        <span className="font-mono text-mono-md text-light-primary tabular-nums">{upcoming.bookingCode}</span>
                      </div>
                      <div>
                        <span className="text-label-md text-light-on-surface-variant block">Thời gian</span>
                        <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
                          {new Date(upcoming.slotStart).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })} • {new Date(upcoming.slotStart).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false })}
                        </span>
                      </div>
                    </div>
                    <p className="text-body-sm text-light-on-surface-variant">{upcoming.doctorName}</p>
                  </>
                ) : (
                  <p className="text-body-sm text-light-on-surface-variant">Đặt lịch trực tuyến theo khung giờ thực tế để không phải chờ đợi.</p>
                )}
                <div className="flex items-center gap-3 pt-1">
                  <a href="#/lich-hen" className="flex-1 py-2 px-4 rounded border border-light-outline-variant text-center font-label text-label-lg text-light-on-surface hover:bg-light-surface-muted transition-colors">
                    Quản lý lịch hẹn
                  </a>
                  <a href="#/ho-so" className="flex-1 py-2 px-4 rounded bg-light-primary-container text-light-on-primary-container text-center font-label text-label-lg hover:bg-info-container transition-colors">
                    Hồ sơ sức khỏe
                  </a>
                </div>
              </article>
              <article className="bg-rose-container border border-rose-alert rounded-lg p-5 flex flex-col gap-2.5">
                <div className="flex items-center gap-2 text-on-rose-container">
                  <span className="material-symbols-outlined text-title-lg text-rose-alert" aria-hidden="true">local_hospital</span>
                  <h3 className="font-headline text-title-md">Khi nào cần gọi cấp cứu 115 ngay?</h3>
                </div>
                <ul className="text-body-sm text-on-rose-container list-disc pl-5 flex flex-col gap-1">
                  <li>Đau thắt ngực lan lên vai trái, hàm hoặc sau lưng</li>
                  <li>Khó thở đột ngột, tím tái, vã mồ hôi lạnh</li>
                  <li>Tê yếu mặt/tay chân một bên hoặc nói ngọng</li>
                </ul>
              </article>
            </div>
          </section>
          {/* Specialties Section */}
          <section className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-headline text-headline-md text-light-on-surface">Chuyên khoa nổi bật</h2>
                <p className="text-body-sm text-light-on-surface-variant">Chọn nhanh chuyên khoa để xem lịch bác sĩ và khung giờ trống</p>
              </div>
              <a href="#/dat-lich" className="text-label-lg text-light-primary hover:underline flex items-center gap-1">
                <span>Xem tất cả lịch khám</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">arrow_forward</span>
              </a>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {(specialties.length ? specialties : [
                { id: 1, code: 'CARDIOLOGY', name: 'Tim mạch', description: 'Tăng huyết áp, rối loạn nhịp, siêu âm tim' },
                { id: 2, code: 'GENERAL', name: 'Nội tổng quát', description: 'Khám sức khỏe định kỳ, đái tháo đường, mỡ máu' },
              ]).map((sp) => (
                <a key={sp.id} href={`#/dat-lich?specialtyId=${sp.id}`} className="bg-light-surface-card border border-light-outline-variant rounded-lg p-5 hover:border-brand-blue transition-colors flex flex-col gap-3">
                  <span className="w-10 h-10 rounded-md bg-info-container text-on-info-container flex items-center justify-center">
                    <span className="material-symbols-outlined" aria-hidden="true">
                      {sp.code === 'CARDIOLOGY' ? 'cardiology' : sp.code === 'ENT' ? 'pulmonology' : 'stethoscope'}
                    </span>
                  </span>
                  <div>
                    <h3 className="font-headline text-title-md text-light-on-surface">{sp.name}</h3>
                    <p className="text-body-sm text-light-on-surface-variant mt-1">{sp.description}</p>
                  </div>
                  <span className="text-label-md text-light-primary mt-auto">Đặt lịch ngay →</span>
                </a>
              ))}
            </div>
          </section>
        </main>
        <footer className="py-5 px-6 border-t border-light-outline-variant bg-light-surface-card">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4 text-body-sm text-light-on-surface-variant">
            <span>© 2026 Phòng khám Đa khoa &amp; Tim mạch HeartCare AI</span>
            <span>Hotline: <span className="font-mono tabular-nums font-medium">1900 6868</span> • Cấp cứu: <span className="font-mono tabular-nums font-semibold text-light-error">115</span></span>
          </div>
        </footer>
      </div>
    </>
  );
}
