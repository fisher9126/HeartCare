package com.heartcare.common;

import com.heartcare.domain.entity.*;
import com.heartcare.domain.repository.*;
import com.heartcare.security.Role;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.util.*;

/**
 * Dữ liệu mẫu phong phú để demo (chạy SAU DataInitializer):
 * 6 chuyên khoa, 6 bác sĩ, 3 lễ tân, 2 quản trị, 6 bệnh nhân, ~17 thuốc,
 * lịch hẹn 3 tuần qua + hôm nay + 7 ngày tới (đủ mọi trạng thái), bệnh án & đơn thuốc,
 * ngày nghỉ bác sĩ, log AI gợi ý chuyên khoa và nhật ký hệ thống.
 *
 * <p>Idempotent: chỉ chạy khi chưa có tài khoản {@code patient.binh@heartcare.vn}.
 * Tắt bằng {@code app.seed.demo=false}. Mật khẩu mọi tài khoản: {@code Password@123}.
 */
@Slf4j
@Component
@Order(100)
@ConditionalOnProperty(name = "app.seed.enabled", havingValue = "true")
@RequiredArgsConstructor
public class DemoDataSeeder implements CommandLineRunner {

    private static final String MARKER_EMAIL = "patient.binh@heartcare.vn";
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final UserRepository userRepository;
    private final PatientRepository patientRepository;
    private final SpecialtyRepository specialtyRepository;
    private final DoctorRepository doctorRepository;
    private final DoctorScheduleRepository scheduleRepository;
    private final DoctorAbsenceRepository absenceRepository;
    private final MedicineRepository medicineRepository;
    private final AppointmentRepository appointmentRepository;
    private final MedicalRecordRepository medicalRecordRepository;
    private final AiTriageLogRepository triageLogRepository;
    private final AuditLogRepository auditLogRepository;
    private final PasswordEncoder passwordEncoder;
    private final EntityManager em;

    @org.springframework.beans.factory.annotation.Value("${app.seed.demo:true}")
    private boolean demoEnabled;

    private final Random rnd = new Random(2026);
    private int codeCounter = 0x1A00;

    // ---- Kịch bản khám theo chuyên khoa: chẩn đoán, triệu chứng, thuốc (mã, liều, tần suất, số ngày) ----
    record Rx(String code, String dosage, String freq, int days, String note) {}
    record Case(String symptom, String diagnosis, String notes, List<Rx> rx) {}

