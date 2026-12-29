# TÀI LIỆU ĐẶC TẢ YÊU CẦU PHẦN MỀM (SRS)
## Hệ thống Đặt lịch Phòng khám tích hợp AI — **HeartCare**

- **Tên dự án:** HeartCare - Hệ thống đặt lịch phòng khám
- **Người thực hiện:** Nguyễn Quang Huy
- **Phiên bản tài liệu:** 1.2 (Bổ sung F10 AI kiểm tra đơn thuốc, F11 Dashboard & Nhật ký hệ thống, SCR-12, bảng `audit_logs`, đồng bộ phân quyền 4 vai trò)
- **Ngày lập:** 09/12/2026
- **Mã nguồn:** [https://github.com/fisher9126/HeartCare](https://github.com/fisher9126/HeartCare)

---

## 1. Giới thiệu

### 1.1. Mục đích
Tài liệu này mô tả chi tiết các yêu cầu chức năng, phi chức năng, mô hình dữ liệu và đặc tả API cho hệ thống **HeartCare** — nền tảng đặt lịch khám bệnh trực tuyến và quản lý khám chữa bệnh tại phòng khám đa khoa, có tích hợp mô-đun AI (LLM + JSON có cấu trúc) hỗ trợ gợi ý chuyên khoa và tóm tắt hồ sơ bệnh án.

Tài liệu là cơ sở thống nhất để thiết kế CSDL, lập trình Backend/Frontend, kiểm thử (QA) và viết báo cáo bảo vệ đồ án.

### 1.2. Phạm vi hệ thống
Hệ thống phục vụ quy trình khép kín tại một phòng khám:
1. Quản lý tài khoản và phân quyền 4 vai trò (**Bệnh nhân**, **Bác sĩ**, **Lễ tân**, **Quản trị viên**).
2. Quản lý hồ sơ sức khỏe bệnh nhân, danh mục chuyên khoa, bác sĩ, lịch làm việc theo tuần và danh mục thuốc.
3. Sinh khung giờ khám (slot) tự động và đặt lịch khám chống trùng giờ tuyệt đối ở tầng cơ sở dữ liệu.
4. Điều phối lịch hẹn (Check-in, Hủy, Đổi lịch) và ghi nhận kết quả khám, kê đơn thuốc điện tử.
5. Tích hợp AI (LLM) trả kết quả JSON được kiểm định chặt chẽ, kèm bộ lọc ẩn danh thông tin cá nhân (PII) và cơ chế dự phòng (Fallback) khi AI gặp sự cố: gợi ý chuyên khoa, tóm tắt hồ sơ, kiểm tra an toàn đơn thuốc.
6. Dashboard thống kê vận hành và nhật ký thao tác (audit log) cho quản trị viên.

### 1.3. Thuật ngữ và viết tắt
| Thuật ngữ | Giải thích |
| :--- | :--- |
| **RBAC** | Role-Based Access Control — Kiểm soát truy cập dựa trên vai trò |
| **JWT** | JSON Web Token — Chuẩn token xác thực người dùng |
| **Slot** | Một khung giờ khám cố định của bác sĩ (mặc định 30 phút) |
| **Race Condition** | Tình trạng tranh chấp khi nhiều người cùng đặt 1 slot tại cùng một thời điểm |
| **LLM** | Large Language Model — Mô hình ngôn ngữ lớn (OpenAI API) |
| **PII** | Personally Identifiable Information — Thông tin định danh cá nhân (Tên, SĐT, CCCD, Địa chỉ) |
| **Fallback** | Phương án dự phòng tự động chuyển sang luồng thủ công khi AI lỗi/timeout |

---

## 2. Mô tả tổng quan

### 2.1. Các tác nhân (Actors)
| Tác nhân | Vai trò trong hệ thống |
| :--- | :--- |
| **Bệnh nhân (`PATIENT`)** | Đăng ký/đăng nhập, cập nhật hồ sơ sức khỏe cá nhân, sử dụng AI gợi ý chuyên khoa, tìm bác sĩ & đặt/hủy/đổi lịch khám, xem lịch sử khám & đơn thuốc. |
| **Bác sĩ (`DOCTOR`)** | Xem hàng đợi & lịch hẹn sắp tới, xem lịch làm việc của mình, xem AI tóm tắt và lịch sử khám (chỉ bệnh nhân có lịch hẹn với mình), ghi nhận chẩn đoán, kê đơn có AI kiểm tra an toàn, sửa bệnh án trong 24h. |
| **Lễ tân (`RECEPTIONIST`)** | Điều phối lịch hẹn tại quầy: lọc theo ngày/bác sĩ/trạng thái, check-in, đặt lịch hộ, đổi lịch (giờ hoặc bác sĩ), hủy có lý do; tạo/sửa hồ sơ bệnh nhân; cấu hình ca làm việc & ngày nghỉ bác sĩ. |
| **Quản trị viên (`ADMIN`)** | Quản trị toàn hệ thống: dashboard thống kê, tài khoản nhân sự (tạo/sửa/khóa/đặt lại mật khẩu), chuyên khoa, bác sĩ, danh mục thuốc, vô hiệu hóa mềm/khôi phục bệnh án, xem nhật ký hệ thống. |
| **Hệ thống AI (`LLM Gateway`)** | Dịch vụ bên ngoài (OpenAI API) nhận dữ liệu đã ẩn danh PII và trả về JSON theo cấu trúc quy định. |

### 2.2. Kiến trúc & Công nghệ áp dụng
- **Frontend:** ReactJS (Vite) + Tailwind CSS.
- **Backend:** Java 21 + Spring Boot 3.x (Spring Web, Spring Security, Spring Data JPA, Jackson, Jakarta Bean Validation).
- **Cơ sở dữ liệu:** PostgreSQL 16 (sử dụng Transaction, Pessimistic Locking và Partial Unique Index).
- **AI Integration:** OpenAI API (Structured Outputs) gọi qua Spring `RestClient`.
- **Triển khai:** Docker & Docker Compose (`postgres`, `backend`, `frontend`).

### 2.3. Giả định & Ràng buộc
1. **Ràng buộc y khoa (`R02`):** Mọi kết quả gợi ý chuyên khoa từ AI **không phải là chẩn đoán y khoa**. Giao diện bắt buộc hiển thị cảnh báo miễn trừ trách nhiệm và cảnh báo cấp cứu khi phát hiện triệu chứng nguy hiểm.
2. **Ràng buộc bảo mật PII (`R03`):** Không gửi thông tin định danh cá nhân (họ tên, SĐT, email, CCCD, địa chỉ) sang LLM API bên ngoài.
3. **Ràng buộc đồng thời (`R04`):** Tại một thời điểm, một bác sĩ chỉ có tối đa 1 lịch hẹn đang hoạt động (`status <> 'CANCELLED'`) cho cùng một khung giờ (`slot_start`).

### 2.4. Sơ đồ Use Case tổng quan

```mermaid
flowchart LR
    P["Bệnh nhân (PATIENT)"]
    D["Bác sĩ (DOCTOR)"]
    R["Lễ tân (RECEPTIONIST)"]
    A["Quản trị viên (ADMIN)"]
    AI["LLM Gateway (OpenAI)"]

    P --> UC1["Đăng ký / Đăng nhập & Hồ sơ cá nhân"]
    P --> UC2["AI Gợi ý chuyên khoa từ triệu chứng"]
    P --> UC3["Tìm bác sĩ, xem slot trống & Đặt/Hủy/Đổi lịch"]
    P --> UC4["Xem lịch sử khám & Đơn thuốc"]

    D --> UC5["Xem hàng đợi bệnh nhân đã Check-in"]
    D --> UC6["Xem AI Tóm tắt hồ sơ bệnh án"]
    D --> UC7["Khám bệnh, Chẩn đoán & Kê đơn thuốc"]
    D --> UC12["AI Kiểm tra an toàn đơn thuốc"]

    R --> UC8["Quản lý Hồ sơ bệnh nhân & Lịch làm việc / Ngày nghỉ bác sĩ"]
    R --> UC9["Check-in, Điều phối & Hủy/Đổi lịch"]

    A --> UC10["Quản lý Tài khoản nhân sự (Users & RBAC)"]
    A --> UC11["Quản lý Chuyên khoa, Bác sĩ, Thuốc & Xóa mềm bệnh án"]
    A --> UC13["Dashboard thống kê & Nhật ký hệ thống"]

    UC2 -.->|"Ẩn danh PII + JSON"| AI
    UC6 -.->|"Ẩn danh PII + Cache"| AI
    UC12 -.->|"Rule engine + LLM (tùy chọn)"| AI
```

### 2.5. Danh sách màn hình (Screen List — phục vụ Figma & ReactJS)

| Mã MH | Tên màn hình | Route dự kiến | Vai trò | Chức năng chính |
| :--- | :--- | :--- | :--- | :--- |
| `SCR-01` | Đăng nhập / Đăng ký | `/login`, `/register` | Public | Form đăng nhập, đăng ký tài khoản bệnh nhân |
| `SCR-02` | Trang chủ & AI Triage | `/` | Public / `PATIENT` | Giới thiệu phòng khám, ô nhập triệu chứng để AI gợi ý chuyên khoa + cảnh báo cấp cứu |
| `SCR-03` | Đặt lịch khám | `/booking` | `PATIENT` | Chọn chuyên khoa, bác sĩ, ngày khám, chọn slot trống, nhập ghi chú & nhận `booking_code` |
| `SCR-04` | Lịch hẹn của tôi | `/my-appointments` | `PATIENT` | Xem danh sách lịch đã đặt, trạng thái, hủy lịch hoặc đổi lịch |
| `SCR-05` | Hồ sơ sức khỏe & Lịch sử khám | `/my-profile` | `PATIENT` | Cập nhật nhóm máu, dị ứng, tiền sử bệnh; xem chi tiết bệnh án & đơn thuốc cũ |
| `SCR-06` | Bảng điều phối Lễ tân | `/reception/appointments` | `RECEPTIONIST` | Lọc lịch hẹn theo ngày/bác sĩ, bấm Check-in, hỗ trợ đặt/hủy/đổi lịch tại quầy |
| `SCR-07` | Quản lý Lịch bác sĩ & Bệnh nhân | `/reception/clinic` | `RECEPTIONIST` | Quản lý hồ sơ bệnh nhân, lịch làm việc (`doctor_schedules`) và ngày nghỉ đột xuất (`doctor_absences`) |
| `SCR-08` | Hàng đợi khám bệnh | `/doctor/queue` | `DOCTOR` | Danh sách bệnh nhân `CHECKED_IN` / `IN_PROGRESS` trong ngày |
| `SCR-09` | Màn hình Khám bệnh & Kê đơn | `/doctor/exam/:appointmentId` | `DOCTOR` | Khung **AI Tóm tắt hồ sơ**, form chẩn đoán, chọn thuốc từ danh mục & kê đơn, sửa bệnh án (`< 24h`) |
| `SCR-10` | Quản trị Hệ thống & Nhân sự | `/admin/users` | `ADMIN` | Tạo/sửa/khóa tài khoản (`DOCTOR`, `RECEPTIONIST`, `ADMIN`) và theo dõi log hệ thống |
| `SCR-12` | Tổng quan & Thống kê | `/thong-ke` | `ADMIN` | KPI có sparkline & % so với kỳ trước, biểu đồ đặt khám theo ngày, trạng thái lịch hẹn, hiệu suất bác sĩ, chỉ số mô-đun AI |
| `SCR-11` | Quản lý Danh mục Phòng khám | `/admin/catalog` | `ADMIN` | CRUD Chuyên khoa (`specialties`), Bác sĩ (`doctors`), Danh mục thuốc (`medicines`), xử lý vô hiệu hóa mềm bệnh án nhập nhầm |

---

## 3. Yêu cầu chức năng chi tiết

### 3.1. `F01` — Đăng nhập & Phân quyền (RBAC)
- **Mã yêu cầu:** `FR-01` | **Mục tiêu:** `M01` | **Ưu tiên:** Bắt buộc
- **Tác nhân:** Bệnh nhân, Bác sĩ, Lễ tân.
- **Mô tả chi tiết:**
  - **Đăng ký (`POST /api/v1/auth/register`):** Cho phép người dùng tự đăng ký tài khoản vai trò `PATIENT` với `email`, `phone`, `full_name`, `password`. Hệ thống tự động tạo bản ghi tương ứng trong bảng `patients`. Tài khoản `RECEPTIONIST`/`ADMIN` do `ADMIN` tạo tại SCR-10; tài khoản `DOCTOR` do `ADMIN` tạo tại SCR-11 (bắt buộc gắn chuyên khoa). Bệnh nhân đến quầy có thể được lễ tân tạo hồ sơ.
  - **Đăng nhập (`POST /api/v1/auth/login`):** Xác thực bằng `email` và `password` (mã hóa BCrypt). Trả về `accessToken` (JWT chứa `userId`, `role`) và thông tin cơ bản người dùng.
  - **Phân quyền:** Mỗi API endpoint kiểm tra chữ ký JWT và quyền `@PreAuthorize` tương ứng. Truy cập trái phép trả về HTTP `401 Unauthorized` hoặc `403 Forbidden`.
- **Tiêu chí nghiệm thu:**
  - Hỗ trợ đăng ký/đăng nhập JWT; phân quyền đúng 4 vai trò; tài khoản bị khóa trả `403 ACCOUNT_LOCKED`; chặn truy cập trái phép các API nội bộ.

---

### 3.2. `F02` — Quản lý Bệnh nhân & Hồ sơ sức khỏe
- **Mã yêu cầu:** `FR-02` | **Mục tiêu:** `M01` | **Ưu tiên:** Bắt buộc
- **Tác nhân:** Bệnh nhân, Lễ tân, Bác sĩ (chỉ xem).
- **Mô tả chi tiết:**
  - Bệnh nhân tự xem và cập nhật hồ sơ cá nhân: ngày sinh, giới tính, nhóm máu (`A`, `B`, `AB`, `O`, `Rh+/-`), tiền sử bệnh lý, danh sách dị ứng, số liên hệ khẩn cấp.
  - Lễ tân có thể tra cứu bệnh nhân theo tên/SĐT/email, tạo mới hoặc cập nhật hồ sơ cho bệnh nhân đến khám trực tiếp.
  - Validate định dạng số điện thoại (10 chữ số, bắt đầu bằng `0`), định dạng email hợp lệ, ngày sinh không vượt quá ngày hiện tại.
- **Tiêu chí nghiệm thu:**
  - Thêm/sửa/tra cứu hồ sơ bệnh nhân; lưu đầy đủ tiền sử bệnh, dị ứng, nhóm máu; kiểm tra hợp lệ SĐT/email.

---

### 3.3. `F03` — Quản lý Bác sĩ, Chuyên khoa & Lịch làm việc
- **Mã yêu cầu:** `FR-03` | **Mục tiêu:** `M01` | **Ưu tiên:** Bắt buộc
- **Tác nhân:** Lễ tân (quản trị), Bệnh nhân (tra cứu).
- **Mô tả chi tiết:**
  - **Quản lý Chuyên khoa:** Tạo, sửa, vô hiệu hóa (`is_active = false`) chuyên khoa (Tim mạch, Nội tổng quát, Tai Mũi Họng, Da liễu...).
  - **Quản lý Bác sĩ:** Gắn bác sĩ với 1 chuyên khoa, lưu bằng cấp, số năm kinh nghiệm, mô tả và thời lượng mỗi ca khám (`slot_duration_minutes`, mặc định `30` phút).
  - **Cấu hình Lịch làm việc (`doctor_schedules`):** Thiết lập ca làm việc theo thứ trong tuần (`day_of_week` 1–7), giờ bắt đầu (`start_time`) và giờ kết thúc (`end_time`), ví dụ Thứ 2: `08:00–12:00` và `13:30–17:00`.
  - **Thuật toán sinh Slot trống (`GET /api/v1/doctors/{id}/available-slots?date=YYYY-MM-DD`):**
    1. Lấy danh sách ca làm việc của bác sĩ ứng với thứ của `date`.
    2. Chia nhỏ từng ca theo `slot_duration_minutes` thành các khung `[slot_start, slot_end]`.
    3. Loại bỏ các slot ở quá khứ (nếu `date` là hôm nay) và các slot đã tồn tại trong `appointments` có `status <> 'CANCELLED'`.
    4. Trả về danh sách slot khả dụng kèm trạng thái `available: true/false`.
- **Tiêu chí nghiệm thu:**
  - CRUD chuyên khoa, bác sĩ; cấu hình ca làm việc theo ngày/khung giờ; hiển thị chính xác các slot còn trống.

---

### 3.4. `F04` — Đặt lịch khám theo slot trống (Chống trùng giờ)
- **Mã yêu cầu:** `FR-04` | **Mục tiêu:** `M02` | **Ưu tiên:** Bắt buộc
- **Tác nhân:** Bệnh nhân, Lễ tân.
- **Luồng chính:**
  1. Bệnh nhân chọn chuyên khoa (hoặc nhận gợi ý từ AI `F07`), chọn bác sĩ và ngày khám.
  2. Hệ thống hiển thị danh sách slot trống theo `F03`.
  3. Bệnh nhân chọn slot, nhập ghi chú triệu chứng (`symptom_note`) và bấm xác nhận đặt lịch.
  4. Backend mở **Database Transaction**, kiểm tra slot nằm trong giờ làm việc của bác sĩ và chưa có lịch hẹn hiệu lực, sinh mã xác nhận `booking_code` duy nhất (ví dụ: `HC-20261215-8F3A`), lưu bản ghi với `status = 'BOOKED'`.
  5. Trả về thông tin lịch hẹn và hiển thị mã xác nhận trên UI (kèm gửi email/thông báo nếu cấu hình SMTP).
- **Luồng ngoại lệ & Chống Race Condition (`R04`):**
  - Khi 2 bệnh nhân A và B bấm đặt cùng 1 bác sĩ và cùng `slot_start` tại cùng một mili-giây:
    - Tầng DB áp dụng **Partial Unique Index** `uq_doctor_slot_active (doctor_id, slot_start) WHERE status <> 'CANCELLED'`.
    - Giao dịch đến sau vi phạm ràng buộc duy nhất (`DataIntegrityViolationException`), Backend rollback transaction và trả về HTTP `409 Conflict` với thông báo *"Khung giờ này vừa được người khác đặt, vui lòng chọn khung giờ khác"*.
- **Tiêu chí nghiệm thu:**
  - Hiển thị đúng slot còn trống; đảm bảo 100% không trùng lịch khi test gửi đồng thời (concurrent requests); trả về mã xác nhận ngay khi đặt thành công.

---

### 3.5. `F05` — Quản lý trạng thái lịch hẹn (Check-in / Hủy / Đổi lịch)
- **Mã yêu cầu:** `FR-05` | **Mục tiêu:** `M02` | **Ưu tiên:** Bắt buộc
- **Tác nhân:** Lễ tân, Bác sĩ, Bệnh nhân.
- **Vòng đời trạng thái lịch hẹn (State Machine):**
  ```
  BOOKED ──(Lễ tân Check-in)──▶ CHECKED_IN ──(Bác sĩ gọi khám)──▶ IN_PROGRESS ──(Hoàn tất đơn)──▶ COMPLETED
     │                               │
     └──(Bệnh nhân / Lễ tân Hủy)─────┴──▶ CANCELLED (trả lại slot trống ngay lập tức)
  ```
- **Quy tắc nghiệp vụ:**
  - **Check-in (`PATCH /api/v1/appointments/{id}/check-in`):** Chỉ `RECEPTIONIST` thực hiện khi lịch ở trạng thái `BOOKED`; ghi nhận `checked_in_at`.
  - **Hủy lịch (`PATCH /api/v1/appointments/{id}/cancel`):** Cho phép khi trạng thái là `BOOKED` hoặc `CHECKED_IN`. Bắt buộc nhập `cancel_reason`. Ngay khi chuyển sang `CANCELLED`, nhờ Partial Unique Index (`WHERE status <> 'CANCELLED'`), slot đó tự động trống trở lại cho người khác đặt.
  - **Đổi lịch (`POST /api/v1/appointments/{id}/reschedule`):** Thực hiện trong 1 Transaction: hủy lịch cũ (hoặc đánh dấu hủy) và tạo lịch mới ở slot mới với `rescheduled_from_id` trỏ về lịch cũ; áp dụng đầy đủ cơ chế chống trùng slot.
  - Mọi chuyển trạng thái sai quy tắc (ví dụ: `COMPLETED` → `CANCELLED`) bị từ chối với HTTP `400 Bad Request`.
- **Tiêu chí nghiệm thu:**
  - Chuyển trạng thái đúng quy tắc; trả lại slot trống ngay khi hủy lịch; lưu lịch sử đổi lịch.

---

### 3.6. `F06` — Ghi nhận kết quả khám & Đơn thuốc
- **Mã yêu cầu:** `FR-06` | **Mục tiêu:** `M02` | **Ưu tiên:** Bắt buộc
- **Tác nhân:** Bác sĩ (ghi nhận), Bệnh nhân (xem lại).
- **Mô tả chi tiết:**
  - Khi lịch hẹn ở trạng thái `CHECKED_IN` hoặc `IN_PROGRESS`, bác sĩ mở màn hình khám bệnh:
    - Nhập triệu chứng thực tế, chẩn đoán (`diagnosis` — bắt buộc), ghi chú lâm sàng (`clinical_notes`) và ngày tái khám (`follow_up_date`).
    - Kê đơn thuốc: chọn thuốc từ danh mục `medicines` (hỗ trợ tìm kiếm/autocomplete) hoặc nhập tay nếu ngoài danh mục; điền liều dùng (`dosage`), tần suất (`frequency`), số ngày (`duration_days`) và hướng dẫn (`instructions`).
    - Hệ thống lưu `medicine_id` (nếu có) và snapshot `medicine_name` vào `prescription_items` để đảm bảo đơn thuốc lịch sử không bị thay đổi nếu danh mục thuốc được sửa sau này.
  - Lưu kết quả khám sẽ tự động chuyển trạng thái `appointments.status` sang `COMPLETED`.
  - **Chỉnh sửa & Hủy bệnh án (Full CRUD có kiểm soát):**
    - Chỉ chính bác sĩ đã tạo bệnh án (`record.doctor_id == currentDoctor.id`) mới được phép cập nhật (`PUT`) trong vòng **24 giờ** kể từ lúc tạo; sau 24 giờ hồ sơ tự động khóa để đảm bảo tính pháp lý.
    - Không cho phép xóa cứng (`hard delete`) hồ sơ bệnh án đã lưu; thao tác `DELETE` chỉ thực hiện vô hiệu hóa mềm hoặc do `RECEPTIONIST`/quản trị xử lý khi có sai sót nhập nhầm, kèm lý do.
  - Bệnh nhân xem lại toàn bộ danh sách các lần đã khám, chi tiết chẩn đoán và đơn thuốc trên giao diện cá nhân.
- **Tiêu chí nghiệm thu:**
  - Lưu kết quả khám gắn đúng với 1 lịch hẹn; kê đơn gồm tên thuốc, liều dùng, số ngày; bệnh nhân xem lại được chi tiết lịch sử khám & đơn thuốc.

---

### 3.7. `F07` — AI Gợi ý chuyên khoa từ triệu chứng (LLM + JSON)
- **Mã yêu cầu:** `FR-07` | **Mục tiêu:** `M03` | **Ưu tiên:** Bắt buộc
- **Tác nhân:** Bệnh nhân.
- **Mô tả chi tiết:**
  - Bệnh nhân nhập mô tả triệu chứng bằng tiếng Việt tự nhiên (ví dụ: *"Tôi bị đau nhói ngực trái, khó thở khi leo cầu thang từ tối qua"*).
  - Hệ thống xử lý qua lớp an toàn `F09` (ẩn danh PII → gọi LLM kèm danh sách chuyên khoa hiện có của phòng khám → ép định dạng JSON).
  - **Cấu trúc JSON đầu ra bắt buộc:**
    ```json
    {
      "suggestedSpecialtyCode": "CARDIOLOGY",
      "suggestedSpecialtyName": "Tim mạch",
      "confidence": "HIGH",
      "priorityLevel": "URGENT",
      "isEmergency": true,
      "reasoning": "Triệu chứng đau ngực trái kèm khó thở cần được bác sĩ chuyên khoa Tim mạch kiểm tra sớm.",
      "disclaimer": "Thông tin chỉ mang tính chất gợi ý chuyên khoa, không thay thế chẩn đoán y khoa."
    }
    ```
  - Nếu `isEmergency = true`, UI hiển thị banner cảnh báo đỏ nổi bật: khuyến cáo đến cơ sở cấp cứu gần nhất hoặc gọi `115` ngay lập tức.
  - Nút **"Đặt lịch ngay với chuyên khoa này"** điều hướng sang màn hình đặt lịch `F04` đã lọc sẵn chuyên khoa được gợi ý.
- **Tiêu chí nghiệm thu:**
  - Trả về JSON đúng cấu trúc; luôn kèm cảnh báo miễn trừ trách nhiệm và cảnh báo cấp cứu khi có dấu hiệu nguy hiểm.

---

### 3.8. `F08` — AI Tóm tắt hồ sơ bệnh án cho bác sĩ
- **Mã yêu cầu:** `FR-08` | **Mục tiêu:** `M03` | **Ưu tiên:** Nên có
- **Tác nhân:** Bác sĩ.
- **Mô tả chi tiết:**
  - Trước khi gọi bệnh nhân vào khám, bác sĩ xem khung **"Tóm tắt AI"** trên màn hình khám bệnh.
  - Hệ thống tổng hợp tiền sử bệnh, dị ứng (`patients`) và tối đa 5 lần khám/đơn thuốc gần nhất (`medical_records`, `prescription_items`), ẩn danh toàn bộ PII, tính `source_hash` (SHA-256).
  - **Cơ chế Cache (`R07`):** Kiểm tra `ai_summary_cache` theo `(patient_id, source_hash)`. Nếu có cache khớp, trả về ngay lập tức (`< 50ms`). Nếu chưa có, gọi LLM API với prompt ngắn gọn, lưu cache và trả kết quả.
  - **Cấu trúc JSON đầu ra:**
    ```json
    {
      "allergiesHighlight": ["Penicillin"],
      "chronicConditions": ["Tăng huyết áp độ 2"],
      "recentMedications": ["Amlodipine 5mg (còn dùng đến 15/12)"],
      "clinicalSummary": "Bệnh nhân có tiền sử tăng huyết áp, dị ứng Penicillin; lần khám gần nhất ngày 10/11 ghi nhận huyết áp ổn định.",
      "attentionNotes": "Lưu ý kiểm tra lại huyết áp và tránh kê nhóm Beta-lactam."
    }
    ```
- **Tiêu chí nghiệm thu:**
  - Tổng hợp lịch sử khám thành JSON có cấu trúc; thời gian phản hồi thực tế **dưới 5 giây** (có đo log `latency_ms`).

---

### 3.9. `F09` — Validate JSON Schema, Fallback & Ẩn danh PII
- **Mã yêu cầu:** `FR-09` | **Mục tiêu:** `M03` | **Ưu tiên:** Bắt buộc
- **Tác nhân:** Hệ thống (Middleware / Service nội bộ).
- **Mô tả chi tiết:**
  1. **Bộ lọc ẩn danh PII (`PiiMaskingService` — `R03`):**
     - Trước khi gửi bất kỳ nội dung nào tới LLM, áp dụng Regex & quy tắc thay thế để che mờ:
       - Số điện thoại VN (`03x/05x/07x/08x/09x/+84...`) → `[PHONE]`
       - CCCD/CMND (9 hoặc 12 chữ số) → `[ID_NUMBER]`
       - Email → `[EMAIL]`
       - Tên riêng bệnh nhân (nếu có trong context) và địa chỉ chi tiết → `[PATIENT]` / `[ADDRESS]`.
  2. **Kiểm định JSON Schema (`R01`):**
     - Parse output từ LLM bằng **Jackson `ObjectMapper`** ánh xạ vào DTO Java có gắn **Jakarta Bean Validation** (`@NotBlank`, `@NotNull`, `@Pattern`).
     - Kiểm tra `suggestedSpecialtyName` có nằm trong danh sách chuyên khoa hợp lệ của DB hay không.
  3. **Retry & Fallback:**
     - Nếu LLM timeout (quá 8s), lỗi HTTP (429/5xx), hoặc JSON sai schema: hệ thống tự động **Retry tối đa 2 lần**.
     - Nếu vẫn thất bại: ghi nhận `used_fallback = true` vào `ai_triage_logs`, không làm crash ứng dụng, trả về phản hồi an toàn để UI hiển thị thông báo nhẹ nhàng và chuyển bệnh nhân sang **chọn chuyên khoa thủ công**.
- **Tiêu chí nghiệm thu:**
  - 100% PII mẫu bị loại bỏ trước khi gửi LLM; JSON sai cấu trúc bị chặn và retry/fallback mượt mà sang chọn thủ công.

---

### 3.10. `F10` — AI Kiểm tra an toàn đơn thuốc
- **Mã yêu cầu:** `FR-10` | **Mục tiêu:** `M03` | **Ưu tiên:** Nên có
- **Tác nhân:** Bác sĩ.
- **Mô tả chi tiết:**
  - Khi bác sĩ thêm/sửa thuốc trong đơn (SCR-09), hệ thống tự động gọi `POST /api/v1/ai/prescription-check` (debounce 700ms).
  - **Lớp 1 — Rule engine nội bộ (luôn chạy, < 50ms):** phân nhóm hoạt chất (Penicillin, Cephalosporin, NSAID, Statin, Macrolid, ACEi, ARB, chống đông...), đối chiếu:
    - **Dị ứng:** dị ứng của bệnh nhân × nhóm thuốc (nhóm chính → `HIGH`, dị ứng chéo → `MEDIUM`).
    - **Tương tác:** giữa các thuốc trong đơn và với thuốc bệnh nhân **đang dùng** (đơn cũ chưa hết số ngày điều trị).
    - **Trùng nhóm hoạt chất** trong cùng đơn.
  - **Lớp 2 — LLM (nếu cấu hình API key):** gửi tên thuốc, dị ứng, bệnh nền đã ẩn danh PII; JSON trả về được validate (`type`, `severity` ∈ `HIGH|MEDIUM|LOW`). Lỗi/timeout → chỉ dùng kết quả rule engine (`usedFallback = true`).
  - UI hiển thị thẻ cảnh báo theo mức độ, tô đỏ dòng thuốc vi phạm; nếu còn cảnh báo `HIGH` khi lưu, bắt buộc bác sĩ xác nhận "Vẫn lưu đơn thuốc".
- **Tiêu chí nghiệm thu:** kê Amoxicillin cho bệnh nhân dị ứng Penicillin → cảnh báo `HIGH`; Ibuprofen khi đang dùng Warfarin → cảnh báo tương tác `HIGH`; đơn an toàn → không cảnh báo.

---

### 3.11. `F11` — Dashboard thống kê & Nhật ký hệ thống
- **Mã yêu cầu:** `FR-11` | **Mục tiêu:** `M04` | **Ưu tiên:** Nên có
- **Tác nhân:** Quản trị viên.
- **Mô tả chi tiết:**
  - `GET /api/v1/admin/stats?days=N`: tổng quan (tài khoản, bệnh nhân, bác sĩ, chuyên khoa, thuốc, bệnh án), lịch hẹn theo trạng thái/ngày/chuyên khoa/bác sĩ, tỷ lệ hủy & hoàn thành, chỉ số AI (số lượt, tỷ lệ fallback, cảnh báo cấp cứu, độ trễ trung bình).
  - SCR-12 so sánh **kỳ này với kỳ trước** (gọi thêm `days = 2N`), hiển thị % thay đổi trên thẻ KPI.
  - **Audit log (`audit_logs`):** mọi thao tác nghiệp vụ quan trọng (đăng nhập/đăng nhập thất bại, tạo/sửa/khóa tài khoản, đặt/hủy/đổi lịch, check-in, tạo/sửa/vô hiệu bệnh án, CRUD danh mục, ca làm việc, ngày nghỉ, AI cảnh báo đơn thuốc) được ghi người thực hiện, vai trò, đối tượng, nội dung và thời điểm. Xem tại SCR-10 › Nhật ký hệ thống, lọc theo loại thao tác, từ khóa, khoảng thời gian.
- **Tiêu chí nghiệm thu:** dashboard hiển thị đúng số liệu theo khoảng 7/14/30 ngày; mọi thao tác trên đều xuất hiện trong nhật ký với đúng người thực hiện.

---

### 3.12. Quy tắc nghiệp vụ chi tiết (Business Rules)

| Mã | Quy tắc | Chi tiết áp dụng |
| :--- | :--- | :--- |
| `BR-01` | **Hạn chót tự hủy / đổi lịch** | Bệnh nhân chỉ được tự hủy hoặc đổi lịch **trước `slot_start` tối thiểu 2 giờ**. Nếu dưới 2 giờ, hệ thống khóa nút tự hủy trên UI và yêu cầu liên hệ Lễ tân xử lý. |
| `BR-02` | **Ngày nghỉ đột xuất của bác sĩ** | Nếu ngày khám nằm trong bảng `doctor_absences` (nghỉ phép/nghỉ lễ), thuật toán sinh slot trả về danh sách rỗng và không cho phép đặt mới trong khung thời gian nghỉ. |
| `BR-03` | **Gửi mã xác nhận đặt lịch (`F04`)** | Khi đặt lịch thành công, hệ thống sinh `booking_code` dạng `HC-YYYYMMDD-XXXX` hiển thị ngay trên màn hình xác nhận và gửi email bất đồng bộ (qua SMTP hoặc mock logger ở môi trường dev để không làm chậm API đặt lịch). |
| `BR-04` | **Khóa chỉnh sửa bệnh án sau 24h** | Bác sĩ tạo bệnh án chỉ được sửa (`PUT`) trong vòng **24 giờ** kể từ `created_at`. Quá 24 giờ, API từ chối sửa (`403` / `RECORD_EDIT_EXPIRED`). |
| `BR-05` | **Xóa mềm dữ liệu danh mục & nhân sự** | Chuyên khoa, bác sĩ, thuốc, bệnh nhân, tài khoản không xóa cứng (`DELETE` vật lý) khi đã phát sinh dữ liệu liên quan mà chuyển `is_active = false` để bảo toàn tính toàn vẹn lịch sử khám. |
| `BR-07` | **Ca làm việc không chồng lấn** | Các ca của cùng một bác sĩ trong cùng một thứ không được chồng giờ (`409 SCHEDULE_OVERLAP`); ca phải dài tối thiểu 1 slot khám. |
| `BR-08` | **Ngày nghỉ ảnh hưởng lịch đã đặt** | Khi tạo ngày nghỉ, API trả về danh sách lịch hẹn đang hoạt động rơi vào khoảng nghỉ để lễ tân liên hệ đổi lịch; slot trong khoảng nghỉ bị ẩn ngay. |
| `BR-09` | **Bệnh nhân không trùng giờ** | Một bệnh nhân không thể có 2 lịch hẹn hoạt động cùng `slot_start` (`409 PATIENT_SLOT_CONFLICT`). Bệnh nhân tự đổi lịch chỉ đổi giờ cùng bác sĩ; lễ tân được đổi cả bác sĩ. |
| `BR-10` | **Quyền xem hồ sơ của bác sĩ** | Bác sĩ chỉ xem lịch sử khám / AI tóm tắt / AI kiểm tra đơn của bệnh nhân **có lịch hẹn với mình** (nguyên tắc "cần biết"). |
| `BR-11` | **Vô hiệu hóa có điều kiện** | Không vô hiệu hóa bác sĩ còn lịch hẹn sắp tới; không vô hiệu hóa chuyên khoa còn bác sĩ hoạt động; vô hiệu bệnh án bắt buộc lý do ≥ 5 ký tự và có thể khôi phục. Admin không thể tự khóa hoặc tự đổi vai trò của mình. |
| `BR-06` | **Giới hạn đầu vào AI** | Mô tả triệu chứng ở `F07` tối thiểu `10` ký tự, tối đa `1000` ký tự. Rate limit cơ bản theo user (tối đa `10` lượt gọi AI/giờ/tài khoản) để chống spam quota token (`R07`). |

---

## 4. Yêu cầu phi chức năng (Non-Functional Requirements)

| Nhóm | Mã | Yêu cầu chi tiết |
| :--- | :--- | :--- |
| **Hiệu năng** | `NFR-01` | Các API CRUD và tra cứu slot trống phản hồi `< 500ms` trong điều kiện tải thông thường. |
| **Hiệu năng AI** | `NFR-02` | AI Tóm tắt hồ sơ (`F08`) phản hồi `< 5 giây`; AI Gợi ý chuyên khoa (`F07`) có timeout tối đa `8 giây/lần gọi`. |
| **Bảo mật** | `NFR-03` | Mật khẩu băm bằng `BCrypt`; JWT có thời hạn (`expiration`), khóa bí mật lưu qua biến môi trường (`.env`); không commit API Key LLM lên Git. |
| **Quyền riêng tư** | `NFR-04` | Không gửi PII sang LLM bên ngoài; log hệ thống chỉ lưu `masked_symptoms`. |
| **Toàn vẹn dữ liệu** | `NFR-05` | Thao tác đặt/đổi lịch chạy trong `@Transactional` với ràng buộc `uq_doctor_slot_active` chống Race Condition. |
| **Khả năng bảo trì** | `NFR-06` | Đóng gói bằng Docker Compose; phân tầng rõ ràng (`Controller → Service → Repository`); chuẩn hóa format lỗi JSON thống nhất (`GlobalExceptionHandler`). |

---

## 5. Thiết kế Cơ sở dữ liệu & Từ điển dữ liệu (13 bảng PostgreSQL)

```mermaid
erDiagram
    users ||--o| patients : "1-1"
    users ||--o| doctors : "1-1"
    specialties ||--o{ doctors : "1-N"
    doctors ||--o{ doctor_schedules : "1-N"
    doctors ||--o{ doctor_absences : "1-N"
    patients ||--o{ appointments : "1-N"
    doctors ||--o{ appointments : "1-N"
    appointments ||--o| medical_records : "1-1"
    medical_records ||--o{ prescription_items : "1-N"
    medicines ||--o{ prescription_items : "1-N"
    patients ||--o{ ai_triage_logs : "1-N"
    patients ||--o{ ai_summary_cache : "1-N"
    users ||--o{ audit_logs : "1-N"
```

### 5.1. Từ điển dữ liệu chi tiết & Validation Rules

1. **`users`** — Tài khoản & phân quyền (`F01`)
   - `id` (`BIGSERIAL PK`), `email` (`VARCHAR(150) UNIQUE NOT NULL`, định dạng email), `phone` (`VARCHAR(15) UNIQUE`, regex `^0[0-9]{9}$`), `password_hash` (`VARCHAR(255) NOT NULL`, mật khẩu gốc tối thiểu 8 ký tự), `full_name` (`VARCHAR(120) NOT NULL`), `role` (`VARCHAR(20) NOT NULL CHECK IN ('PATIENT','DOCTOR','RECEPTIONIST','ADMIN')`), `is_active` (`BOOLEAN NOT NULL DEFAULT TRUE`), `created_at`, `updated_at` (`TIMESTAMPTZ`).
2. **`patients`** — Hồ sơ sức khỏe (`F02`)
   - `id` (`BIGSERIAL PK`), `user_id` (`BIGINT UNIQUE NOT NULL FK → users.id`), `date_of_birth` (`DATE`, `<= CURRENT_DATE`), `gender` (`VARCHAR(10) CHECK IN ('MALE','FEMALE','OTHER')`), `blood_type` (`VARCHAR(5)`), `allergies` (`TEXT`), `medical_history` (`TEXT`), `emergency_contact` (`VARCHAR(150)`).
3. **`specialties`** — Chuyên khoa (`F03`)
   - `id` (`BIGSERIAL PK`), `code` (`VARCHAR(30) UNIQUE NOT NULL`), `name` (`VARCHAR(100) UNIQUE NOT NULL`), `description` (`TEXT`), `is_active` (`BOOLEAN NOT NULL DEFAULT TRUE`).
4. **`doctors`** — Bác sĩ (`F03`)
   - `id` (`BIGSERIAL PK`), `user_id` (`BIGINT UNIQUE NOT NULL FK → users.id`), `specialty_id` (`BIGINT NOT NULL FK → specialties.id`), `degree` (`VARCHAR(100)`), `experience_years` (`INT CHECK >= 0`), `bio` (`TEXT`), `slot_duration_minutes` (`INT NOT NULL DEFAULT 30 CHECK (slot_duration_minutes IN (15,20,30,45,60))`).
5. **`doctor_schedules`** — Ca làm việc cố định theo tuần (`F03`)
   - `id` (`BIGSERIAL PK`), `doctor_id` (`BIGINT NOT NULL FK → doctors.id`), `day_of_week` (`SMALLINT NOT NULL CHECK BETWEEN 1 AND 7`), `start_time` (`TIME NOT NULL`), `end_time` (`TIME NOT NULL CHECK (end_time > start_time)`), `is_active` (`BOOLEAN NOT NULL DEFAULT TRUE`).
6. **`doctor_absences`** — Ngày nghỉ đột xuất / nghỉ phép (`BR-02`)
   - `id` (`BIGSERIAL PK`), `doctor_id` (`BIGINT NOT NULL FK → doctors.id`), `absence_date` (`DATE NOT NULL`), `start_time` (`TIME`, nullable — null nghĩa là nghỉ cả ngày), `end_time` (`TIME`, nullable), `reason` (`VARCHAR(255)`).
7. **`appointments`** — Lịch hẹn khám (`F04`, `F05`)
   - `id` (`BIGSERIAL PK`), `booking_code` (`VARCHAR(20) UNIQUE NOT NULL`), `patient_id` (`BIGINT NOT NULL FK → patients.id`), `doctor_id` (`BIGINT NOT NULL FK → doctors.id`), `slot_start` (`TIMESTAMPTZ NOT NULL`), `slot_end` (`TIMESTAMPTZ NOT NULL CHECK (slot_end > slot_start)`), `status` (`VARCHAR(20) NOT NULL CHECK IN ('BOOKED','CHECKED_IN','IN_PROGRESS','COMPLETED','CANCELLED')`), `symptom_note` (`TEXT`), `rescheduled_from_id` (`BIGINT FK → appointments.id`), `cancel_reason` (`TEXT`), `checked_in_at` (`TIMESTAMPTZ`), `created_at`, `updated_at`.
   - **Index chống trùng slot:** `CREATE UNIQUE INDEX uq_doctor_slot_active ON appointments (doctor_id, slot_start) WHERE status <> 'CANCELLED';`
8. **`medical_records`** — Kết quả khám bệnh (`F06`)
   - `id` (`BIGSERIAL PK`), `appointment_id` (`BIGINT UNIQUE NOT NULL FK → appointments.id`), `patient_id` (`BIGINT NOT NULL FK → patients.id`), `doctor_id` (`BIGINT NOT NULL FK → doctors.id`), `symptoms` (`TEXT`), `diagnosis` (`TEXT NOT NULL`), `clinical_notes` (`TEXT`), `follow_up_date` (`DATE`), `is_deleted` (`BOOLEAN NOT NULL DEFAULT FALSE`), `created_at`, `updated_at`.
9. **`medicines`** — Danh mục thuốc (`F06`)
   - `id` (`BIGSERIAL PK`), `code` (`VARCHAR(30) UNIQUE NOT NULL`), `name` (`VARCHAR(150) NOT NULL`), `unit` (`VARCHAR(30) NOT NULL`), `default_dosage` (`VARCHAR(100)`), `is_active` (`BOOLEAN NOT NULL DEFAULT TRUE`).
10. **`prescription_items`** — Chi tiết đơn thuốc (`F06`)
    - `id` (`BIGSERIAL PK`), `medical_record_id` (`BIGINT NOT NULL FK → medical_records.id ON DELETE CASCADE`), `medicine_id` (`BIGINT FK → medicines.id`), `medicine_name` (`VARCHAR(150) NOT NULL`), `dosage` (`VARCHAR(100) NOT NULL`), `frequency` (`VARCHAR(100) NOT NULL`), `duration_days` (`INT NOT NULL CHECK (duration_days > 0)`), `instructions` (`TEXT`).
11. **`ai_triage_logs`** — Log AI gợi ý chuyên khoa (`F07`, `F09`)
    - `id` (`BIGSERIAL PK`), `patient_id` (`BIGINT FK → patients.id`), `masked_symptoms` (`TEXT NOT NULL`), `suggested_specialty_id` (`BIGINT FK → specialties.id`), `response_json` (`JSONB`), `is_emergency` (`BOOLEAN NOT NULL DEFAULT FALSE`), `used_fallback` (`BOOLEAN NOT NULL DEFAULT FALSE`), `latency_ms` (`INT`), `created_at` (`TIMESTAMPTZ`).
12. **`ai_summary_cache`** — Cache AI tóm tắt hồ sơ (`F08`, `R07`)
    - `id` (`BIGSERIAL PK`), `patient_id` (`BIGINT NOT NULL FK → patients.id`), `appointment_id` (`BIGINT FK → appointments.id`), `source_hash` (`VARCHAR(64) NOT NULL`), `summary_json` (`JSONB NOT NULL`), `latency_ms` (`INT`), `created_at` (`TIMESTAMPTZ`).
    - **Index tra cứu cache:** `CREATE INDEX idx_ai_summary_lookup ON ai_summary_cache (patient_id, source_hash);`
13. **`audit_logs`** — Nhật ký hệ thống (`F11`, migration `V2`)
    - `id` (`BIGSERIAL PK`), `actor_id` (`BIGINT`), `actor_email` (`VARCHAR(150)`), `actor_role` (`VARCHAR(20)`), `action` (`VARCHAR(50) NOT NULL`, ví dụ `APPOINTMENT_CANCEL`), `entity_type` (`VARCHAR(50) NOT NULL`), `entity_id` (`BIGINT`), `detail` (`TEXT`), `created_at` (`TIMESTAMPTZ NOT NULL`).
    - **Index:** `idx_audit_logs_created (created_at DESC)`, `idx_audit_logs_action (action)`.
    - Bổ sung cho `medical_records`: `deleted_reason` (`TEXT`), `deleted_at` (`TIMESTAMPTZ`) — lý do và thời điểm vô hiệu hóa mềm.

---

## 6. Đặc tả API tổng quan (RESTful `/api/v1`)

| Nhóm | Method & Endpoint | Quyền | Mô tả & Ràng buộc bảo mật |
| :--- | :--- | :--- | :--- |
| **Auth** | `POST /api/v1/auth/register` | Public | Đăng ký tài khoản Bệnh nhân |
| | `POST /api/v1/auth/login` | Public | Đăng nhập, nhận JWT |
| **Patient** | `GET /api/v1/patients/me` | `PATIENT` | Xem hồ sơ sức khỏe cá nhân |
| | `PUT /api/v1/patients/me` | `PATIENT` | Cập nhật tiền sử bệnh, dị ứng, nhóm máu |
| | `GET /api/v1/patients` | `RECEPTIONIST`, `DOCTOR`, `ADMIN` | Tìm kiếm danh sách bệnh nhân |
| | `GET / POST / PUT /api/v1/patients/{id}` | `RECEPTIONIST`, `ADMIN` | Xem, tạo, cập nhật hồ sơ bệnh nhân (`DELETE` khóa/vô hiệu hóa mềm do `ADMIN`) |
| **Users** | `GET / POST / PUT / PATCH /api/v1/users/**` | `ADMIN` | Quản lý tài khoản nhân sự, khóa/mở khóa (`is_active`), đổi mật khẩu cá nhân (`/users/me/password`) |
| **Clinic** | `GET /api/v1/specialties` | Public | Danh sách chuyên khoa |
| | `POST / PUT / DELETE /api/v1/specialties/**` | `ADMIN` | Full CRUD chuyên khoa (`DELETE` vô hiệu hóa mềm nếu đã có bác sĩ/lịch khám) |
| | `GET /api/v1/doctors` | Public | Tìm bác sĩ theo chuyên khoa |
| | `GET /api/v1/doctors/{id}/available-slots` | Public | Lấy danh sách slot trống theo ngày (trừ lịch đã đặt & `doctor_absences`) |
| | `POST / PUT / DELETE /api/v1/doctors/**` | `ADMIN` (`RECEPTIONIST` quản lý lịch) | Full CRUD bác sĩ (`ADMIN`); quản lý lịch làm việc (`doctor_schedules`) & ngày nghỉ (`doctor_absences`) (`ADMIN`, `RECEPTIONIST`) |
| | `GET /api/v1/medicines` | `DOCTOR`, `RECEPTIONIST`, `ADMIN` | Tìm kiếm danh mục thuốc |
| | `POST / PUT / DELETE /api/v1/medicines/**` | `ADMIN` | Full CRUD danh mục thuốc (`DELETE` vô hiệu hóa mềm để giữ lịch sử đơn cũ) |
| **Booking** | `POST /api/v1/appointments` | `PATIENT`, `RECEPTIONIST` | Đặt lịch khám (chống trùng slot DB) |
| | `GET /api/v1/appointments/my` | `PATIENT`, `DOCTOR` | Lịch hẹn của tôi |
| | `GET / GET /{id} / PUT /{id} / DELETE /{id} /api/v1/appointments` | `RECEPTIONIST`, `PATIENT` (chính chủ) | Full CRUD lịch hẹn (thực tế khóa xóa cứng: `DELETE`/Hủy chuyển sang `CANCELLED` để giải phóng slot và giữ audit) |
| | `PATCH /api/v1/appointments/{id}/check-in` | `RECEPTIONIST` | Check-in bệnh nhân |
| | `PATCH /api/v1/appointments/{id}/cancel` | `PATIENT`, `RECEPTIONIST` | Hủy lịch & giải phóng slot |
| | `POST /api/v1/appointments/{id}/reschedule` | `PATIENT`, `RECEPTIONIST` | Đổi sang khung giờ khác |
| **Exam** | `POST /api/v1/medical-records` | `DOCTOR` | Tạo kết quả khám & kê đơn thuốc |
| | `GET /api/v1/medical-records/{id}` | `DOCTOR`, `PATIENT` (chính chủ) | Xem chi tiết 1 bệnh án & đơn thuốc |
| | `GET /api/v1/medical-records/patient/{id}` | `DOCTOR`, `PATIENT` (chính chủ) | Xem lịch sử khám & đơn thuốc của bệnh nhân |
| | `PUT /api/v1/medical-records/{id}` | `DOCTOR` (người tạo) | Chỉnh sửa kết quả khám & đơn thuốc (khóa sau 24h) |
| | `DELETE /api/v1/medical-records/{id}` | `RECEPTIONIST` / Admin | Vô hiệu hóa mềm bản ghi nhập nhầm (khóa xóa cứng để bảo toàn dữ liệu y tế) |
| **AI** | `POST /api/v1/ai/triage` | `PATIENT` | Gợi ý chuyên khoa từ triệu chứng (PII mask + JSON + Fallback) |
| | `GET /api/v1/ai/summary/patient/{patientId}` | `DOCTOR` (có lịch hẹn với BN) | Tóm tắt hồ sơ bệnh án cho bác sĩ (có cache `source_hash`) |
| | `POST /api/v1/ai/prescription-check` | `DOCTOR` (có lịch hẹn với BN) | `F10` kiểm tra dị ứng / tương tác / trùng nhóm thuốc |
| **Bổ sung v1.2** | `GET /api/v1/appointments?date&from&to&doctorId&status&keyword` | `RECEPTIONIST`, `ADMIN` | Bảng điều phối có bộ lọc |
| | `POST /api/v1/appointments/{id}/reschedule` (`newDoctorId` tùy chọn) | `PATIENT`, `RECEPTIONIST`, `ADMIN` | Lễ tân được đổi sang bác sĩ khác |
| | `GET /api/v1/doctors/earliest-slots?specialtyCode&days` | Public | Gợi ý bác sĩ có giờ trống sớm nhất sau AI Triage |
| | `GET /api/v1/doctors/me`, `/me/schedules`, `/me/absences` | `DOCTOR` | Hồ sơ & lịch làm việc của bác sĩ đăng nhập |
| | `PUT /api/v1/doctors/{id}/schedules/{sid}` | `ADMIN`, `RECEPTIONIST` | Sửa ca (chống chồng lấn `BR-07`) |
| | `GET / DELETE /api/v1/doctors/{id}/absences[/{aid}]` | `ADMIN`, `RECEPTIONIST` (`GET` cả `DOCTOR`) | Xem / hủy ngày nghỉ; `POST` trả kèm lịch hẹn bị ảnh hưởng |
| | `PATCH /api/v1/{doctors,specialties,medicines}/{id}/restore` | `ADMIN` | Khôi phục mục đã vô hiệu (`?includeInactive=true` để liệt kê) |
| | `PUT /api/v1/users/{id}/reset-password`, `GET /api/v1/users/me` | `ADMIN` / mọi vai trò | Đặt lại mật khẩu; thông tin tài khoản hiện tại |
| | `GET /api/v1/medical-records/by-appointment/{id}`, `/doctor/my?days` | `DOCTOR`, `PATIENT` | Mở lại bệnh án để sửa trong 24h |
| | `GET /api/v1/medical-records/admin`, `DELETE /{id}?reason=`, `PATCH /{id}/restore` | `ADMIN` | Quản lý vô hiệu hóa mềm bệnh án có lý do |
| | `GET /api/v1/admin/stats?days`, `GET /api/v1/admin/audit-logs` | `ADMIN` | `F11` Dashboard & Nhật ký hệ thống |

### 6.1. Chuẩn Payload Response & Bảng mã lỗi

- **Response thành công:**
  ```json
  {
    "success": true,
    "data": { ... },
    "timestamp": "2026-12-15T09:30:00Z"
  }
  ```
- **Response lỗi (`GlobalExceptionHandler`):**
  ```json
  {
    "success": false,
    "errorCode": "SLOT_ALREADY_BOOKED",
    "message": "Khung giờ này vừa được người khác đặt, vui lòng chọn khung giờ khác.",
    "details": [],
    "timestamp": "2026-12-15T09:30:00Z"
  }
  ```
- **Bảng mã lỗi nghiệp vụ chính:**
  | HTTP | `errorCode` | Ngữ cảnh |
  | :---: | :--- | :--- |
  | `400` | `VALIDATION_ERROR` | Dữ liệu đầu vào sai định dạng (SĐT, email, `duration_days <= 0`...) |
  | `400` | `INVALID_STATUS_TRANSITION` | Chuyển trạng thái lịch hẹn sai quy tắc hoặc quá hạn hủy `< 2 giờ` |
  | `401` | `UNAUTHORIZED` | Thiếu hoặc hết hạn JWT |
  | `403` | `FORBIDDEN` / `RECORD_EDIT_EXPIRED` | Sai vai trò, xem trộm hồ sơ người khác, hoặc sửa bệnh án quá 24h |
  | `404` | `RESOURCE_NOT_FOUND` | Không tìm thấy bác sĩ, bệnh nhân, lịch hẹn hoặc thuốc |
  | `409` | `SLOT_ALREADY_BOOKED` | Trùng slot khám ở DB (Race Condition) |
  | `409` | `PATIENT_SLOT_CONFLICT` / `SCHEDULE_OVERLAP` | Bệnh nhân trùng giờ (`BR-09`) / ca làm việc chồng lấn (`BR-07`) |
  | `403` | `ACCOUNT_LOCKED` | Đăng nhập vào tài khoản đã bị khóa |
  | `429` | `AI_RATE_LIMIT_EXCEEDED` | Vượt quá giới hạn lượt gọi AI/giờ |
  | `503` | `AI_FALLBACK_TRIGGERED` | LLM lỗi/timeout sau 2 lần retry, trả về cờ chuyển sang chọn thủ công |

---

## 7. Ma trận truy vết (Traceability Matrix)

| Mục tiêu | Tính năng | Rủi ro liên quan | Tuần kế hoạch |
| :--- | :--- | :--- | :---: |
| **M01** (Nền tảng & Hồ sơ) | `F01`, `F02`, `F03` | `R05` | Tuần 1–3 |
| **M02** (Đặt lịch & Khám bệnh) | `F04`, `F05`, `F06` | `R04` (Race Condition) | Tuần 4–7 |
| **M03** (Tích hợp AI) | `F07`, `F08`, `F09` | `R01`, `R02`, `R03`, `R07` | Tuần 8–11 |
| **M03** (Tích hợp AI — mở rộng) | `F10` | `R01`, `R03` | Tuần 11 |
| **M04** (Vận hành, QA, Deploy & Bảo vệ) | `F11`, `NFR-01..06` | `R06`, `R08` | Tuần 12–15 |

---

## 8. Kịch bản kiểm thử chấp nhận (Acceptance Test Cases / UAT)

| Mã TC | Mục tiêu kiểm thử | Đầu vào / Thao tác | Kết quả mong đợi |
| :--- | :--- | :--- | :--- |
| `UAT-01` | Phân quyền RBAC (`F01`) | User `PATIENT` gọi `POST /api/v1/doctors` hoặc `GET /api/v1/medical-records/patient/999` | Trả về `403 Forbidden`, không lộ dữ liệu |
| `UAT-02` | Chống trùng slot đồng thời (`F04`, `R04`) | Bắn đồng thời 10 request đặt cùng 1 `doctor_id` và `slot_start` | Đúng **1 request** thành công (`201`), **9 request** còn lại nhận `409 SLOT_ALREADY_BOOKED` |
| `UAT-03` | Trả slot khi hủy lịch (`F05`) | Bệnh nhân A hủy lịch ở slot `09:00`; bệnh nhân B đặt lại đúng slot `09:00` | Slot `09:00` hiện trống lại ngay lập tức và B đặt thành công |
| `UAT-04` | Khóa sửa bệnh án sau 24h (`F06`, `BR-04`) | Bác sĩ gọi `PUT /api/v1/medical-records/{id}` với bệnh án tạo cách đó `25 giờ` | Bị từ chối với `403 RECORD_EDIT_EXPIRED` |
| `UAT-05` | Ẩn danh PII trước khi gọi LLM (`F09`, `R03`) | Nhập triệu chứng chứa *"Nguyễn Văn A, SĐT 0912345678, CCCD 001200012345"* | Chuỗi gửi LLM & lưu trong `ai_triage_logs.masked_symptoms` chỉ còn `[PATIENT]`, `[PHONE]`, `[ID_NUMBER]` |
| `UAT-06` | Fallback khi AI lỗi/sai JSON (`F09`, `R01`) | Mock LLM trả về chuỗi không phải JSON hoặc timeout `> 8s` | Hệ thống retry tối đa 2 lần, ghi `used_fallback = true`, UI hiển thị chọn chuyên khoa thủ công không bị crash |
| `UAT-07` | Cache AI Tóm tắt `< 5s` (`F08`, `R07`) | Bác sĩ mở màn hình khám lần 2 khi bệnh án chưa thay đổi | `ai_summary_cache` hit theo `source_hash`, phản hồi `< 100ms` |
| `UAT-08` | AI kiểm tra đơn thuốc (`F10`) | Bệnh nhân dị ứng Penicillin, bác sĩ kê *Amoxicillin 500mg* | Cảnh báo `ALLERGY` mức `HIGH`, dòng thuốc tô đỏ, lưu đơn yêu cầu xác nhận |
| `UAT-09` | Quyền xem hồ sơ của bác sĩ (`BR-10`) | Bác sĩ chưa từng khám BN gọi `GET /medical-records/patient/{id}` | `403 FORBIDDEN` |
| `UAT-10` | Ngày nghỉ & lịch bị ảnh hưởng (`BR-02`, `BR-08`) | Đặt lịch 14:00 rồi tạo ngày nghỉ 13:30–17:00 cùng ngày | API trả 1 lịch hẹn bị ảnh hưởng; slot buổi chiều biến mất, buổi sáng vẫn còn |
| `UAT-11` | Nhật ký hệ thống (`F11`) | Admin tạo tài khoản lễ tân rồi mở Nhật ký | Có dòng `USER_CREATE` với `actor_email = admin@heartcare.vn` |
