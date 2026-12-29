package com.heartcare.clinic;

import com.heartcare.common.ApiResponse;
import com.heartcare.common.AuditService;
import com.heartcare.common.BusinessException;
import com.heartcare.domain.entity.*;
import com.heartcare.domain.repository.*;
import com.heartcare.security.Role;
import com.heartcare.security.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.*;
import java.util.*;

@RestController
@RequestMapping("/api/v1/doctors")
@RequiredArgsConstructor
public class DoctorController {

    private final DoctorRepository doctorRepository;
    private final UserRepository userRepository;
    private final SpecialtyRepository specialtyRepository;
    private final DoctorScheduleRepository scheduleRepository;
    private final DoctorAbsenceRepository absenceRepository;
    private final AppointmentRepository appointmentRepository;
    private final PasswordEncoder passwordEncoder;
    private final SlotService slotService;
    private final AuditService auditService;

    private static final Set<Integer> ALLOWED_DURATIONS = Set.of(15, 20, 30, 45, 60);

    public record DoctorDto(
            Long id, Long userId, String fullName, String email, String phone,
            Long specialtyId, String specialtyName, String specialtyCode,
            String degree, int experienceYears, String bio, int slotDurationMinutes, boolean active
    ) {
        static DoctorDto from(Doctor d) {
            return new DoctorDto(
                    d.getId(), d.getUser().getId(), d.getUser().getFullName(), d.getUser().getEmail(), d.getUser().getPhone(),
                    d.getSpecialty().getId(), d.getSpecialty().getName(), d.getSpecialty().getCode(),
                    d.getDegree(), d.getExperienceYears(), d.getBio(), d.getSlotDurationMinutes(), d.isActive());
        }
    }

    public record SlotDto(Instant slotStart, Instant slotEnd, boolean available) {}

    public record ScheduleDto(Long id, Long doctorId, short dayOfWeek, LocalTime startTime, LocalTime endTime) {
        static ScheduleDto from(DoctorSchedule s) {
            return new ScheduleDto(s.getId(), s.getDoctor().getId(), s.getDayOfWeek(), s.getStartTime(), s.getEndTime());
        }
    }

    public record AbsenceDto(Long id, Long doctorId, LocalDate absenceDate, LocalTime startTime, LocalTime endTime,
                             String reason, boolean fullDay) {
        static AbsenceDto from(DoctorAbsence a) {
            return new AbsenceDto(a.getId(), a.getDoctor().getId(), a.getAbsenceDate(), a.getStartTime(), a.getEndTime(),
                    a.getReason(), a.getStartTime() == null || a.getEndTime() == null);
        }
    }

    /** Kết quả thêm ngày nghỉ: kèm danh sách lịch hẹn bị ảnh hưởng để lễ tân liên hệ đổi lịch. */
    public record AffectedAppointment(Long id, String bookingCode, String patientName, String patientPhone, Instant slotStart) {}

    public record AbsenceResult(AbsenceDto absence, List<AffectedAppointment> affectedAppointments) {}

    /** Gợi ý bác sĩ có giờ khám trống sớm nhất (dùng sau AI Triage). */
    public record EarliestSlotDto(DoctorDto doctor, Instant earliestSlotStart, Instant earliestSlotEnd, long availableSlots) {}

    public record CreateDoctorRequest(
            @NotBlank @Email String email,
            @Pattern(regexp = "^0[0-9]{9}$", message = "Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0") String phone,
            @NotBlank @Size(min = 2, max = 120) String fullName,
            @NotBlank @Size(min = 8, max = 100) String password,
            @NotNull Long specialtyId,
            @Size(max = 100) String degree,
            @Min(0) @Max(60) int experienceYears,
            String bio,
            int slotDurationMinutes
    ) {}

    public record UpdateDoctorRequest(
            @Size(min = 2, max = 120) String fullName,
            @Pattern(regexp = "^0[0-9]{9}$", message = "Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0") String phone,
            @NotNull Long specialtyId,
            @Size(max = 100) String degree,
            @Min(0) @Max(60) int experienceYears,
            String bio,
            int slotDurationMinutes
    ) {}

    public record ScheduleRequest(
            @Min(1) @Max(7) short dayOfWeek,
            @NotNull LocalTime startTime,
            @NotNull LocalTime endTime
    ) {}

    public record AbsenceRequest(
            @NotNull LocalDate absenceDate,
            LocalTime startTime,
            LocalTime endTime,
            @Size(max = 255) String reason
    ) {}

    // ======================== Tra cứu (Public) ========================