    private static final Map<String, List<Case>> CASES = Map.of(
            "CARDIOLOGY", List.of(
                    new Case("Hồi hộp, đau tức ngực khi leo cầu thang", "Tăng huyết áp độ 1 (I10)", "HA 150/95 mmHg. Hạn chế muối, tập thể dục nhẹ.",
                            List.of(new Rx("MED-AMLO5", "1 viên", "Sáng 1 lần", 30, "Uống sau ăn sáng"))),
                    new Case("Chóng mặt, đau đầu vùng chẩm buổi sáng", "Tăng huyết áp độ 2 (I10)", "HA 165/100 mmHg. Theo dõi HA tại nhà 2 lần/ngày.",
                            List.of(new Rx("MED-LOSA50", "1 viên", "Tối 1 lần", 30, ""), new Rx("MED-AMLO5", "1 viên", "Sáng 1 lần", 30, ""))),
                    new Case("Đánh trống ngực từng cơn", "Ngoại tâm thu thất lành tính (I49.3)", "ECG: ngoại tâm thu đơn lẻ. Tránh cà phê, thức khuya.",
                            List.of()),
                    new Case("Mỡ máu cao khi khám sức khỏe định kỳ", "Rối loạn lipid máu (E78.5)", "LDL 4.2 mmol/L. Ăn giảm mỡ động vật.",
                            List.of(new Rx("MED-ATOR20", "1 viên", "Tối trước khi ngủ", 30, "")))),
            "GENERAL", List.of(
                    new Case("Đau thượng vị, ợ chua sau ăn", "Viêm dạ dày cấp (K29.1)", "Ăn đúng giờ, tránh đồ cay nóng.",
                            List.of(new Rx("MED-OMEP20", "1 viên", "Sáng 1 lần", 14, "Uống trước ăn sáng 30 phút"))),
                    new Case("Sốt 38.5°C, đau mỏi người 2 ngày", "Cảm cúm (J11.1)", "Nghỉ ngơi, uống nhiều nước.",
                            List.of(new Rx("MED-PARA500", "1 viên", "Khi sốt > 38.5°C", 3, "Cách nhau ít nhất 4-6 giờ"))),
                    new Case("Khát nhiều, tiểu nhiều, mệt mỏi", "Đái tháo đường type 2 (E11.9)", "HbA1c 7.8%. Chế độ ăn giảm đường bột.",
                            List.of(new Rx("MED-METF500", "1 viên", "Sáng - Tối", 30, "Uống ngay sau ăn"))),
                    new Case("Ho khan, đau họng nhẹ", "Viêm đường hô hấp trên (J06.9)", "",
                            List.of(new Rx("MED-PARA500", "1 viên", "Khi đau/sốt", 3, ""), new Rx("MED-CETI10", "1 viên", "Tối trước khi ngủ", 5, "")))),
            "ENT", List.of(
                    new Case("Nghẹt mũi, chảy dịch mũi vàng 1 tuần", "Viêm xoang cấp (J01.9)", "Rửa mũi nước muối sinh lý 2 lần/ngày.",
                            List.of(new Rx("MED-CEFU500", "1 viên", "Sáng - Tối", 7, "Uống sau ăn"), new Rx("MED-CETI10", "1 viên", "Tối", 7, ""))),
                    new Case("Đau họng, nuốt vướng", "Viêm họng cấp (J02.9)", "Súc họng nước muối ấm.",
                            List.of(new Rx("MED-AMOX500", "1 viên", "Sáng - Trưa - Tối", 7, ""), new Rx("MED-PARA500", "1 viên", "Khi đau", 3, ""))),
                    new Case("Ù tai trái, nghe kém nhẹ", "Nút ráy tai (H61.2)", "Đã lấy ráy tai. Không ngoáy tai.", List.of()),
                    new Case("Hắt hơi, ngứa mũi buổi sáng", "Viêm mũi dị ứng (J30.4)", "Tránh bụi, lông thú.",
                            List.of(new Rx("MED-CETI10", "1 viên", "Tối trước khi ngủ", 14, "")))),
            "DERMATOLOGY", List.of(
                    new Case("Nổi mụn viêm vùng trán, cằm", "Mụn trứng cá mức độ vừa (L70.0)", "Rửa mặt 2 lần/ngày, không nặn mụn.",
                            List.of()),
                    new Case("Ngứa, nổi mẩn đỏ sau khi ăn hải sản", "Mày đay cấp (L50.0)", "Tránh hải sản 2 tuần.",
                            List.of(new Rx("MED-CETI10", "1 viên", "Sáng - Tối", 7, ""))),
                    new Case("Da khô, bong vảy, ngứa về đêm", "Viêm da cơ địa (L20.9)", "Dưỡng ẩm nhiều lần/ngày.",
                            List.of(new Rx("MED-CETI10", "1 viên", "Tối", 10, ""), new Rx("MED-PRED5", "2 viên", "Sáng 1 lần", 5, "Uống sau ăn, không tự ý kéo dài")))),
            "PEDIATRICS", List.of(
                    new Case("Bé sốt 38°C, quấy khóc", "Sốt siêu vi (A99)", "Lau mát, theo dõi nhiệt độ. Tái khám nếu sốt > 3 ngày.",
                            List.of(new Rx("MED-PARA500", "1/2 viên", "Khi sốt > 38.5°C", 3, "Liều theo cân nặng"))),
                    new Case("Bé ho, sổ mũi 3 ngày", "Viêm mũi họng cấp (J00)", "Nhỏ mũi nước muối sinh lý.",
                            List.of(new Rx("MED-CETI10", "1/2 viên", "Tối", 5, ""))),
                    new Case("Bé đi ngoài phân lỏng 4 lần/ngày", "Tiêu chảy cấp (A09)", "Bù nước bằng ORS, theo dõi dấu hiệu mất nước.", List.of())),
            "OPHTHALMOLOGY", List.of(
                    new Case("Mắt đỏ, cộm, chảy nước mắt", "Viêm kết mạc cấp (H10.9)", "Không dụi mắt, rửa tay thường xuyên.", List.of()),
                    new Case("Nhìn xa mờ, mỏi mắt khi đọc", "Cận thị (H52.1)", "Đo khúc xạ: -1.75D hai mắt. Cấp đơn kính.", List.of()),
                    new Case("Khô mắt khi làm việc máy tính", "Hội chứng khô mắt (H04.1)", "Quy tắc 20-20-20 khi dùng máy tính.", List.of()))
    );

