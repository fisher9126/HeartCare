package com.heartcare.exam;

import com.heartcare.common.ApiResponse;
import com.heartcare.common.AuditService;
import com.heartcare.common.BusinessException;
import com.heartcare.domain.entity.*;
import com.heartcare.domain.repository.*;
import com.heartcare.security.Role;
import com.heartcare.security.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.*;
import java.util.List;

@RestController
@RequestMapping("/api/v1/medical-records")
@RequiredArgsConstructor
public class MedicalRecordController {

    /** BR-04: bệnh án chỉ được sửa trong 24 giờ kể từ lúc tạo. */
    public static final Duration EDIT_WINDOW = Duration.ofHours(24);

    private final MedicalRecordRepository medicalRecordRepository;
    private final AppointmentRepository appointmentRepository;
    private final DoctorRepository doctorRepository;
    private final PatientRepository patientRepository;
    private final MedicineRepository medicineRepository;
    private final AuditService auditService;

    @Value("${app.booking.default-timezone:Asia/Ho_Chi_Minh}")
    private String defaultTimezone;

    public record PrescriptionItemRequest(
            Long medicineId,
            @Size(max = 150) String medicineName,
            @NotBlank @Size(max = 100) String dosage,
            @NotBlank @Size(max = 100) String frequency,
            @Min(1) @Max(365) int durationDays,
            String instructions
    ) {}

    public record CreateMedicalRecordRequest(
            @NotNull Long appointmentId,
            String symptoms,
            @NotBlank String diagnosis,
            String clinicalNotes,
            LocalDate followUpDate,
            @Valid List<PrescriptionItemRequest> prescriptionItems
    ) {}

    public record UpdateMedicalRecordRequest(
            String symptoms,
            @NotBlank String diagnosis,
            String clinicalNotes,
            LocalDate followUpDate,
            @Valid List<PrescriptionItemRequest> prescriptionItems
    ) {}

    public record PrescriptionItemDto(
            Long id, Long medicineId, String medicineName,
            String dosage, String frequency, int durationDays, String instructions
    ) {
        static PrescriptionItemDto from(PrescriptionItem i) {
            return new PrescriptionItemDto(
                    i.getId(),
                    i.getMedicine() != null ? i.getMedicine().getId() : null,
                    i.getMedicineName(), i.getDosage(), i.getFrequency(), i.getDurationDays(), i.getInstructions());
        }
    }

    public record MedicalRecordDto(
            Long id, Long appointmentId, String bookingCode, Instant appointmentSlotStart,
            Long patientId, String patientName,
            Long doctorId, String doctorName, String specialtyName,
            String symptoms, String diagnosis, String clinicalNotes, LocalDate followUpDate,
            List<PrescriptionItemDto> prescriptionItems, Instant createdAt, Instant updatedAt,
            Instant editableUntil, boolean editable,
            boolean deleted, String deletedReason, Instant deletedAt
    ) {
        static MedicalRecordDto from(MedicalRecord r) {
            Instant editableUntil = r.getCreatedAt().plus(EDIT_WINDOW);
            return new MedicalRecordDto(
                    r.getId(), r.getAppointment().getId(), r.getAppointment().getBookingCode(), r.getAppointment().getSlotStart(),
                    r.getPatient().getId(), r.getPatient().getUser().getFullName(),
                    r.getDoctor().getId(), r.getDoctor().getUser().getFullName(), r.getDoctor().getSpecialty().getName(),
                    r.getSymptoms(), r.getDiagnosis(), r.getClinicalNotes(), r.getFollowUpDate(),
                    r.getPrescriptionItems().stream().map(PrescriptionItemDto::from).toList(),
                    r.getCreatedAt(), r.getUpdatedAt(),
                    editableUntil, !r.isDeleted() && Instant.now().isBefore(editableUntil),
                    r.isDeleted(), r.getDeletedReason(), r.getDeletedAt());
        }
    }

    // ======================== Bác sĩ ghi nhận kết quả khám (F06) ========================