    @GetMapping
    @Transactional(readOnly = true)
    public ApiResponse<List<DoctorDto>> list(
            @RequestParam(required = false) Long specialtyId,
            @RequestParam(defaultValue = "false") boolean includeInactive,
            @AuthenticationPrincipal UserPrincipal principal) {
        if (includeInactive && principal != null && principal.getRole() == Role.ADMIN) {
            return ApiResponse.ok(doctorRepository.findAllWithDetails().stream()
                    .filter(d -> specialtyId == null || d.getSpecialty().getId().equals(specialtyId))
                    .map(DoctorDto::from).toList());
        }
        return ApiResponse.ok(doctorRepository.findActiveBySpecialty(specialtyId)
                .stream().map(DoctorDto::from).toList());
    }

    @GetMapping("/earliest-slots")
    @Transactional(readOnly = true)
    public ApiResponse<List<EarliestSlotDto>> earliestSlots(
            @RequestParam(required = false) Long specialtyId,
            @RequestParam(required = false) String specialtyCode,
            @RequestParam(defaultValue = "7") int days) {
        int window = Math.max(1, Math.min(days, 14));
        Long sid = specialtyId;
        if (sid == null && specialtyCode != null && !specialtyCode.isBlank()) {
            sid = specialtyRepository.findByCodeIgnoreCase(specialtyCode.trim())
                    .map(Specialty::getId).orElse(null);
        }
        List<EarliestSlotDto> result = new ArrayList<>();
        for (Doctor d : doctorRepository.findActiveBySpecialty(sid)) {
            Optional<SlotService.Slot> first = slotService.findEarliestSlot(d, window);
            long count = slotService.countAvailable(d, Math.min(window, 3));
            result.add(new EarliestSlotDto(DoctorDto.from(d),
                    first.map(SlotService.Slot::slotStart).orElse(null),
                    first.map(SlotService.Slot::slotEnd).orElse(null),
                    count));
        }
        // Bác sĩ có giờ trống sớm nhất lên đầu, bác sĩ kín lịch xuống cuối
        result.sort(Comparator.comparing(EarliestSlotDto::earliestSlotStart,
                Comparator.nullsLast(Comparator.naturalOrder())));
        return ApiResponse.ok(result);
    }

    @GetMapping("/me")
    @PreAuthorize("hasRole('DOCTOR')")
    @Transactional(readOnly = true)
    public ApiResponse<DoctorDto> me(@AuthenticationPrincipal UserPrincipal principal) {
        return ApiResponse.ok(DoctorDto.from(currentDoctor(principal)));
    }

    @GetMapping("/me/schedules")
    @PreAuthorize("hasRole('DOCTOR')")
    @Transactional(readOnly = true)
    public ApiResponse<List<ScheduleDto>> mySchedules(@AuthenticationPrincipal UserPrincipal principal) {
        return getSchedules(currentDoctor(principal).getId());
    }