    @Override
    @Transactional
    public void run(String... args) {
        if (!demoEnabled || userRepository.existsByEmail(MARKER_EMAIL)) {
            return;
        }
        long t0 = System.currentTimeMillis();
        String hash = passwordEncoder.encode("Password@123");

        // ======================= Chuyên khoa (6) =======================
        Specialty peds = specialtyRepository.findByCodeIgnoreCase("PEDIATRICS").orElseGet(() -> specialtyRepository.save(Specialty.builder()
                .code("PEDIATRICS").name("Nhi khoa").description("Khám và điều trị bệnh cho trẻ em dưới 16 tuổi").build()));
        Specialty eye = specialtyRepository.findByCodeIgnoreCase("OPHTHALMOLOGY").orElseGet(() -> specialtyRepository.save(Specialty.builder()
                .code("OPHTHALMOLOGY").name("Mắt").description("Khám mắt, đo khúc xạ, điều trị bệnh lý nhãn khoa").build()));

        // ======================= Nhân sự =======================
        user("admin2@heartcare.vn", "0900000002", "Lê Văn Quản Trị", Role.ADMIN, hash);
        user("letan.mai@heartcare.vn", "0901000002", "Phạm Thị Mai", Role.RECEPTIONIST, hash);
        user("letan.hung@heartcare.vn", "0901000003", "Ngô Quốc Hùng", Role.RECEPTIONIST, hash);

        // ======================= Bác sĩ (6) =======================
        doctor("doctor.tuan@heartcare.vn", "0902000005", "BS.CKI Võ Thanh Tuấn", peds, "BSCKI", 10, 20,
                "Chuyên khám nhi tổng quát, hô hấp và dinh dưỡng trẻ em.", hash);
        doctor("doctor.thao@heartcare.vn", "0902000006", "ThS.BS Đặng Phương Thảo", eye, "Thạc sĩ", 7, 20,
                "Đo khúc xạ, điều trị khô mắt và viêm kết mạc.", hash);
        List<Doctor> doctors = doctorRepository.findActiveBySpecialty(null);
        for (Doctor d : doctors) {
            if (scheduleRepository.findByDoctorIdAndActiveTrueOrderByDayOfWeekAscStartTimeAsc(d.getId()).isEmpty()) {
                for (short day = 1; day <= 6; day++) {
                    scheduleRepository.save(DoctorSchedule.builder().doctor(d).dayOfWeek(day)
                            .startTime(LocalTime.of(8, 0)).endTime(LocalTime.of(12, 0)).build());
                    if (day <= 5) {
                        scheduleRepository.save(DoctorSchedule.builder().doctor(d).dayOfWeek(day)
                                .startTime(LocalTime.of(13, 30)).endTime(LocalTime.of(17, 0)).build());
                    }
                }
            }
        }

        // ======================= Bệnh nhân (6) =======================
        patientRepository.findAll().stream()
                .filter(p -> p.getUser().getEmail().equals("patient.an@heartcare.vn"))
                .findFirst().ifPresent(an -> {
                    if (an.getDateOfBirth() == null) an.setDateOfBirth(LocalDate.of(1978, 5, 12));
                    if (an.getGender() == null) an.setGender("MALE");
                    if (an.getEmergencyContact() == null) an.setEmergencyContact("Nguyễn Thị Hạnh (vợ) - 0913000001");
                });
        patient(MARKER_EMAIL, "0903000002", "Trần Thị Bình", LocalDate.of(1990, 8, 21), "FEMALE", "A+",
                "Hải sản", "Viêm dạ dày", "Trần Văn Nam (chồng) - 0913000002", hash);
        patient("patient.cuong@heartcare.vn", "0903000003", "Lê Minh Cường", LocalDate.of(1965, 2, 3), "MALE", "B+",
                null, "Đái tháo đường type 2, rối loạn mỡ máu", "Lê Thu Trang (con) - 0913000003", hash);
        patient("patient.dung@heartcare.vn", "0903000004", "Phạm Thùy Dung", LocalDate.of(1998, 11, 30), "FEMALE", "O-",
                "Aspirin, NSAID", null, "Phạm Văn Dũng (bố) - 0913000004", hash);
        patient("patient.em@heartcare.vn", "0903000005", "Hoàng Gia Em", LocalDate.of(2018, 4, 15), "MALE", "AB+",
                null, "Hen phế quản nhẹ", "Hoàng Thị Lan (mẹ) - 0913000005", hash);
        patient("patient.giang@heartcare.vn", "0903000006", "Vũ Hương Giang", LocalDate.of(1983, 7, 9), "FEMALE", "A-",
                "Sulfamid", "Tăng huyết áp", "Vũ Đức Long (chồng) - 0913000006", hash);
        List<Patient> patients = patientRepository.findAll().stream().filter(Patient::isActive)
                .sorted(Comparator.comparing(Patient::getId)).toList();

        Map<String, Medicine> meds = new HashMap<>();
        medicineRepository.findAll().forEach(m -> meds.put(m.getCode(), m));

        // ======================= Lịch hẹn, bệnh án =======================
        LocalDate today = LocalDate.now(ZONE);
        Instant now = Instant.now();
        int appts = 0, records = 0;
        for (int offset = -21; offset <= 7; offset++) {
            LocalDate date = today.plusDays(offset);
            if (date.getDayOfWeek() == DayOfWeek.SUNDAY) continue;
            for (int di = 0; di < doctors.size(); di++) {
                Doctor d = doctors.get(di);
                int dur = d.getSlotDurationMinutes();
                List<int[]> plan = planForDay(offset, di);
                for (int[] p : plan) {
                    int slotIdx = p[0];
                    int kind = p[1]; // 0 COMPLETED, 1 CANCELLED, 2 BOOKED, 3 CHECKED_IN, 4 IN_PROGRESS
                    LocalTime time = slotIdx < 100
                            ? LocalTime.of(8, 0).plusMinutes((long) slotIdx * dur)
                            : LocalTime.of(13, 30).plusMinutes((long) (slotIdx - 100) * dur);
                    if (date.getDayOfWeek() == DayOfWeek.SATURDAY && slotIdx >= 100) continue;
                    Instant start = ZonedDateTime.of(date, time, ZONE).toInstant();
                    Patient pt = pickPatient(patients, d, di, offset, slotIdx);
                    if (pt == null || appointmentRepository.findActiveSlotForUpdate(d.getId(), start).isPresent()) continue;
                    if (appointmentRepository.existsByPatientIdAndSlotStartAndStatusNot(pt.getId(), start, AppointmentStatus.CANCELLED)) continue;

                    Case c = pickCase(d.getSpecialty().getCode());
                    AppointmentStatus st = switch (kind) {
                        case 0 -> AppointmentStatus.COMPLETED;
                        case 1 -> AppointmentStatus.CANCELLED;
                        case 3 -> AppointmentStatus.CHECKED_IN;
                        case 4 -> AppointmentStatus.IN_PROGRESS;
                        default -> AppointmentStatus.BOOKED;
                    };
                    Appointment a = appointmentRepository.save(Appointment.builder()
                            .bookingCode("HC-" + date.toString().replace("-", "") + "-" + Integer.toHexString(codeCounter++).toUpperCase())
                            .patient(pt).doctor(d)
                            .slotStart(start).slotEnd(start.plusSeconds(dur * 60L))
                            .status(st)
                            .symptomNote(c.symptom())
                            .cancelReason(st == AppointmentStatus.CANCELLED
                                    ? List.of("Bệnh nhân bận việc đột xuất", "Đã đỡ, không cần khám", "Đổi sang ngày khác", "Bác sĩ có lịch hội chẩn").get(rnd.nextInt(4))
                                    : null)
                            .checkedInAt(st == AppointmentStatus.CHECKED_IN || st == AppointmentStatus.IN_PROGRESS || st == AppointmentStatus.COMPLETED
                                    ? start.minusSeconds(600) : null)
                            .build());
                    appts++;
                    Instant createdAt = start.minus(Duration.ofDays(1 + rnd.nextInt(5))).minusSeconds(rnd.nextInt(36000));
                    setTimestamp("Appointment", a.getId(), "createdAt", createdAt.isAfter(now) ? now : createdAt);

                    if (st == AppointmentStatus.COMPLETED) {
                        MedicalRecord r = MedicalRecord.builder()
                                .appointment(a).patient(pt).doctor(d)
                                .symptoms(c.symptom()).diagnosis(c.diagnosis()).clinicalNotes(c.notes())
                                .followUpDate(c.rx().isEmpty() || rnd.nextInt(3) > 0 ? null : date.plusDays(14))
                                .build();
                        for (Rx rx : c.rx()) {
                            Medicine m = meds.get(rx.code());
                            if (m == null) continue;
                            r.getPrescriptionItems().add(PrescriptionItem.builder()
                                    .medicalRecord(r).medicine(m).medicineName(m.getName())
                                    .dosage(rx.dosage()).frequency(rx.freq()).durationDays(rx.days())
                                    .instructions(rx.note().isBlank() ? null : rx.note()).build());
                        }
                        MedicalRecord saved = medicalRecordRepository.save(r);
                        Instant recAt = start.plusSeconds(dur * 60L);
                        setTimestamp("MedicalRecord", saved.getId(), "createdAt", recAt.isAfter(now) ? now : recAt);
                        records++;
                    }
                }
            }
        }

        // ======================= Ngày nghỉ (5) =======================
        String[] reasons = {"Hội thảo chuyên ngành", "Nghỉ phép năm", "Tập huấn tại Sở Y tế", "Việc gia đình", "Hội chẩn liên viện"};
        int[] days = {9, 10, 12, 15, 2};
        for (int i = 0; i < 5 && i < doctors.size(); i++) {
            LocalDate dte = today.plusDays(days[i]);
            if (dte.getDayOfWeek() == DayOfWeek.SUNDAY) dte = dte.plusDays(1);
            boolean halfDay = i == 4;
            absenceRepository.save(DoctorAbsence.builder()
                    .doctor(doctors.get(i)).absenceDate(dte)
                    .startTime(halfDay ? LocalTime.of(13, 30) : null)
                    .endTime(halfDay ? LocalTime.of(17, 0) : null)
                    .reason(reasons[i]).build());
        }

        // ======================= Log AI gợi ý chuyên khoa =======================
        String[][] triage = {
                {"Đau nhói ngực trái, khó thở khi leo cầu thang", "CARDIOLOGY", "true", "false"},
                {"Đau bụng vùng thượng vị, ợ chua 1 tuần", "GENERAL", "false", "false"},
                {"Nghẹt mũi, đau đầu vùng trán 5 ngày", "ENT", "false", "false"},
                {"Nổi mẩn ngứa khắp người sau khi ăn tôm", "DERMATOLOGY", "false", "false"},
                {"Con tôi 3 tuổi sốt 39 độ, ho nhiều", "PEDIATRICS", "false", "false"},
                {"Mắt đỏ, chảy nước mắt, cộm như có cát", "OPHTHALMOLOGY", "false", "false"},
                {"Tim đập nhanh, chóng mặt khi đứng dậy", "CARDIOLOGY", "false", "false"},
                {"Mệt mỏi, khát nước nhiều, sụt cân", "GENERAL", "false", "false"},
                {"Đau họng, sốt nhẹ, nuốt đau", "ENT", "false", "true"},
                {"Yếu nửa người bên phải, nói khó từ sáng", "GENERAL", "true", "false"},
                {"Da tay bong tróc, ngứa nhiều về đêm", "DERMATOLOGY", "false", "false"},
                {"Nhìn mờ khi lái xe ban đêm", "OPHTHALMOLOGY", "false", "true"},
        };
        for (int i = 0; i < triage.length; i++) {
            String[] t = triage[i];
            Specialty sp = specialtyRepository.findByCodeIgnoreCase(t[1]).orElse(null);
            boolean fb = Boolean.parseBoolean(t[3]);
            AiTriageLog l = triageLogRepository.save(AiTriageLog.builder()
                    .patient(patients.get(i % patients.size()))
                    .maskedSymptoms(t[0])
                    .suggestedSpecialty(fb ? null : sp)
                    .responseJson(fb ? null : "{\"suggestedSpecialtyCode\":\"" + t[1] + "\",\"confidence\":\"HIGH\"}")
                    .emergency(Boolean.parseBoolean(t[2]))
                    .usedFallback(fb)
                    .latencyMs(fb ? 8000 + rnd.nextInt(900) : 900 + rnd.nextInt(2200))
                    .build());
            setTimestamp("AiTriageLog", l.getId(), "createdAt", now.minus(Duration.ofHours(6L + i * 31L)));
        }

        // ======================= Nhật ký hệ thống =======================
        Object[][] audits = {
                {"admin@heartcare.vn", "ADMIN", "DOCTOR_CREATE", "DOCTOR", "Thêm bác sĩ BS.CKI Võ Thanh Tuấn - Nhi khoa", 240},
                {"admin@heartcare.vn", "ADMIN", "DOCTOR_CREATE", "DOCTOR", "Thêm bác sĩ ThS.BS Đặng Phương Thảo - Mắt", 239},
                {"admin@heartcare.vn", "ADMIN", "USER_CREATE", "USER", "Tạo tài khoản letan.mai@heartcare.vn (RECEPTIONIST)", 200},
                {"admin@heartcare.vn", "ADMIN", "MEDICINE_CREATE", "MEDICINE", "MED-METF500 - Metformin 500mg", 150},
                {"receptionist@heartcare.vn", "RECEPTIONIST", "SCHEDULE_CREATE", "DOCTOR_SCHEDULE", "BS.CKI Võ Thanh Tuấn: Thứ 2 08:00-12:00", 120},
                {"receptionist@heartcare.vn", "RECEPTIONIST", "ABSENCE_CREATE", "DOCTOR_ABSENCE", "ThS.BS Nguyễn Hương Lan nghỉ - Hội thảo chuyên ngành", 30},
                {"unknown@gmail.com", null, "AUTH_LOGIN_FAILED", "USER", "Sai email hoặc mật khẩu", 20},
                {"unknown@gmail.com", null, "AUTH_LOGIN_FAILED", "USER", "Sai email hoặc mật khẩu", 19},
                {"letan.mai@heartcare.vn", "RECEPTIONIST", "AUTH_LOGIN", "USER", "Đăng nhập thành công", 5},
                {"letan.mai@heartcare.vn", "RECEPTIONIST", "APPOINTMENT_CHECK_IN", "APPOINTMENT", "Check-in bệnh nhân Trần Thị Bình", 3},
                {"doctor.quan@heartcare.vn", "DOCTOR", "RECORD_CREATE", "MEDICAL_RECORD", "Tạo bệnh án - Tăng huyết áp độ 1 | 1 thuốc", 2},
        };
        for (Object[] a : audits) {
            AuditLog l = auditLogRepository.save(AuditLog.builder()
                    .actorEmail((String) a[0]).actorRole((String) a[1])
                    .action((String) a[2]).entityType((String) a[3]).detail((String) a[4]).build());
            setTimestamp("AuditLog", l.getId(), "createdAt", now.minus(Duration.ofHours((Integer) a[5])));
        }

        log.info("Demo data seeded: {} lịch hẹn, {} bệnh án, {} bệnh nhân, {} bác sĩ ({} ms)",
                appts, records, patients.size(), doctors.size(), System.currentTimeMillis() - t0);
    }

