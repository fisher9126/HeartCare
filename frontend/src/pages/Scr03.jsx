// SCR-03 Đặt lịch khám — HeartCare AI — nối API Backend
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { PatientHeader } from '../components/PatientHeader';
import { useAuth } from '../context/AuthContext';

export default function Scr03() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [specialties, setSpecialties] = useState([]);
  const [specialtyId, setSpecialtyId] = useState(searchParams.get('specialtyId') || '');
  const [doctors, setDoctors] = useState([]);
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const presetDoctorId = searchParams.get('doctorId');
  const presetSlot = searchParams.get('slot');
  const [expanded, setExpanded] = useState(null);
  const [date, setDate] = useState(() => {
    if (searchParams.get('date')) return searchParams.get('date');
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [slots, setSlots] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [symptomNote, setSymptomNote] = useState('');
  const [booked, setBooked] = useState(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/specialties').then((list) => {
      setSpecialties(list);
      // Đến từ AI Triage: ?specialtyCode=CARDIOLOGY → chọn sẵn chuyên khoa
      const code = searchParams.get('specialtyCode');
      const match = code && list.find((sp) => sp.code === code);
      if (match && !searchParams.get('specialtyId')) setSpecialtyId(String(match.id));
    }).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const url = specialtyId ? `/doctors?specialtyId=${specialtyId}` : '/doctors';
    api.get(url)
      .then((list) => {
        setDoctors(list);
        const preset = presetDoctorId && list.find((d) => String(d.id) === presetDoctorId);
        setSelectedDoctor(preset || list[0] || null);
      })
      .catch(() => {});
  }, [specialtyId]);

  useEffect(() => {
    if (!selectedDoctor || !date) {
      setSlots([]);
      return;
    }
    setLoadingSlots(true);
    setSelectedSlot(null);
    api.get(`/doctors/${selectedDoctor.id}/available-slots?date=${date}`)
      .then((list) => {
        setSlots(list);
        // Đến từ gợi ý "giờ khám sớm nhất": chọn sẵn slot
        const pre = presetSlot && list.find((x) => x.available && new Date(x.slotStart).getTime() === new Date(presetSlot).getTime());
        if (pre && String(selectedDoctor.id) === presetDoctorId) setSelectedSlot(pre);
      })
      .catch(() => setSlots([]))
      .finally(() => setLoadingSlots(false));
  }, [selectedDoctor, date]);

  const handleBook = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/dang-nhap');
      return;
    }
    if (!selectedDoctor || !selectedSlot) return;
    setError('');
    setSubmitting(true);
    try {
      const created = await api.post('/appointments', {
        doctorId: selectedDoctor.id,
        slotStart: selectedSlot.slotStart,
        symptomNote,
      });
      setBooked(created);
    } catch (err) {
      setError(err.message);
      const refreshed = await api.get(`/doctors/${selectedDoctor.id}/available-slots?date=${date}`).catch(() => []);
      setSlots(refreshed);
      setSelectedSlot(null);
    } finally {
      setSubmitting(false);
    }
  };

  const fmtTime = (iso) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });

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

        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg text-light-on-surface">Đặt lịch khám bệnh</h1>
            <p className="text-body-md text-light-on-surface-variant">Chọn chuyên khoa, bác sĩ và khung giờ còn trống (hệ thống tự động khóa slot theo lịch nghỉ bác sĩ BR-02 và chống trùng giờ R04).</p>
          </div>

          {booked ? (
            <div className="max-w-lg mx-auto bg-light-surface-card border border-light-outline-variant rounded-lg p-8 text-center flex flex-col gap-4 shadow-sm">
              <span className="material-symbols-outlined text-display-lg text-success-text mx-auto">check_circle</span>
              <h2 className="font-headline text-headline-md text-light-on-surface">Đặt lịch khám thành công!</h2>
              <div className="p-4 rounded-md bg-light-surface border border-light-outline-variant flex flex-col gap-1">
                <span className="text-label-md text-light-on-surface-variant">Mã đặt lịch</span>
                <span className="font-mono text-headline-md text-light-primary tabular-nums">{booked.bookingCode}</span>
                <span className="text-body-md text-light-on-surface mt-2">{booked.doctorName} • {booked.specialtyName}</span>
                <span className="font-mono text-mono-md text-light-on-surface-variant tabular-nums">
                  {fmtTime(booked.slotStart)} • {new Date(booked.slotStart).toLocaleDateString('vi-VN')}
                </span>
              </div>
              <div className="flex gap-3">
                <a href="#/lich-hen" className="flex-1 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg text-center">Xem lịch hẹn của tôi</a>
                <button type="button" onClick={() => setBooked(null)} className="flex-1 py-2.5 rounded border border-light-outline-variant font-label text-label-lg">Đặt lịch khác</button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleBook} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column */}
              <div className="lg:col-span-8 flex flex-col gap-6">
                <section className="bg-light-surface-card border border-light-outline-variant rounded-lg p-6 flex flex-col gap-5">
                  <h2 className="font-headline text-title-lg text-light-on-surface">1. Chọn Chuyên khoa &amp; Bác sĩ</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-label-md text-light-on-surface">Chuyên khoa</span>
                      <select
                        value={specialtyId}
                        onChange={(e) => setSpecialtyId(e.target.value)}
                        className="w-full rounded border-light-outline-variant bg-light-surface-card text-body-md text-light-on-surface focus:border-light-primary focus:ring-light-primary"
                      >
                        <option value="">Tất cả chuyên khoa</option>
                        {specialties.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-label-md text-light-on-surface">Ngày khám</span>
                      <input
                        type="date"
                        value={date}
                        min={new Date().toISOString().slice(0, 10)}
                        onChange={(e) => setDate(e.target.value)}
                        className="w-full rounded border-light-outline-variant bg-light-surface-card text-body-md text-light-on-surface font-mono tabular-nums focus:border-light-primary focus:ring-light-primary"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {doctors.map((d) => {
                      const active = selectedDoctor?.id === d.id;
                      return (
                        <div
                          key={d.id}
                          onClick={() => setSelectedDoctor(d)}
                          className={`p-4 rounded-md border flex items-start justify-between gap-3 cursor-pointer transition-colors ${
                            active
                              ? 'bg-light-primary-container border-brand-blue'
                              : 'bg-light-surface border-light-outline-variant hover:border-brand-blue'
                          }`}
                        >
                          <div className="flex flex-col gap-1">
                            <span className={`text-label-md ${active ? 'text-light-primary' : 'text-light-on-surface-variant'}`}>
                              {active ? 'Đang chọn' : 'Bác sĩ'}
                            </span>
                            <h3 className={`font-headline text-title-md ${active ? 'text-light-on-primary-container' : 'text-light-on-surface'}`}>
                              {d.fullName}
                            </h3>
                            <p className={`text-body-sm ${active ? 'text-light-on-primary-container' : 'text-light-on-surface-variant'}`}>
                              {d.specialtyName} • {d.degree ? `${d.degree} • ` : ''}{d.experienceYears} năm KN • {d.slotDurationMinutes} phút/ca
                            </p>
                            {d.bio && (
                              <p className={`text-body-sm ${active ? 'text-light-on-primary-container/80' : 'text-light-on-surface-variant'} ${expanded === d.id ? '' : 'line-clamp-1'}`}>{d.bio}</p>
                            )}
                            {d.bio && (
                              <button type="button" onClick={(e) => { e.stopPropagation(); setExpanded(expanded === d.id ? null : d.id); }} className="self-start text-label-md text-light-primary hover:underline">
                                {expanded === d.id ? 'Thu gọn' : 'Xem giới thiệu bác sĩ'}
                              </button>
                            )}
                          </div>
                          <span className={`material-symbols-outlined ${active ? 'text-light-primary' : 'text-light-on-surface-variant'}`} aria-hidden="true">
                            {active ? 'check_circle' : 'stethoscope'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Step 2: Slots */}
                <section className="bg-light-surface-card border border-light-outline-variant rounded-lg p-6 flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-headline text-title-lg text-light-on-surface">2. Chọn khung giờ trống</h2>
                    <div className="flex items-center gap-4 text-label-md text-light-on-surface-variant">
                      <span>□ Trống</span>
                      <span className="text-light-primary">■ Đang chọn</span>
                      <span className="opacity-50">× Đã kín</span>
                    </div>
                  </div>
                  {loadingSlots ? (
                    <p className="text-body-sm text-light-on-surface-variant py-4">Đang tải khung giờ...</p>
                  ) : slots.length === 0 ? (
                    <p className="text-body-sm text-light-on-surface-variant py-4">Bác sĩ không có lịch làm việc hoặc nghỉ phép vào ngày này.</p>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                      {slots.map((s) => {
                        const isSel = selectedSlot?.slotStart === s.slotStart;
                        return (
                          <button
                            key={s.slotStart}
                            type="button"
                            disabled={!s.available}
                            onClick={() => setSelectedSlot(s)}
                            className={`py-2.5 px-3 rounded font-mono text-mono-md tabular-nums border transition-colors ${
                              !s.available
                                ? 'bg-light-surface-muted text-light-on-surface-variant/50 border-light-outline-variant cursor-not-allowed'
                                : isSel
                                ? 'bg-light-primary text-light-on-primary border-light-primary'
                                : 'bg-light-surface-card text-light-on-surface border-light-outline-variant hover:border-brand-blue'
                            }`}
                          >
                            {fmtTime(s.slotStart)}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <label className="flex flex-col gap-1.5 pt-2">
                    <span className="text-label-md text-light-on-surface">Ghi chú triệu chứng cho bác sĩ</span>
                    <textarea
                      rows={2}
                      value={symptomNote}
                      onChange={(e) => setSymptomNote(e.target.value)}
                      placeholder="Mô tả ngắn gọn lý do khám..."
                      className="w-full rounded border-light-outline-variant bg-light-surface text-body-md text-light-on-surface"
                    />
                  </label>
                </section>
              </div>

              {/* Right Column: Booking Summary */}
              <aside className="lg:col-span-4 bg-light-surface-card border border-light-outline-variant rounded-lg p-6 shadow-sm flex flex-col gap-4 sticky top-24">
                <h2 className="font-headline text-title-lg text-light-on-surface">Tóm tắt lịch hẹn</h2>
                <div className="p-4 rounded-md bg-light-surface border border-light-outline-variant flex flex-col gap-2 text-body-sm">
                  <div className="flex justify-between">
                    <span className="text-light-on-surface-variant">Bác sĩ:</span>
                    <span className="font-semibold text-light-on-surface">{selectedDoctor?.fullName || '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-light-on-surface-variant">Chuyên khoa:</span>
                    <span className="font-semibold text-light-on-surface">{selectedDoctor?.specialtyName || '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-light-on-surface-variant">Ngày khám:</span>
                    <span className="font-mono font-semibold tabular-nums">{date}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-light-on-surface-variant">Khung giờ:</span>
                    <span className="font-mono font-semibold text-light-primary tabular-nums">
                      {selectedSlot ? fmtTime(selectedSlot.slotStart) : 'Chưa chọn'}
                    </span>
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded bg-light-error-container text-body-sm text-light-on-error-container">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!selectedSlot || submitting}
                  className="w-full py-3 px-5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-brand-blue transition-colors disabled:opacity-50"
                >
                  {submitting ? 'Đang xác nhận...' : 'Xác nhận đặt lịch'}
                </button>
              </aside>
            </form>
          )}
        </main>
      </div>
    </>
  );
}