    @GetMapping("/me/absences")
    @PreAuthorize("hasRole('DOCTOR')")
    @Transactional(readOnly = true)
    public ApiResponse<List<AbsenceDto>> myAbsences(@AuthenticationPrincipal UserPrincipal principal) {
        return getAbsences(currentDoctor(principal).getId(), null);
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public ApiResponse<DoctorDto> getById(@PathVariable Long id) {
        return ApiResponse.ok(DoctorDto.from(findDoctor(id)));
    }

    @GetMapping("/{id}/available-slots")
    @Transactional(readOnly = true)
    public ApiResponse<List<SlotDto>> getAvailableSlots(
            @PathVariable Long id,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        Doctor doctor = doctorRepository.findById(id)
                .filter(Doctor::isActive)
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy bác sĩ."));
        return ApiResponse.ok(slotService.generateSlots(doctor, date).stream()
                .map(s -> new SlotDto(s.slotStart(), s.slotEnd(), s.available())).toList());
    }

    // ======================== CRUD Bác sĩ (ADMIN) ========================

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ResponseEntity<ApiResponse<DoctorDto>> create(@Valid @RequestBody CreateDoctorRequest req) {
        String email = req.email().trim().toLowerCase();
        if (userRepository.existsByEmail(email)) {
            throw BusinessException.conflict("EMAIL_EXISTS", "Email đã được sử dụng.");
        }
        if (req.phone() != null && !req.phone().isBlank() && userRepository.existsByPhone(req.phone())) {
            throw BusinessException.conflict("PHONE_EXISTS", "Số điện thoại đã được sử dụng.");
        }
        Specialty specialty = findActiveSpecialty(req.specialtyId());
        int duration = normalizeDuration(req.slotDurationMinutes());

        User user = userRepository.save(User.builder()
                .email(email)
                .phone(blankToNull(req.phone()))
                .fullName(req.fullName().trim())
                .passwordHash(passwordEncoder.encode(req.password()))
                .role(Role.DOCTOR)
                .active(true)
                .build());

        Doctor doctor = doctorRepository.save(Doctor.builder()
                .user(user)
                .specialty(specialty)
                .degree(req.degree())
                .experienceYears(req.experienceYears())
                .bio(req.bio())
                .slotDurationMinutes(duration)
                .active(true)
                .build());

        auditService.record("DOCTOR_CREATE", "DOCTOR", doctor.getId(),
                "Tạo bác sĩ " + user.getFullName() + " (" + email + ") - " + specialty.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(DoctorDto.from(doctor)));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ApiResponse<DoctorDto> update(@PathVariable Long id, @Valid @RequestBody UpdateDoctorRequest req) {
        Doctor doctor = findDoctor(id);
        Specialty specialty = findActiveSpecialty(req.specialtyId());
        User user = doctor.getUser();
        if (req.fullName() != null && !req.fullName().isBlank()) {
            user.setFullName(req.fullName().trim());
        }
        if (req.phone() != null && !req.phone().isBlank()) {
            if (userRepository.existsByPhoneAndIdNot(req.phone(), user.getId())) {
                throw BusinessException.conflict("PHONE_EXISTS", "Số điện thoại đã được sử dụng.");
            }
            user.setPhone(req.phone());
        }
        doctor.setSpecialty(specialty);
        doctor.setDegree(req.degree());
        doctor.setExperienceYears(req.experienceYears());
        doctor.setBio(req.bio());
        doctor.setSlotDurationMinutes(normalizeDuration(req.slotDurationMinutes()));
        Doctor saved = doctorRepository.save(doctor);
        auditService.record("DOCTOR_UPDATE", "DOCTOR", id, "Cập nhật bác sĩ " + user.getFullName());
        return ApiResponse.ok(DoctorDto.from(saved));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ApiResponse<Void> softDelete(@PathVariable Long id) {
        Doctor doctor = findDoctor(id);
        long upcoming = appointmentRepository.findActiveByDoctorInRange(
                id, Instant.now(), Instant.now().plus(Duration.ofDays(3650))).size();
        if (upcoming > 0) {
            throw BusinessException.badRequest("DOCTOR_HAS_UPCOMING_APPOINTMENTS",
                    "Bác sĩ còn " + upcoming + " lịch hẹn sắp tới. Vui lòng hủy/đổi các lịch này trước khi vô hiệu hóa.");
        }
        doctor.setActive(false);
        doctor.getUser().setActive(false);
        doctorRepository.save(doctor);
        auditService.record("DOCTOR_DEACTIVATE", "DOCTOR", id, "Vô hiệu hóa bác sĩ " + doctor.getUser().getFullName());
        return ApiResponse.ok(null, "Đã vô hiệu hóa bác sĩ.");
    }

    @PatchMapping("/{id}/restore")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ApiResponse<DoctorDto> restore(@PathVariable Long id) {
        Doctor doctor = findDoctor(id);
        doctor.setActive(true);
        doctor.getUser().setActive(true);
        Doctor saved = doctorRepository.save(doctor);
        auditService.record("DOCTOR_RESTORE", "DOCTOR", id, "Khôi phục bác sĩ " + doctor.getUser().getFullName());
        return ApiResponse.ok(DoctorDto.from(saved));
    }

    // ======================== Lịch làm việc (ADMIN, RECEPTIONIST) ========================

    @GetMapping("/{id}/schedules")
    @Transactional(readOnly = true)
    public ApiResponse<List<ScheduleDto>> getSchedules(@PathVariable Long id) {
        return ApiResponse.ok(scheduleRepository.findByDoctorIdAndActiveTrueOrderByDayOfWeekAscStartTimeAsc(id)
                .stream().map(ScheduleDto::from).toList());
    }

    @PostMapping("/{id}/schedules")
    @PreAuthorize("hasAnyRole('ADMIN', 'RECEPTIONIST')")
    @Transactional
    public ResponseEntity<ApiResponse<ScheduleDto>> addSchedule(
            @PathVariable Long id, @Valid @RequestBody ScheduleRequest req) {
        Doctor doctor = findDoctor(id);
        validateSchedule(doctor, req, null);
        DoctorSchedule saved = scheduleRepository.save(DoctorSchedule.builder()
                .doctor(doctor)
                .dayOfWeek(req.dayOfWeek())
                .startTime(req.startTime())
                .endTime(req.endTime())
                .active(true)
                .build());
        auditService.record("SCHEDULE_CREATE", "DOCTOR_SCHEDULE", saved.getId(),
                doctor.getUser().getFullName() + ": " + dayName(req.dayOfWeek()) + " " + req.startTime() + "-" + req.endTime());
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(ScheduleDto.from(saved)));
    }

    @PutMapping("/{id}/schedules/{scheduleId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'RECEPTIONIST')")
    @Transactional
    public ApiResponse<ScheduleDto> updateSchedule(
            @PathVariable Long id, @PathVariable Long scheduleId, @Valid @RequestBody ScheduleRequest req) {
        Doctor doctor = findDoctor(id);
        DoctorSchedule sc = findSchedule(id, scheduleId);
        validateSchedule(doctor, req, scheduleId);
        sc.setDayOfWeek(req.dayOfWeek());
        sc.setStartTime(req.startTime());
        sc.setEndTime(req.endTime());
        DoctorSchedule saved = scheduleRepository.save(sc);
        auditService.record("SCHEDULE_UPDATE", "DOCTOR_SCHEDULE", scheduleId,
                doctor.getUser().getFullName() + ": " + dayName(req.dayOfWeek()) + " " + req.startTime() + "-" + req.endTime());
        return ApiResponse.ok(ScheduleDto.from(saved));
    }

    @DeleteMapping("/{id}/schedules/{scheduleId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'RECEPTIONIST')")
    @Transactional
    public ApiResponse<Void> deleteSchedule(@PathVariable Long id, @PathVariable Long scheduleId) {
        DoctorSchedule sc = findSchedule(id, scheduleId);
        sc.setActive(false);
        scheduleRepository.save(sc);
        auditService.record("SCHEDULE_DELETE", "DOCTOR_SCHEDULE", scheduleId,
                sc.getDoctor().getUser().getFullName() + ": " + dayName(sc.getDayOfWeek()) + " " + sc.getStartTime() + "-" + sc.getEndTime());
        return ApiResponse.ok(null, "Đã xóa ca làm việc. Các lịch hẹn đã đặt trước đó vẫn được giữ nguyên.");
    }

    // ======================== Ngày nghỉ đột xuất (BR-02) ========================

    @GetMapping("/{id}/absences")
    @PreAuthorize("hasAnyRole('ADMIN', 'RECEPTIONIST', 'DOCTOR')")
    @Transactional(readOnly = true)
    public ApiResponse<List<AbsenceDto>> getAbsences(
            @PathVariable Long id,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from) {
        LocalDate start = from != null ? from : LocalDate.now(slotService.zone()).minusDays(30);
        return ApiResponse.ok(absenceRepository
                .findByDoctorIdAndAbsenceDateGreaterThanEqualOrderByAbsenceDateAscStartTimeAsc(id, start)
                .stream().map(AbsenceDto::from).toList());
    }

    @PostMapping("/{id}/absences")
    @PreAuthorize("hasAnyRole('ADMIN', 'RECEPTIONIST')")
    @Transactional
    public ResponseEntity<ApiResponse<AbsenceResult>> addAbsence(
            @PathVariable Long id, @Valid @RequestBody AbsenceRequest req) {
        Doctor doctor = findDoctor(id);
        boolean hasStart = req.startTime() != null;
        boolean hasEnd = req.endTime() != null;
        if (hasStart != hasEnd) {
            throw BusinessException.badRequest("VALIDATION_ERROR",
                    "Nghỉ theo giờ cần nhập cả giờ bắt đầu và giờ kết thúc (để trống cả hai nếu nghỉ cả ngày).");
        }
        if (hasStart && !req.endTime().isAfter(req.startTime())) {
            throw BusinessException.badRequest("VALIDATION_ERROR", "Giờ kết thúc phải sau giờ bắt đầu.");
        }
        if (req.absenceDate().isBefore(LocalDate.now(slotService.zone()))) {
            throw BusinessException.badRequest("VALIDATION_ERROR", "Không thể tạo ngày nghỉ trong quá khứ.");
        }
        DoctorAbsence saved = absenceRepository.save(DoctorAbsence.builder()
                .doctor(doctor)
                .absenceDate(req.absenceDate())
                .startTime(req.startTime())
                .endTime(req.endTime())
                .reason(req.reason())
                .build());

        // Tìm các lịch hẹn đang hoạt động rơi vào khoảng nghỉ để lễ tân liên hệ bệnh nhân
        ZoneId zone = slotService.zone();
        Instant from = hasStart
                ? ZonedDateTime.of(req.absenceDate(), req.startTime(), zone).toInstant()
                : req.absenceDate().atStartOfDay(zone).toInstant();
        Instant to = hasStart
                ? ZonedDateTime.of(req.absenceDate(), req.endTime(), zone).toInstant()
                : req.absenceDate().plusDays(1).atStartOfDay(zone).toInstant();
        List<AffectedAppointment> affected = appointmentRepository.findActiveByDoctorInRange(id, from, to).stream()
                .map(a -> new AffectedAppointment(a.getId(), a.getBookingCode(),
                        a.getPatient().getUser().getFullName(), a.getPatient().getUser().getPhone(), a.getSlotStart()))
                .toList();

        auditService.record("ABSENCE_CREATE", "DOCTOR_ABSENCE", saved.getId(),
                doctor.getUser().getFullName() + " nghỉ " + req.absenceDate()
                        + (hasStart ? " " + req.startTime() + "-" + req.endTime() : " (cả ngày)")
                        + (affected.isEmpty() ? "" : " - ảnh hưởng " + affected.size() + " lịch hẹn"));
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(new AbsenceResult(AbsenceDto.from(saved), affected)));
    }

    @DeleteMapping("/{id}/absences/{absenceId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'RECEPTIONIST')")
    @Transactional
    public ApiResponse<Void> deleteAbsence(@PathVariable Long id, @PathVariable Long absenceId) {
        DoctorAbsence absence = absenceRepository.findById(absenceId)
                .filter(a -> a.getDoctor().getId().equals(id))
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy ngày nghỉ."));
        absenceRepository.delete(absence);
        auditService.record("ABSENCE_DELETE", "DOCTOR_ABSENCE", absenceId,
                absence.getDoctor().getUser().getFullName() + " hủy ngày nghỉ " + absence.getAbsenceDate());
        return ApiResponse.ok(null, "Đã xóa ngày nghỉ, các khung giờ được mở lại cho đặt lịch.");
    }

    // ======================== Helpers ========================

    private Doctor findDoctor(Long id) {
        return doctorRepository.findById(id)
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy bác sĩ."));
    }

    private Doctor currentDoctor(UserPrincipal principal) {
        return doctorRepository.findByUserId(principal.getId())
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy hồ sơ bác sĩ."));
    }

    private Specialty findActiveSpecialty(Long specialtyId) {
        Specialty s = specialtyRepository.findById(specialtyId)
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy chuyên khoa."));
        if (!s.isActive()) {
            throw BusinessException.badRequest("SPECIALTY_INACTIVE", "Chuyên khoa đã bị vô hiệu hóa.");
        }
        return s;
    }

    private DoctorSchedule findSchedule(Long doctorId, Long scheduleId) {
        return scheduleRepository.findById(scheduleId)
                .filter(s -> s.getDoctor().getId().equals(doctorId) && s.isActive())
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy ca làm việc."));
    }

    private void validateSchedule(Doctor doctor, ScheduleRequest req, Long excludeId) {
        if (!req.endTime().isAfter(req.startTime())) {
            throw BusinessException.badRequest("VALIDATION_ERROR", "Giờ kết thúc phải sau giờ bắt đầu.");
        }
        long minutes = Duration.between(req.startTime(), req.endTime()).toMinutes();
        if (minutes < doctor.getSlotDurationMinutes()) {
            throw BusinessException.badRequest("VALIDATION_ERROR",
                    "Ca làm việc phải dài tối thiểu " + doctor.getSlotDurationMinutes() + " phút (1 slot khám).");
        }
        boolean overlap = scheduleRepository
                .findByDoctorIdAndDayOfWeekAndActiveTrueOrderByStartTimeAsc(doctor.getId(), req.dayOfWeek())
                .stream()
                .filter(s -> excludeId == null || !s.getId().equals(excludeId))
                .anyMatch(s -> req.startTime().isBefore(s.getEndTime()) && req.endTime().isAfter(s.getStartTime()));
        if (overlap) {
            throw BusinessException.conflict("SCHEDULE_OVERLAP",
                    "Ca làm việc bị trùng với ca khác của bác sĩ trong " + dayName(req.dayOfWeek()) + ".");
        }
    }

    private int normalizeDuration(int minutes) {
        if (minutes <= 0) return 30;
        if (!ALLOWED_DURATIONS.contains(minutes)) {
            throw BusinessException.badRequest("VALIDATION_ERROR", "Thời lượng ca khám chỉ nhận 15, 20, 30, 45 hoặc 60 phút.");
        }
        return minutes;
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private static String dayName(short day) {
        return day == 7 ? "Chủ nhật" : "Thứ " + (day + 1);
    }
}