    @PostMapping
    @PreAuthorize("hasRole('DOCTOR')")
    @Transactional
    public ResponseEntity<ApiResponse<MedicalRecordDto>> create(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody CreateMedicalRecordRequest req) {
        Doctor doctor = currentDoctor(principal);
        Appointment appt = appointmentRepository.findById(req.appointmentId())
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy lịch hẹn."));
        if (!appt.getDoctor().getId().equals(doctor.getId())) {
            throw BusinessException.forbidden("FORBIDDEN", "Bạn không phụ trách lịch hẹn này.");
        }
        if (appt.getStatus() != AppointmentStatus.CHECKED_IN && appt.getStatus() != AppointmentStatus.IN_PROGRESS) {
            throw BusinessException.badRequest("INVALID_STATUS_TRANSITION",
                    "Chỉ có thể ghi bệnh án khi bệnh nhân đã CHECKED_IN hoặc IN_PROGRESS.");
        }
        if (medicalRecordRepository.existsByAppointmentId(appt.getId())) {
            throw BusinessException.conflict("RECORD_EXISTS", "Lịch hẹn này đã có hồ sơ bệnh án.");
        }
        validateFollowUp(req.followUpDate());
        MedicalRecord record = MedicalRecord.builder()
                .appointment(appt)
                .patient(appt.getPatient())
                .doctor(doctor)
                .symptoms(req.symptoms())
                .diagnosis(req.diagnosis().trim())
                .clinicalNotes(req.clinicalNotes())
                .followUpDate(req.followUpDate())
                .build();
        attachPrescriptionItems(record, req.prescriptionItems());
        MedicalRecord saved = medicalRecordRepository.save(record);
        appt.setStatus(AppointmentStatus.COMPLETED);
        appointmentRepository.save(appt);
        auditService.record("RECORD_CREATE", "MEDICAL_RECORD", saved.getId(),
                appt.getBookingCode() + " | " + saved.getPrescriptionItems().size() + " thuốc");
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(MedicalRecordDto.from(saved)));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('DOCTOR')")
    @Transactional
    public ApiResponse<MedicalRecordDto> update(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody UpdateMedicalRecordRequest req) {
        Doctor doctor = currentDoctor(principal);
        MedicalRecord record = medicalRecordRepository.findActiveByIdWithDetails(id)
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy hồ sơ bệnh án."));
        if (!record.getDoctor().getId().equals(doctor.getId())) {
            throw BusinessException.forbidden("FORBIDDEN", "Chỉ bác sĩ tạo bệnh án này mới được chỉnh sửa.");
        }
        if (!Instant.now().isBefore(record.getCreatedAt().plus(EDIT_WINDOW))) {
            throw BusinessException.forbidden("RECORD_EDIT_EXPIRED",
                    "Hồ sơ bệnh án đã quá 24 giờ và bị khóa chỉnh sửa để đảm bảo tính pháp lý.");
        }
        validateFollowUp(req.followUpDate());
        record.setSymptoms(req.symptoms());
        record.setDiagnosis(req.diagnosis().trim());
        record.setClinicalNotes(req.clinicalNotes());
        record.setFollowUpDate(req.followUpDate());
        record.getPrescriptionItems().clear();
        medicalRecordRepository.flush();
        attachPrescriptionItems(record, req.prescriptionItems());
        MedicalRecord saved = medicalRecordRepository.save(record);
        auditService.record("RECORD_UPDATE", "MEDICAL_RECORD", id,
                record.getAppointment().getBookingCode() + " | sửa bệnh án (" + saved.getPrescriptionItems().size() + " thuốc)");
        return ApiResponse.ok(MedicalRecordDto.from(saved));
    }

    // ======================== Tra cứu ========================

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('DOCTOR', 'PATIENT', 'ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<MedicalRecordDto> getById(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal) {
        MedicalRecord r = medicalRecordRepository.findActiveByIdWithDetails(id)
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy hồ sơ bệnh án."));
        ensureCanAccessPatient(principal, r.getPatient().getId());
        return ApiResponse.ok(MedicalRecordDto.from(r));
    }

