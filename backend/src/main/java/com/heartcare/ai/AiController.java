package com.heartcare.ai;

import com.heartcare.common.ApiResponse;
import com.heartcare.common.AuditService;
import com.heartcare.common.BusinessException;
import com.heartcare.domain.entity.Doctor;
import com.heartcare.domain.repository.AppointmentRepository;
import com.heartcare.domain.repository.DoctorRepository;
import com.heartcare.security.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/ai")
@RequiredArgsConstructor
public class AiController {

    private final AiTriageService aiTriageService;
    private final AiSummaryService aiSummaryService;
    private final PrescriptionSafetyService prescriptionSafetyService;
    private final DoctorRepository doctorRepository;
    private final AppointmentRepository appointmentRepository;
    private final AuditService auditService;

    public record TriageRequest(
            @NotBlank @Size(min = 10, max = 1000, message = "Mô tả triệu chứng từ 10 đến 1000 ký tự") String symptoms
    ) {}

    public record PrescriptionCheckRequest(
            @NotNull Long patientId,
            @NotNull @Size(min = 1, max = 30, message = "Đơn thuốc cần từ 1 đến 30 thuốc") List<@NotBlank String> medicineNames
    ) {}

    /** F07 — AI gợi ý chuyên khoa từ triệu chứng. */
    @PostMapping("/triage")
    @PreAuthorize("hasRole('PATIENT')")
    public ApiResponse<AiTriageService.TriageResponse> triage(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody TriageRequest req) {
        return ApiResponse.ok(aiTriageService.triage(req.symptoms(), principal));
    }

    /** F08 — AI tóm tắt hồ sơ bệnh án (chỉ cho bác sĩ có lịch hẹn với bệnh nhân). */
    @GetMapping("/summary/patient/{patientId}")
    @PreAuthorize("hasRole('DOCTOR')")
    public ApiResponse<AiSummaryService.SummaryResponse> summarizePatient(
            @PathVariable Long patientId,
            @AuthenticationPrincipal UserPrincipal principal) {
        ensureDoctorOfPatient(principal, patientId);
        return ApiResponse.ok(aiSummaryService.summarizePatient(patientId));
    }

    /** F10 — AI kiểm tra an toàn đơn thuốc (dị ứng, tương tác, trùng nhóm) trước khi lưu. */
    @PostMapping("/prescription-check")
    @PreAuthorize("hasRole('DOCTOR')")
    public ApiResponse<PrescriptionSafetyService.CheckResponse> checkPrescription(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody PrescriptionCheckRequest req) {
        ensureDoctorOfPatient(principal, req.patientId());
        PrescriptionSafetyService.CheckResponse res = prescriptionSafetyService.check(req.patientId(), req.medicineNames());
        if (!res.warnings().isEmpty()) {
            auditService.record("AI_PRESCRIPTION_CHECK", "PATIENT", req.patientId(),
                    res.warnings().size() + " cảnh báo, mức cao nhất " + res.overallRisk());
        }
        return ApiResponse.ok(res);
    }

    private void ensureDoctorOfPatient(UserPrincipal principal, Long patientId) {
        Doctor doctor = doctorRepository.findByUserId(principal.getId())
                .orElseThrow(() -> BusinessException.forbidden("FORBIDDEN", "Không tìm thấy hồ sơ bác sĩ."));
        if (!appointmentRepository.existsByDoctorIdAndPatientId(doctor.getId(), patientId)) {
            throw BusinessException.forbidden("FORBIDDEN", "Bạn chỉ được xem hồ sơ của bệnh nhân có lịch hẹn với mình.");
        }
    }
}
