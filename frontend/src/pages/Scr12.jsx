// SCR-12 Tổng quan & Thống kê (ADMIN) — bố cục theo màn "Overview" trong video tham khảo:
// thẻ KPI có sparkline + % so với kỳ trước, biểu đồ vùng kỳ này/kỳ trước, donut, biểu đồ cột, xếp hạng.
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { StaffLayout } from '../components/StaffSidebar';
import { AreaChart, BarChart, Donut, HBarList, KpiCard } from '../components/charts';
import { Alert, Button, Card, CountUp, Icon, PageHeader, Segmented, Skeleton } from '../components/ui';
import { api } from '../lib/api';
import { STATUS } from '../lib/format';
import { useAuth } from '../context/AuthContext';

const C = {
  blue: 'rgb(var(--hc-brand-blue))',
  teal: 'rgb(var(--hc-clinical-teal))',
  rose: 'rgb(var(--hc-rose-alert))',
  amber: 'rgb(var(--hc-warning))',
  green: 'rgb(var(--hc-success))',
  gray: 'rgb(var(--hc-light-outline))',
  indigo: '#6366f1',
};
const STATUS_COLOR = { BOOKED: C.blue, CHECKED_IN: C.amber, IN_PROGRESS: C.teal, COMPLETED: C.green, CANCELLED: C.gray };

const sum = (a) => a.reduce((x, y) => x + y, 0);
const pct = (cur, prev) => (prev === 0 ? (cur === 0 ? 0 : 100) : ((cur - prev) / prev) * 100);
const shortDate = (d, long) => {
  const dt = new Date(d + 'T00:00:00');
  return long ? dt.toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit' }) : `${dt.getDate()}/${dt.getMonth() + 1}`;
};