    @GetMapping("/by-appointment/{appointmentId}")
    @PreAuthorize("hasAnyRole('DOCTOR', 'PATIENT', 'ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<MedicalRecordDto> getByAppointment(
            @PathVariable Long appointmentId,
            @AuthenticationPrincipal UserPrincipal principal) {
        MedicalRecord r = medicalRecordRepository.findActiveByAppointmentIdWithDetails(appointmentId)
                .orElseThrow(() -> BusinessException.notFound("Lịch hẹn này chưa có hồ sơ bệnh án."));
        ensureCanAccessPatient(principal, r.getPatient().getId());
        return ApiResponse.ok(MedicalRecordDto.from(r));
    }

    @GetMapping("/patient/{patientId}")
    @PreAuthorize("hasAnyRole('DOCTOR', 'PATIENT', 'ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<List<MedicalRecordDto>> getByPatient(
            @PathVariable Long patientId,
            @AuthenticationPrincipal UserPrincipal principal) {
        ensureCanAccessPatient(principal, patientId);
        return ApiResponse.ok(medicalRecordRepository.findActiveByPatientIdWithDetails(patientId)
                .stream().map(MedicalRecordDto::from).toList());
    }

    @GetMapping("/my")
    @PreAuthorize("hasRole('PATIENT')")
    @Transactional(readOnly = true)
    public ApiResponse<List<MedicalRecordDto>> getMyRecords(@AuthenticationPrincipal UserPrincipal principal) {
        Patient own = patientRepository.findByUserId(principal.getId())
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy hồ sơ bệnh nhân."));
        return ApiResponse.ok(medicalRecordRepository.findActiveByPatientIdWithDetails(own.getId())
                .stream().map(MedicalRecordDto::from).toList());
    }

    /** Bệnh án bác sĩ đã ghi trong N ngày gần nhất (mặc định 7) — để bác sĩ mở lại sửa trong 24h. */
    @GetMapping("/doctor/my")
    @PreAuthorize("hasRole('DOCTOR')")
    @Transactional(readOnly = true)
    public ApiResponse<List<MedicalRecordDto>> getDoctorRecent(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(defaultValue = "7") int days) {
        Doctor doctor = currentDoctor(principal);
        Instant from = Instant.now().minus(Duration.ofDays(Math.max(1, Math.min(days, 90))));
        return ApiResponse.ok(medicalRecordRepository.findByDoctorSince(doctor.getId(), from)
                .stream().map(MedicalRecordDto::from).toList());
    }

    // ======================== Quản trị bệnh án (ADMIN) ========================

