// In đơn thuốc: dựng HTML vào #hc-print-root (CSS @media print chỉ hiện vùng này) rồi gọi window.print().
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function printPrescription(record, patient) {
  let root = document.getElementById('hc-print-root');
  if (!root) { root = document.createElement('div'); root.id = 'hc-print-root'; document.body.appendChild(root); }
  const date = new Date(record.createdAt).toLocaleDateString('vi-VN');
  root.innerHTML = `
    <div style="max-width:720px;margin:0 auto">
      <div style="display:flex;justify-content:space-between;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px">
        <div><div style="font:700 20px 'Plus Jakarta Sans',sans-serif">♥ PHÒNG KHÁM HEARTCARE</div><div style="font-size:12px">Hệ thống đặt lịch phòng khám tích hợp AI</div></div>
        <div style="text-align:right;font-size:12px">Mã bệnh án: #${esc(record.id)}<br/>Mã lịch hẹn: ${esc(record.bookingCode)}<br/>Ngày khám: ${date}</div>
      </div>
      <h1 style="text-align:center;font:700 22px 'Plus Jakarta Sans',sans-serif;margin:8px 0 16px">ĐƠN THUỐC</h1>
      <table style="width:100%;font-size:13px;margin-bottom:12px"><tr>
        <td>Họ tên: <b>${esc(record.patientName || patient?.fullName)}</b></td>
        <td>Ngày sinh: ${patient?.dateOfBirth ? new Date(patient.dateOfBirth + 'T00:00:00').toLocaleDateString('vi-VN') : '……'}</td>
        <td>Giới tính: ${{ MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' }[patient?.gender] || '……'}</td>
      </tr><tr><td colspan="3">Dị ứng: ${esc(patient?.allergies || 'Không ghi nhận')}</td></tr></table>
      <p><b>Chẩn đoán:</b> ${esc(record.diagnosis)}</p>
      <table style="width:100%;border-collapse:collapse;margin:12px 0;font-size:13px">
        <thead><tr>${['STT', 'Tên thuốc', 'Liều', 'Cách dùng', 'Số ngày'].map((h) => `<th style="border:1px solid #94a3b8;padding:6px;text-align:left;background:#f1f5f9">${h}</th>`).join('')}</tr></thead>
        <tbody>${record.prescriptionItems.map((i, n) => `<tr>
          <td style="border:1px solid #94a3b8;padding:6px">${n + 1}</td>
          <td style="border:1px solid #94a3b8;padding:6px"><b>${esc(i.medicineName)}</b>${i.instructions ? `<br/><i style="font-size:12px">${esc(i.instructions)}</i>` : ''}</td>
          <td style="border:1px solid #94a3b8;padding:6px">${esc(i.dosage)}</td>
          <td style="border:1px solid #94a3b8;padding:6px">${esc(i.frequency)}</td>
          <td style="border:1px solid #94a3b8;padding:6px">${esc(i.durationDays)}</td></tr>`).join('')}</tbody>
      </table>
      ${record.clinicalNotes ? `<p><b>Lời dặn:</b> ${esc(record.clinicalNotes)}</p>` : ''}
      ${record.followUpDate ? `<p><b>Hẹn tái khám:</b> ${new Date(record.followUpDate + 'T00:00:00').toLocaleDateString('vi-VN')}</p>` : ''}
      <div style="display:flex;justify-content:flex-end;margin-top:36px;text-align:center;font-size:13px">
        <div>Ngày ${date}<br/><b>Bác sĩ khám bệnh</b><br/><br/><br/><br/>${esc(record.doctorName)}</div>
      </div>
      <p style="margin-top:28px;font-size:11px;color:#475569">Đơn thuốc điện tử in từ HeartCare. Khám lại ngay khi có dấu hiệu bất thường. Cấp cứu: 115.</p>
    </div>`;
  setTimeout(() => window.print(), 50);
}
