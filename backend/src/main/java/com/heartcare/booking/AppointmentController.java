package com.heartcare.booking;

import com.heartcare.common.ApiResponse;
import com.heartcare.common.BusinessException;
import com.heartcare.domain.entity.Appointment;
import com.heartcare.domain.entity.AppointmentStatus;
import com.heartcare.security.Role;
import com.heartcare.security.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

@RestController
@RequestMapping("/api/v1/appointments")
@RequiredArgsConstructor
@Transactional
public class AppointmentController {

    private final AppointmentService appointmentService;

    public record AppointmentDto(
            Long id, String bookingCode,
            Long patientId, String patientName, String patientPhone,
            Long doctorId, String doctorName, Long specialtyId, String specialtyName,
            Instant slotStart, Instant slotEnd,
            AppointmentStatus status, String symptomNote,
            String cancelReason, Instant checkedInAt, Instant createdAt,
            Long rescheduledFromId
    ) {
        public static AppointmentDto from(Appointment a) {
            return new AppointmentDto(
                    a.getId(), a.getBookingCode(),
                    a.getPatient().getId(), a.getPatient().getUser().getFullName(), a.getPatient().getUser().getPhone(),
                    a.getDoctor().getId(), a.getDoctor().getUser().getFullName(),
                    a.getDoctor().getSpecialty().getId(), a.getDoctor().getSpecialty().getName(),
                    a.getSlotStart(), a.getSlotEnd(),
                    a.getStatus(), a.getSymptomNote(),
                    a.getCancelReason(), a.getCheckedInAt(), a.getCreatedAt(),
                    a.getRescheduledFrom() != null ? a.getRescheduledFrom().getId() : null);
        }
    }

    public record BookRequest(
            @NotNull Long doctorId,
            @NotNull Instant slotStart,
            @Size(max = 1000) String symptomNote,
            Long patientId
    ) {}

    public record CancelRequest(@NotBlank @Size(max = 500) String reason) {}

    public record RescheduleRequest(@NotNull Instant newSlotStart, Long newDoctorId) {}

    @PostMapping
    @PreAuthorize("hasAnyRole('PATIENT', 'RECEPTIONIST')")
    public ResponseEntity<ApiResponse<AppointmentDto>> book(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody BookRequest req) {
        Appointment created = appointmentService.book(
                req.doctorId(), req.slotStart(), req.symptomNote(), req.patientId(), principal);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(AppointmentDto.from(created)));
    }

    @GetMapping("/my")
    @Transactional(readOnly = true)
    public ApiResponse<List<AppointmentDto>> myAppointments(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(required = false) AppointmentStatus status) {
        return ApiResponse.ok(appointmentService.getMyAppointments(principal, status)
                .stream().map(AppointmentDto::from).toList());
    }

    /**
     * Bảng điều phối lễ tân: lọc theo ngày (date) hoặc khoảng ngày (from/to), bác sĩ, trạng thái, từ khóa
     * (mã lịch hẹn, tên hoặc SĐT bệnh nhân).
     */
    @GetMapping
    @PreAuthorize("hasAnyRole('RECEPTIONIST', 'ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<List<AppointmentDto>> listAll(
            @RequestParam(required = false) AppointmentStatus status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Long doctorId,
            @RequestParam(required = false) String keyword) {
        LocalDate f = date != null ? date : from;
        LocalDate t = date != null ? date : to;
        return ApiResponse.ok(appointmentService.search(f, t, doctorId, status, keyword)
                .stream().map(AppointmentDto::from).toList());
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public ApiResponse<AppointmentDto> getById(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ApiResponse.ok(AppointmentDto.from(appointmentService.getByIdForPrincipal(id, principal)));
    }

    @PatchMapping("/{id}/check-in")
    @PreAuthorize("hasRole('RECEPTIONIST')")
    public ApiResponse<AppointmentDto> checkIn(@PathVariable Long id) {
        return ApiResponse.ok(AppointmentDto.from(appointmentService.checkIn(id)));
    }

    @PatchMapping("/{id}/start")
    @PreAuthorize("hasRole('DOCTOR')")
    public ApiResponse<AppointmentDto> startExam(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ApiResponse.ok(AppointmentDto.from(appointmentService.startExam(id, principal)));
    }

    @PatchMapping("/{id}/cancel")
    @PreAuthorize("hasAnyRole('PATIENT', 'RECEPTIONIST', 'ADMIN')")
    public ApiResponse<AppointmentDto> cancel(
            @PathVariable Long id,
            @Valid @RequestBody CancelRequest req,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ApiResponse.ok(AppointmentDto.from(appointmentService.cancel(id, req.reason().trim(), principal)));
    }

    @PostMapping("/{id}/reschedule")
    @PreAuthorize("hasAnyRole('PATIENT', 'RECEPTIONIST', 'ADMIN')")
    public ApiResponse<AppointmentDto> reschedule(
            @PathVariable Long id,
            @Valid @RequestBody RescheduleRequest req,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ApiResponse.ok(AppointmentDto.from(
                appointmentService.reschedule(id, req.newSlotStart(), req.newDoctorId(), principal)));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('PATIENT', 'RECEPTIONIST', 'ADMIN')")
    public ApiResponse<AppointmentDto> softDeleteCancel(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ApiResponse.ok(AppointmentDto.from(
                appointmentService.cancel(id, "Hủy lịch hẹn", principal)));
    }
}