    @GetMapping("/admin")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<List<MedicalRecordDto>> adminList(
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "true") boolean includeDeleted) {
        String k = keyword == null ? "" : keyword.trim().toLowerCase();
        return ApiResponse.ok(medicalRecordRepository.findAllForAdmin().stream()
                .filter(r -> includeDeleted || !r.isDeleted())
                .filter(r -> k.isEmpty()
                        || r.getPatient().getUser().getFullName().toLowerCase().contains(k)
                        || r.getDoctor().getUser().getFullName().toLowerCase().contains(k)
                        || r.getAppointment().getBookingCode().toLowerCase().contains(k)
                        || r.getDiagnosis().toLowerCase().contains(k))
                .map(MedicalRecordDto::from).toList());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ApiResponse<Void> softDelete(@PathVariable Long id, @RequestParam(required = false) String reason) {
        if (reason == null || reason.trim().length() < 5) {
            throw BusinessException.badRequest("VALIDATION_ERROR", "Vui lòng nhập lý do vô hiệu hóa (tối thiểu 5 ký tự).");
        }
        MedicalRecord record = medicalRecordRepository.findActiveByIdWithDetails(id)
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy hồ sơ bệnh án."));
        record.setDeleted(true);
        record.setDeletedReason(reason.trim());
        record.setDeletedAt(Instant.now());
        medicalRecordRepository.save(record);
        auditService.record("RECORD_SOFT_DELETE", "MEDICAL_RECORD", id,
                record.getAppointment().getBookingCode() + " | Lý do: " + reason.trim());
        return ApiResponse.ok(null, "Đã vô hiệu hóa mềm hồ sơ bệnh án.");
    }

    @PatchMapping("/{id}/restore")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ApiResponse<Void> restore(@PathVariable Long id) {
        MedicalRecord record = medicalRecordRepository.findAnyById(id)
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy hồ sơ bệnh án."));
        if (!record.isDeleted()) {
            throw BusinessException.badRequest("VALIDATION_ERROR", "Hồ sơ bệnh án đang hoạt động.");
        }
        record.setDeleted(false);
        record.setDeletedReason(null);
        record.setDeletedAt(null);
        medicalRecordRepository.save(record);
        auditService.record("RECORD_RESTORE", "MEDICAL_RECORD", id, record.getAppointment().getBookingCode());
        return ApiResponse.ok(null, "Đã khôi phục hồ sơ bệnh án.");
    }

    // ======================== Helpers ========================

    private Doctor currentDoctor(UserPrincipal principal) {
        return doctorRepository.findByUserId(principal.getId())
                .orElseThrow(() -> BusinessException.forbidden("FORBIDDEN", "Không tìm thấy hồ sơ bác sĩ."));
    }

    /**
     * Bệnh nhân chỉ xem hồ sơ của chính mình; bác sĩ chỉ xem hồ sơ bệnh nhân từng/đang có lịch hẹn với mình
     * (nguyên tắc "cần biết" trong bảo mật dữ liệu y tế).
     */
    private void ensureCanAccessPatient(UserPrincipal principal, Long patientId) {
        if (principal.getRole() == Role.PATIENT) {
            Patient own = patientRepository.findByUserId(principal.getId())
                    .orElseThrow(() -> BusinessException.notFound("Không tìm thấy hồ sơ bệnh nhân."));
            if (!own.getId().equals(patientId)) {
                throw BusinessException.forbidden("FORBIDDEN", "Bạn chỉ được xem hồ sơ bệnh án của chính mình.");
            }
        } else if (principal.getRole() == Role.DOCTOR) {
            Doctor doctor = currentDoctor(principal);
            if (!appointmentRepository.existsByDoctorIdAndPatientId(doctor.getId(), patientId)) {
                throw BusinessException.forbidden("FORBIDDEN",
                        "Bạn chỉ được xem hồ sơ của bệnh nhân có lịch hẹn với mình.");
            }
        }
    }

    private void validateFollowUp(LocalDate followUpDate) {
        if (followUpDate != null && !followUpDate.isAfter(LocalDate.now(ZoneId.of(defaultTimezone)))) {
            throw BusinessException.badRequest("VALIDATION_ERROR", "Ngày tái khám phải sau ngày hôm nay.");
        }
    }

    private void attachPrescriptionItems(MedicalRecord record, List<PrescriptionItemRequest> items) {
        if (items == null) return;
        for (PrescriptionItemRequest req : items) {
            Medicine med = null;
            String snapshotName = req.medicineName();
            if (req.medicineId() != null) {
                med = medicineRepository.findById(req.medicineId())
                        .orElseThrow(() -> BusinessException.notFound("Không tìm thấy thuốc id=" + req.medicineId()));
                if (snapshotName == null || snapshotName.isBlank()) {
                    snapshotName = med.getName();
                }
            }
            if (snapshotName == null || snapshotName.isBlank()) {
                throw BusinessException.badRequest("VALIDATION_ERROR", "Tên thuốc không được để trống.");
            }
            record.getPrescriptionItems().add(PrescriptionItem.builder()
                    .medicalRecord(record)
                    .medicine(med)
                    .medicineName(snapshotName.trim())
                    .dosage(req.dosage().trim())
                    .frequency(req.frequency().trim())
                    .durationDays(req.durationDays())
                    .instructions(req.instructions())
                    .build());
        }
    }
}