    /** Kế hoạch slot trong ngày cho 1 bác sĩ: {chỉ số slot (>=100 là ca chiều), loại trạng thái}. */
    private List<int[]> planForDay(int offset, int doctorIndex) {
        List<int[]> plan = new ArrayList<>();
        if (offset < 0) {
            int n = 1 + rnd.nextInt(3);
            Set<Integer> used = new HashSet<>();
            for (int i = 0; i < n; i++) {
                int slot = rnd.nextBoolean() ? rnd.nextInt(7) : 100 + rnd.nextInt(6);
                if (!used.add(slot)) continue;
                plan.add(new int[]{slot, rnd.nextInt(100) < 85 ? 0 : 1});
            }
        } else if (offset == 0) {
            plan.add(new int[]{0, 0});
            plan.add(new int[]{1, 0});
            if (doctorIndex == 0) plan.add(new int[]{2, 4});
            plan.add(new int[]{100, 3});
            plan.add(new int[]{101, 2});
            if (doctorIndex % 2 == 0) plan.add(new int[]{102, 2});
            if (doctorIndex == 1) plan.add(new int[]{103, 1});
        } else {
            int n = rnd.nextInt(3);
            for (int i = 0; i < n; i++) {
                plan.add(new int[]{rnd.nextBoolean() ? 2 + i * 2 : 100 + i * 2, rnd.nextInt(10) == 0 ? 1 : 2});
            }
        }
        return plan;
    }