function Panel({ title, subtitle, children, action, className = '' }) {
  return (
    <Card className={`p-5 flex flex-col gap-4 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-headline text-title-md text-light-on-surface">{title}</h2>
          {subtitle && <p className="text-body-sm text-light-on-surface-variant">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

export default function Scr12() {
  const { user } = useAuth();
  const [days, setDays] = useState(14);
  const [cur, setCur] = useState(null);
  const [cmp, setCmp] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setCur(null); setCmp(null); setError('');
    Promise.all([api.get(`/admin/stats?days=${days}`), api.get(`/admin/stats?days=${days * 2}`)])
      .then(([a, b]) => { setCur(a); setCmp(b); })
      .catch((e) => setError(e.message));
  }, [days]);

  const series = useMemo(() => {
    if (!cmp) return null;
    const prev = cmp.daily.slice(0, days);
    const now = cmp.daily.slice(days);
    return {
      labels: now.map((d) => d.date),
      booked: now.map((d) => d.booked),
      completed: now.map((d) => d.completed),
      cancelled: now.map((d) => d.cancelled),
      prevBooked: prev.map((d) => d.booked),
      prevCompleted: prev.map((d) => d.completed),
      prevCancelled: prev.map((d) => d.cancelled),
    };
  }, [cmp, days]);

  const loading = !cur || !series;
  const hour = new Date().getHours();
  const greet = hour < 11 ? 'Chào buổi sáng' : hour < 14 ? 'Chào buổi trưa' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';

  return (
    <StaffLayout subtitle="Admin Workspace">
      <PageHeader
        crumbs={['Quản trị', 'Tổng quan']}
        title={`${greet}, ${user?.fullName || ''}`}
        description={cur ? `${new Date(cur.fromDate).toLocaleDateString('vi-VN')} – ${new Date(cur.toDate).toLocaleDateString('vi-VN')} · Asia/Ho_Chi_Minh` : 'Đang tải số liệu…'}
        actions={
          <>
            <Segmented value={days} onChange={setDays} options={[{ value: 7, label: '7 ngày' }, { value: 14, label: '14 ngày' }, { value: 30, label: '30 ngày' }]} />
            <Button variant="outline" icon="print" onClick={() => window.print()}>In</Button>
          </>
        }
      />
      <Alert>{error}</Alert>

      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}</div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard label="Lượt đặt khám" icon="event_available" value={sum(series.booked)} delta={pct(sum(series.booked), sum(series.prevBooked))} spark={series.booked} color={C.blue} hint="Không tính lịch đã hủy" />
          <KpiCard label="Lượt khám hoàn thành" icon="task_alt" value={sum(series.completed)} delta={pct(sum(series.completed), sum(series.prevCompleted))} spark={series.completed} color={C.green} />
          <KpiCard label="Tỷ lệ hủy lịch" icon="event_busy" value={cur.appointments.cancelRate} decimals={1} suffix="%" deltaInverse
            delta={pct(sum(series.cancelled), sum(series.prevCancelled))} spark={series.cancelled} color={C.rose} />
          <KpiCard label="Bệnh nhân" icon="groups" value={cur.overview.activePatients} spark={series.booked.map((_, i) => sum(series.booked.slice(0, i + 1)))} color={C.teal} hint="Tổng hồ sơ bệnh nhân đang hoạt động" />
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Panel className="xl:col-span-8" title="Lượt đặt khám theo ngày" subtitle="Kỳ này so với kỳ trước (nét đứt) — rê chuột để xem chi tiết"
          action={!loading && (
            <div className="text-right">
              <p className="font-headline text-headline-md text-light-on-surface"><CountUp value={sum(series.booked)} /></p>
              <p className="text-body-sm text-light-on-surface-variant">kỳ trước {sum(series.prevBooked)}</p>
            </div>
          )}>
          {loading ? <Skeleton className="h-60" /> : (
            <>
              <div className="flex flex-wrap gap-4 text-body-sm text-light-on-surface-variant">
                <span className="flex items-center gap-1.5"><span className="w-3 h-1 rounded bg-brand-blue" />Kỳ này</span>
                <span className="flex items-center gap-1.5"><span className="w-3 border-t-2 border-dashed border-light-outline" />Kỳ trước</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-1 rounded bg-success" />Hoàn thành</span>
              </div>
              <AreaChart
                labels={series.labels}
                formatLabel={shortDate}
                series={[
                  { name: 'Kỳ trước', color: C.gray, values: series.prevBooked, dashed: true },
                  { name: 'Hoàn thành', color: C.green, values: series.completed },
                  { name: 'Đặt khám', color: C.blue, values: series.booked },
                ]}
              />
            </>
          )}
        </Panel>

        <Panel className="xl:col-span-4" title="Trạng thái lịch hẹn" subtitle={`Trong ${days} ngày`}>
          {loading ? <Skeleton className="h-60" /> : (
            <Donut
              stack
              centerLabel="lịch hẹn"
              data={Object.entries(cur.appointments.byStatus).map(([k, v]) => ({ name: STATUS[k]?.label || k, value: v, color: STATUS_COLOR[k] }))}
            />
          )}
        </Panel>

        <Panel className="xl:col-span-5" title="Hoàn thành & hủy theo ngày" subtitle="So sánh khối lượng khám thực tế">
          {loading ? <Skeleton className="h-52" /> : (
            <BarChart labels={series.labels} formatLabel={shortDate} series={[
              { name: 'Hoàn thành', color: C.green, values: series.completed },
              { name: 'Đã hủy', color: C.rose, values: series.cancelled },
            ]} />
          )}
        </Panel>

        <Panel className="xl:col-span-3" title="Theo chuyên khoa" subtitle="Lượt khám không tính lịch hủy">
          {loading ? <Skeleton className="h-52" /> : cur.bySpecialty.length ? (
            <HBarList items={cur.bySpecialty.map((s, i) => ({ name: s.name, value: s.count, color: [C.blue, C.teal, C.indigo, C.amber, C.rose][i % 5] }))} />
          ) : <p className="text-body-sm text-light-on-surface-variant">Chưa có dữ liệu.</p>}
        </Panel>

        <Panel className="xl:col-span-4" title="Hôm nay" subtitle="Tình hình vận hành tại quầy">
          {loading ? <Skeleton className="h-52" /> : (
            <div className="grid grid-cols-2 gap-3">
              {[
                ['event', 'Lịch hôm nay', cur.appointments.todayTotal, C.blue],
                ['hourglass_top', 'Đang chờ khám', cur.appointments.todayWaiting, C.amber],
                ['event_upcoming', '7 ngày tới', cur.appointments.upcoming7Days, C.teal],
                ['percent', 'Tỷ lệ hoàn thành', `${cur.appointments.completionRate}%`, C.green],
              ].map(([icon, label, v, color], i) => (
                <motion.div key={label} initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1, transition: { delay: 0.1 + i * 0.06 } }}
                  className="p-3 rounded-md bg-light-surface border border-light-outline-variant">
                  <Icon name={icon} className="text-[20px]" style={{ color }} />
                  <p className="font-headline text-headline-md text-light-on-surface mt-1">{typeof v === 'number' ? <CountUp value={v} /> : v}</p>
                  <p className="text-body-sm text-light-on-surface-variant">{label}</p>
                </motion.div>
              ))}
            </div>
          )}
        </Panel>

        <Panel className="xl:col-span-7" title="Hiệu suất bác sĩ" subtitle={`Trong ${days} ngày`}>
          {loading ? <Skeleton className="h-40" /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-body-md">
                <thead className="text-label-sm uppercase text-light-on-surface-variant border-b border-light-outline-variant">
                  <tr><th className="py-2">Bác sĩ</th><th className="py-2 text-right">Lượt khám</th><th className="py-2 text-right">Hoàn thành</th><th className="py-2 text-right">Hủy</th><th className="py-2 w-[30%]">Tỷ lệ hoàn thành</th></tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {cur.doctorLoad.map((d, i) => {
                    const rate = d.total ? Math.round((d.completed / d.total) * 100) : 0;
                    return (
                      <tr key={d.doctorId}>
                        <td className="py-2.5"><p className="font-medium text-light-on-surface">{d.doctorName}</p><p className="text-body-sm text-light-on-surface-variant">{d.specialtyName}</p></td>
                        <td className="py-2.5 text-right font-mono">{d.total}</td>
                        <td className="py-2.5 text-right font-mono text-success-text">{d.completed}</td>
                        <td className="py-2.5 text-right font-mono text-light-error">{d.cancelled}</td>
                        <td className="py-2.5 pl-4">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 rounded-full bg-light-surface-muted overflow-hidden">
                              <motion.div className="h-full rounded-full bg-success" initial={{ width: 0 }} animate={{ width: `${rate}%` }} transition={{ duration: 0.8, delay: i * 0.07 }} />
                            </div>
                            <span className="font-mono text-mono-sm w-10 text-right">{rate}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {cur.doctorLoad.length === 0 && <p className="text-body-sm text-light-on-surface-variant py-4">Chưa có lịch hẹn trong khoảng thời gian này.</p>}
            </div>
          )}
        </Panel>

        <Panel className="xl:col-span-5" title="Mô-đun AI" subtitle="Gợi ý chuyên khoa (F07) & Tóm tắt hồ sơ (F08)"
          action={<span className="w-9 h-9 rounded-md bg-warning-container text-on-warning-container flex items-center justify-center"><Icon name="auto_awesome" /></span>}>
          {loading ? <Skeleton className="h-40" /> : (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-3 gap-3 text-center">
                {[
                  ['Lượt gợi ý', cur.ai.triageTotal, ''],
                  ['Cảnh báo cấp cứu', cur.ai.emergencyCount, ''],
                  ['Tỷ lệ fallback', cur.ai.fallbackRate, '%'],
                  ['Độ trễ gợi ý TB', cur.ai.avgTriageLatencyMs, 'ms'],
                  ['Bản tóm tắt tạo mới', cur.ai.summaryGenerated, ''],
                  ['Độ trễ tóm tắt TB', cur.ai.avgSummaryLatencyMs, 'ms'],
                ].map(([l, v, s]) => (
                  <div key={l} className="p-2.5 rounded-md bg-light-surface border border-light-outline-variant">
                    <p className="font-headline text-title-lg text-light-on-surface"><CountUp value={v} suffix={s} decimals={s === '%' ? 1 : 0} /></p>
                    <p className="text-label-sm text-light-on-surface-variant">{l}</p>
                  </div>
                ))}
              </div>
              {cur.ai.topSuggestedSpecialties.length > 0 && (
                <div>
                  <p className="text-label-md uppercase text-light-on-surface-variant mb-2">Chuyên khoa AI gợi ý nhiều nhất</p>
                  <HBarList items={cur.ai.topSuggestedSpecialties.map((s) => ({ name: s.name, value: s.count }))} color={C.amber} />
                </div>
              )}
              {cur.ai.avgSummaryLatencyMs > 5000 && <Alert kind="warning">Độ trễ tóm tắt vượt mục tiêu 5 giây (NFR-02).</Alert>}
            </div>
          )}
        </Panel>

        <Panel className="xl:col-span-12" title="Quy mô hệ thống">
          {loading ? <Skeleton className="h-16" /> : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                ['badge', 'Tài khoản hoạt động', cur.overview.activeUsers],
                ['lock', 'Tài khoản bị khóa', cur.overview.lockedUsers],
                ['stethoscope', 'Bác sĩ', cur.overview.activeDoctors],
                ['category', 'Chuyên khoa', cur.overview.activeSpecialties],
                ['medication', 'Thuốc trong danh mục', cur.overview.activeMedicines],
                ['description', 'Bệnh án đã lưu', cur.overview.medicalRecords],
              ].map(([icon, l, v]) => (
                <div key={l} className="flex items-center gap-3 p-3 rounded-md bg-light-surface border border-light-outline-variant">
                  <Icon name={icon} className="text-light-primary" />
                  <div><p className="font-headline text-title-lg text-light-on-surface"><CountUp value={v} /></p><p className="text-label-sm text-light-on-surface-variant">{l}</p></div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </StaffLayout>
  );
}
