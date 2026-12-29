# HeartCare AI — React

11 màn hình từ bản thiết kế Stitch, dựng bằng **React 19 + Vite + Tailwind CSS 3 + React Router + Framer Motion**.

## Chạy

```bash
npm install
npm run dev        # mở http://localhost:5173
npm run build      # bản build ở thư mục dist/
```

Bấm **⌘K / Ctrl+K** (hoặc nút giữa đáy màn hình) để chuyển nhanh giữa các màn hình.

## Cấu trúc

- `src/pages/Scr01.jsx … Scr11.jsx` — 11 màn hình, giữ nguyên class Tailwind của Stitch
- `tailwind.config.js` — design tokens (màu, font, bo góc, spacing) của HeartCare
- `src/App.jsx` — routing, chuyển trang, bảng chuyển màn hình ⌘K
- `src/lib/fx.js` — hiệu ứng: xuất hiện dần, thẻ nổi, gợn sóng, đếm số, toast, thanh tiến trình
- `src/lib/scr01.js` — tab Đăng nhập/Đăng ký và slide tự chạy của SCR-01
- `scripts/convert.cjs` — script chuyển HTML Stitch → JSX (chạy lại nếu cập nhật thiết kế)

| Đường dẫn | Màn hình |
|---|---|
| `#/dang-nhap` | SCR-01 Đăng nhập / Đăng ký |
| `#/` | SCR-02 Trang chủ & AI Triage |
| `#/dat-lich` | SCR-03 Đặt lịch khám |
| `#/lich-hen` | SCR-04 Lịch hẹn của tôi |
| `#/ho-so` | SCR-05 Hồ sơ sức khỏe |
| `#/le-tan` | SCR-06 Bảng điều phối Lễ tân |
| `#/lich-bac-si` | SCR-07 Lịch bác sĩ & Bệnh nhân |
| `#/hang-doi` | SCR-08 Hàng đợi khám bệnh |
| `#/kham-benh` | SCR-09 Khám bệnh & Kê đơn |
| `#/quan-tri` | SCR-10 Quản trị Hệ thống & Nhân sự |
| `#/danh-muc` | SCR-11 Danh mục Phòng khám |