    /** Chọn bệnh nhân phù hợp: trẻ em cho Nhi, người lớn cho chuyên khoa khác; xoay vòng để không trùng giờ. */
    private Patient pickPatient(List<Patient> patients, Doctor d, int di, int offset, int slot) {
        boolean peds = "PEDIATRICS".equals(d.getSpecialty().getCode());
        List<Patient> pool = patients.stream().filter(p -> {
            boolean child = p.getDateOfBirth() != null && p.getDateOfBirth().isAfter(LocalDate.now().minusYears(16));
            return peds == child;
        }).toList();
        if (pool.isEmpty()) pool = patients;
        if (pool.isEmpty()) return null;
        int idx = Math.floorMod(di * 3 + offset * 7 + slot, pool.size());
        return pool.get(idx);
    }

    private Case pickCase(String specialtyCode) {
        List<Case> list = CASES.getOrDefault(specialtyCode, CASES.get("GENERAL"));
        return list.get(rnd.nextInt(list.size()));
    }

    /** @PrePersist luôn gán thời điểm hiện tại → cập nhật lại mốc thời gian lịch sử cho dữ liệu mẫu. */
    private void setTimestamp(String entity, Long id, String field, Instant value) {
        em.flush();
        em.createQuery("UPDATE " + entity + " e SET e." + field + " = :v WHERE e.id = :id")
                .setParameter("v", value).setParameter("id", id).executeUpdate();
    }

    private User user(String email, String phone, String name, Role role, String hash) {
        return userRepository.findByEmail(email).orElseGet(() -> userRepository.save(User.builder()
                .email(email).phone(phone).fullName(name).passwordHash(hash).role(role).active(true).build()));
    }

    private void doctor(String email, String phone, String name, Specialty sp, String degree, int years, int slot,
                        String bio, String hash) {
        if (userRepository.existsByEmail(email)) return;
        User u = user(email, phone, name, Role.DOCTOR, hash);
        doctorRepository.save(Doctor.builder().user(u).specialty(sp).degree(degree).experienceYears(years)
                .slotDurationMinutes(slot).bio(bio).active(true).build());
    }

    private void patient(String email, String phone, String name, LocalDate dob, String gender, String blood,
                         String allergies, String history, String emergency, String hash) {
        if (userRepository.existsByEmail(email)) return;
        User u = user(email, phone, name, Role.PATIENT, hash);
        patientRepository.save(Patient.builder().user(u).dateOfBirth(dob).gender(gender).bloodType(blood)
                .allergies(allergies).medicalHistory(history).emergencyContact(emergency).active(true).build());
    }
}
