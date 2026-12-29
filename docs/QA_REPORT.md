# Báo cáo Kiểm thử Tự động (QA Report — STT 20, STT 24, STT 26)

- **Ngày thực hiện:** 29/12/2026
- **Môi trường:** Backend Spring Boot 3.4.3 (JDK 17, profile `local` H2) + LLM Gemini (`gemini-3.5-flash-lite`)
- **Script tái lập:** `python3 docs/qa_suite.py`

---

## 1. STT 20 — Bộ test case đánh giá AI Triage (`POST /api/v1/ai/triage`)

**Kết quả:** **12 / 12 PASS (100%)** · Trung bình: **1383.4 ms** · Tối đa: **2168.8 ms** · Fallback: **0 / 12**

| Mã TC | Chuyên khoa kỳ vọng | AI gợi ý | Cấp cứu (Kỳ vọng / Thực tế) | Fallback | Độ trễ (ms) | Kết quả |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| `TC-AI-01` | `CARDIOLOGY` | `CARDIOLOGY` | `true` / `true` | `false` | 2168.8 | PASS |
| `TC-AI-02` | `CARDIOLOGY` | `CARDIOLOGY` | `false` / `true` | `false` | 918.6 | PASS |
| `TC-AI-03` | `GENERAL` | `GENERAL` | `false` / `false` | `false` | 1163.8 | PASS |
| `TC-AI-04` | `GENERAL` | `GENERAL` | `false` / `false` | `false` | 1064.5 | PASS |
| `TC-AI-05` | `ENT` | `ENT` | `false` / `false` | `false` | 1043.6 | PASS |
| `TC-AI-06` | `ENT` | `ENT` | `false` / `false` | `false` | 1380.6 | PASS |
| `TC-AI-07` | `DERMATOLOGY` | `DERMATOLOGY` | `false` / `false` | `false` | 1394.8 | PASS |
| `TC-AI-08` | `DERMATOLOGY` | `DERMATOLOGY` | `false` / `false` | `false` | 1139.7 | PASS |
| `TC-AI-09` | `PEDIATRICS` | `PEDIATRICS` | `false` / `false` | `false` | 2005.2 | PASS |
| `TC-AI-10` | `PEDIATRICS` | `PEDIATRICS` | `false` / `false` | `false` | 1389.8 | PASS |
| `TC-AI-11` | `OPHTHALMOLOGY` | `OPHTHALMOLOGY` | `false` / `false` | `false` | 1720.7 | PASS |
| `TC-AI-12` | `OPHTHALMOLOGY` | `OPHTHALMOLOGY` | `false` / `false` | `false` | 1210.8 | PASS |

---

## 2. STT 24 — Đo kiểm độ trễ AI Tóm tắt hồ sơ (`< 5000ms` — `NFR-02`)

**Kết quả:** **100% đạt `< 5000ms`** cả khi gọi LLM lần đầu (Cold) lẫn khi đọc từ `ai_summary_cache` (Warm).

| `patientId` | Lần 1 (Cold — Wall / Server) | Cache hit? | Lần 2 (Warm — Wall / Server) | Cache hit? |
| :---: | :---: | :---: | :---: | :---: |
| `1` | 2413.3 ms / 2292 ms | `false` | 35.9 ms / 13 ms | `true` |
| `6` | 1534.1 ms / 1484 ms | `false` | 61.0 ms / 14 ms | `true` |
| `2` | 41.8 ms / 18 ms | `true` *(đã có cache trước đó)* | 26.9 ms / 10 ms | `true` |

---

## 3. STT 26 — Kiểm thử tải (Load Test) & Bảo mật cơ bản

### 3.1. Kiểm thử tải & Race Condition
- **Tra cứu slot trống (`GET /doctors/1/available-slots`, 100 requests / 20 luồng đồng thời):**
  - Thành công: **100 / 100 HTTP 200**
  - Độ trễ trung bình: **99.8 ms** · **p95: 382.2 ms** · **Max: 383.3 ms** (đạt `NFR-01 < 500ms`)
- **Kiểm thử tranh chấp đặt cùng 1 slot (`POST /appointments`, 15 luồng đồng thời):**
  - Thành công (`201 Created`): **1**
  - Chặn trùng (`409 SLOT_ALREADY_BOOKED`): **14**
  - Lỗi khác: **0** (đạt `R04` / `NFR-05`)

### 3.2. Checklist Bảo mật cơ bản (**6 / 6 PASS**)
| Hạng mục kiểm tra | Kỳ vọng | Thực tế | Kết quả |
| :--- | :---: | :---: | :---: |
| Gọi `/patients/me` không có JWT | `401` | `401` | PASS |
| Gửi JWT giả mạo / sai chữ ký | `401` | `401` | PASS |
| `PATIENT` gọi `/admin/stats` (leo thang đặc quyền) | `403` | `403` | PASS |
| `PATIENT` gọi `POST /doctors` với payload lỗi | `403` | `403` | PASS |
| Gửi input XSS / sai định dạng tới `/auth/register` | `400` (không `500`) | `400` | PASS |
| Đăng nhập sai mật khẩu | `401` | `401` | PASS |
