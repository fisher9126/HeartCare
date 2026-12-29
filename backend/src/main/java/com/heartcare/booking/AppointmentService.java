package com.heartcare.booking;

import com.heartcare.common.AuditService;
import com.heartcare.common.BusinessException;
import com.heartcare.domain.entity.*;
import com.heartcare.domain.repository.*;
import com.heartcare.security.Role;
import com.heartcare.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AppointmentService {

    private final AppointmentRepository appointmentRepository;
    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final DoctorScheduleRepository scheduleRepository;
    private final DoctorAbsenceRepository absenceRepository;
    private final BookingNotificationService notificationService;
    private final AuditService auditService;

    @Value("${app.booking.min-cancel-hours-before:2}")
    private long minCancelHoursBefore;

    @Value("${app.booking.default-timezone:Asia/Ho_Chi_Minh}")
    private String defaultTimezone;

    @Transactional
    public Appointment book(Long doctorId, Instant slotStart, String symptomNote, Long explicitPatientId, UserPrincipal principal) {
        if (!slotStart.isAfter(Instant.now())) {
            throw BusinessException.badRequest("INVALID_SLOT", "Không thể đặt lịch trong quá khứ.");
        }

        Patient patient = resolvePatient(explicitPatientId, principal);
        Doctor doctor = doctorRepository.findByIdForUpdate(doctorId)
                .filter(Doctor::isActive)
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy bác sĩ."));

        ZoneId zone = ZoneId.of(defaultTimezone);
        ZonedDateTime zStart = slotStart.atZone(zone);
        LocalDate date = zStart.toLocalDate();
        LocalTime timeStart = zStart.toLocalTime();
        LocalTime timeEnd = timeStart.plusMinutes(doctor.getSlotDurationMinutes());
        Instant slotEnd = slotStart.plusSeconds(doctor.getSlotDurationMinutes() * 60L);

        validateDoctorAvailability(doctor, date, timeStart, timeEnd);

        // Pessimistic lock check + DB Partial Unique Index uq_doctor_slot_active (R04)
        if (appointmentRepository.findActiveSlotForUpdate(doctorId, slotStart).isPresent()) {
            throw BusinessException.conflict("SLOT_ALREADY_BOOKED",
                    "Khung giờ này vừa được người khác đặt, vui lòng chọn khung giờ khác.");
        }

        if (appointmentRepository.existsByPatientIdAndSlotStartAndStatusNot(
                patient.getId(), slotStart, AppointmentStatus.CANCELLED)) {
            throw BusinessException.conflict("PATIENT_SLOT_CONFLICT",
                    "Bệnh nhân đã có một lịch hẹn khác vào đúng khung giờ này.");
        }

        String bookingCode = generateBookingCode(date);
        Appointment saved = appointmentRepository.saveAndFlush(Appointment.builder()
                .bookingCode(bookingCode)
                .patient(patient)
                .doctor(doctor)
                .slotStart(slotStart)
                .slotEnd(slotEnd)
                .status(AppointmentStatus.BOOKED)
                .symptomNote(symptomNote)
                .build());

        notificationService.sendBookingConfirmation(
                patient.getUser().getEmail(), bookingCode, doctor.getUser().getFullName(), slotStart);

        return saved;
    }

    @Transactional
    public Appointment checkIn(Long appointmentId) {
        Appointment appt = getById(appointmentId);
        if (appt.getStatus() != AppointmentStatus.BOOKED) {
            throw BusinessException.badRequest("INVALID_STATUS_TRANSITION",
                    "Chỉ có thể check-in lịch hẹn đang ở trạng thái BOOKED.");
        }
        appt.setStatus(AppointmentStatus.CHECKED_IN);
        appt.setCheckedInAt(Instant.now());
        auditService.record("APPOINTMENT_CHECK_IN", "APPOINTMENT", appt.getId(), appt.getBookingCode());
        return appointmentRepository.save(appt);
    }

    @Transactional
    public Appointment startExam(Long appointmentId, UserPrincipal principal) {
        Appointment appt = getById(appointmentId);
        Doctor doctor = doctorRepository.findByUserId(principal.getId())
                .orElseThrow(() -> BusinessException.forbidden("FORBIDDEN", "Không tìm thấy hồ sơ bác sĩ."));
        if (!appt.getDoctor().getId().equals(doctor.getId())) {
            throw BusinessException.forbidden("FORBIDDEN", "Bạn không phụ trách lịch hẹn này.");
        }
        if (appt.getStatus() != AppointmentStatus.CHECKED_IN) {
            throw BusinessException.badRequest("INVALID_STATUS_TRANSITION",
                    "Bệnh nhân phải ở trạng thái CHECKED_IN trước khi bắt đầu khám.");
        }
        appt.setStatus(AppointmentStatus.IN_PROGRESS);
        auditService.record("APPOINTMENT_START_EXAM", "APPOINTMENT", appt.getId(), appt.getBookingCode());
        return appointmentRepository.save(appt);
    }

    @Transactional
    public Appointment cancel(Long appointmentId, String reason, UserPrincipal principal) {
        Appointment appt = getById(appointmentId);
        if (appt.getStatus() != AppointmentStatus.BOOKED && appt.getStatus() != AppointmentStatus.CHECKED_IN) {
            throw BusinessException.badRequest("INVALID_STATUS_TRANSITION",
                    "Không thể hủy lịch hẹn ở trạng thái " + appt.getStatus());
        }

        if (principal.getRole() == Role.PATIENT) {
            Patient patient = patientRepository.findByUserId(principal.getId())
                    .orElseThrow(() -> BusinessException.forbidden("FORBIDDEN", "Không tìm thấy hồ sơ bệnh nhân."));
            if (!appt.getPatient().getId().equals(patient.getId())) {
                throw BusinessException.forbidden("FORBIDDEN", "Bạn không có quyền hủy lịch hẹn của người khác.");
            }
            Instant deadline = appt.getSlotStart().minusSeconds(minCancelHoursBefore * 3600);
            if (Instant.now().isAfter(deadline)) {
                throw BusinessException.badRequest("INVALID_STATUS_TRANSITION",
                        "Chỉ được tự hủy trước giờ khám tối thiểu " + minCancelHoursBefore + " giờ. Vui lòng liên hệ lễ tân.");
            }
        }

        appt.setStatus(AppointmentStatus.CANCELLED);
        appt.setCancelReason(reason);
        Appointment saved = appointmentRepository.saveAndFlush(appt);
        auditService.record("APPOINTMENT_CANCEL", "APPOINTMENT", appt.getId(), appt.getBookingCode() + " | Lý do: " + reason);
        return saved;
    }

    @Transactional
    public Appointment reschedule(Long appointmentId, Instant newSlotStart, Long newDoctorId, UserPrincipal principal) {
        Appointment current = getById(appointmentId);
        Long targetDoctorId = current.getDoctor().getId();
        if (newDoctorId != null && !newDoctorId.equals(targetDoctorId)) {
            if (principal.getRole() == Role.PATIENT) {
                throw BusinessException.badRequest("VALIDATION_ERROR",
                        "Bệnh nhân chỉ được đổi giờ với cùng bác sĩ. Muốn đổi bác sĩ vui lòng hủy và đặt lịch mới.");
            }
            targetDoctorId = newDoctorId;
        }
        if (targetDoctorId.equals(current.getDoctor().getId()) && newSlotStart.equals(current.getSlotStart())) {
            throw BusinessException.badRequest("VALIDATION_ERROR", "Khung giờ mới trùng với khung giờ hiện tại.");
        }
        Appointment oldAppt = cancel(appointmentId, "Đổi sang khung giờ mới", principal);
        Appointment newAppt = book(
                targetDoctorId,
                newSlotStart,
                oldAppt.getSymptomNote(),
                oldAppt.getPatient().getId(),
                principal);
        newAppt.setRescheduledFrom(oldAppt);
        Appointment saved = appointmentRepository.save(newAppt);
        auditService.record("APPOINTMENT_RESCHEDULE", "APPOINTMENT", saved.getId(),
                oldAppt.getBookingCode() + " → " + saved.getBookingCode());
        return saved;
    }

    /** Lấy lịch hẹn có kiểm tra quyền: bệnh nhân chỉ xem lịch của mình, bác sĩ chỉ xem lịch mình phụ trách. */
    @Transactional(readOnly = true)
    public Appointment getByIdForPrincipal(Long id, UserPrincipal principal) {
        Appointment appt = getById(id);
        if (principal.getRole() == Role.PATIENT) {
            Patient p = patientRepository.findByUserId(principal.getId())
                    .orElseThrow(() -> BusinessException.forbidden("FORBIDDEN", "Không tìm thấy hồ sơ bệnh nhân."));
            if (!appt.getPatient().getId().equals(p.getId())) {
                throw BusinessException.forbidden("FORBIDDEN", "Bạn không có quyền xem lịch hẹn của người khác.");
            }
        } else if (principal.getRole() == Role.DOCTOR) {
            Doctor d = doctorRepository.findByUserId(principal.getId())
                    .orElseThrow(() -> BusinessException.forbidden("FORBIDDEN", "Không tìm thấy hồ sơ bác sĩ."));
            if (!appt.getDoctor().getId().equals(d.getId())) {
                throw BusinessException.forbidden("FORBIDDEN", "Bạn không phụ trách lịch hẹn này.");
            }
        }
        return appt;
    }

    /** Tìm kiếm lịch hẹn cho bảng điều phối lễ tân (lọc theo khoảng ngày, bác sĩ, trạng thái, từ khóa). */
    @Transactional(readOnly = true)
    public List<Appointment> search(LocalDate fromDate, LocalDate toDate, Long doctorId,
                                    AppointmentStatus status, String keyword) {
        ZoneId zone = ZoneId.of(defaultTimezone);
        Instant from = fromDate != null ? fromDate.atStartOfDay(zone).toInstant() : Instant.parse("2000-01-01T00:00:00Z");
        Instant to = toDate != null ? toDate.plusDays(1).atStartOfDay(zone).toInstant() : Instant.parse("2100-01-01T00:00:00Z");
        String k = keyword == null ? "" : keyword.trim().toLowerCase();
        return appointmentRepository.searchInRange(from, to, status, doctorId).stream()
                .filter(a -> k.isEmpty()
                        || a.getBookingCode().toLowerCase().contains(k)
                        || a.getPatient().getUser().getFullName().toLowerCase().contains(k)
                        || (a.getPatient().getUser().getPhone() != null && a.getPatient().getUser().getPhone().contains(k)))
                .toList();
    }

    @Transactional(readOnly = true)
    public Appointment getById(Long id) {
        return appointmentRepository.findById(id)
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy lịch hẹn."));
    }

    @Transactional(readOnly = true)
    public List<Appointment> getMyAppointments(UserPrincipal principal, AppointmentStatus status) {
        if (principal.getRole() == Role.PATIENT) {
            Patient p = patientRepository.findByUserId(principal.getId())
                    .orElseThrow(() -> BusinessException.notFound("Không tìm thấy hồ sơ bệnh nhân."));
            return appointmentRepository.findByPatientIdWithDetails(p.getId());
        }
        if (principal.getRole() == Role.DOCTOR) {
            Doctor d = doctorRepository.findByUserId(principal.getId())
                    .orElseThrow(() -> BusinessException.notFound("Không tìm thấy hồ sơ bác sĩ."));
            return appointmentRepository.findByDoctorIdWithDetails(d.getId(), status);
        }
        return appointmentRepository.findAllWithDetails(status);
    }

    @Transactional(readOnly = true)
    public List<Appointment> getAll(AppointmentStatus status) {
        return appointmentRepository.findAllWithDetails(status);
    }

    private Patient resolvePatient(Long explicitPatientId, UserPrincipal principal) {
        if (principal.getRole() == Role.PATIENT) {
            return patientRepository.findByUserId(principal.getId())
                    .orElseThrow(() -> BusinessException.notFound("Không tìm thấy hồ sơ bệnh nhân."));
        }
        if (explicitPatientId == null) {
            throw BusinessException.badRequest("VALIDATION_ERROR", "Vui lòng truyền patientId.");
        }
        Patient p = patientRepository.findById(explicitPatientId)
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy bệnh nhân."));
        if (!p.isActive()) {
            throw BusinessException.badRequest("PATIENT_INACTIVE", "Hồ sơ bệnh nhân đã bị khóa.");
        }
        return p;
    }

    private void validateDoctorAvailability(Doctor doctor, LocalDate date, LocalTime start, LocalTime end) {
        short dayOfWeek = (short) date.getDayOfWeek().getValue();
        List<DoctorSchedule> schedules = scheduleRepository
                .findByDoctorIdAndDayOfWeekAndActiveTrueOrderByStartTimeAsc(doctor.getId(), dayOfWeek);
        boolean fitsSchedule = schedules.stream()
                .anyMatch(s -> !start.isBefore(s.getStartTime()) && !end.isAfter(s.getEndTime()));
        if (!fitsSchedule) {
            throw BusinessException.badRequest("INVALID_SLOT", "Khung giờ nằm ngoài lịch làm việc của bác sĩ.");
        }

        List<DoctorAbsence> absences = absenceRepository.findByDoctorIdAndAbsenceDate(doctor.getId(), date);
        boolean isAbsent = absences.stream().anyMatch(a ->
                a.getStartTime() == null || a.getEndTime() == null
                        || (start.isBefore(a.getEndTime()) && end.isAfter(a.getStartTime())));
        if (isAbsent) {
            throw BusinessException.badRequest("INVALID_SLOT", "Bác sĩ có lịch nghỉ trong khung giờ này.");
        }
    }

    private String generateBookingCode(LocalDate date) {
        String datePart = date.format(DateTimeFormatter.BASIC_ISO_DATE);
        String randPart = UUID.randomUUID().toString().replace("-", "").substring(0, 4).toUpperCase();
        return "HC-" + datePart + "-" + randPart;
    }
}
