package com.heartcare.admin;

import com.heartcare.common.ApiResponse;
import com.heartcare.domain.entity.*;
import com.heartcare.domain.repository.*;
import com.heartcare.security.Role;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.*;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Màn hình quản trị: Dashboard thống kê (SCR-12) và Nhật ký hệ thống (SCR-10).
 */
@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final UserRepository userRepository;
    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final SpecialtyRepository specialtyRepository;
    private final MedicineRepository medicineRepository;
    private final AppointmentRepository appointmentRepository;
    private final MedicalRecordRepository medicalRecordRepository;
    private final AiTriageLogRepository triageLogRepository;
    private final AiSummaryCacheRepository summaryCacheRepository;
    private final AuditLogRepository auditLogRepository;

    @Value("${app.booking.default-timezone:Asia/Ho_Chi_Minh}")
    private String defaultTimezone;

    public record Overview(long activeUsers, long lockedUsers, Map<String, Long> usersByRole,
                           long activePatients, long activeDoctors, long activeSpecialties, long activeMedicines,
                           long medicalRecords) {}

    public record AppointmentStats(long total, Map<String, Long> byStatus, double cancelRate, double completionRate,
                                   long todayTotal, long todayWaiting, long upcoming7Days) {}

    public record DailyPoint(LocalDate date, long booked, long completed, long cancelled) {}

    public record NamedCount(String name, long count) {}

    public record DoctorLoad(Long doctorId, String doctorName, String specialtyName, long total, long completed, long cancelled) {}

    public record AiStats(long triageTotal, long triageFallback, double fallbackRate, long emergencyCount,
                          double avgTriageLatencyMs, long summaryGenerated, double avgSummaryLatencyMs,
                          List<NamedCount> topSuggestedSpecialties) {}

    public record StatsResponse(int days, LocalDate fromDate, LocalDate toDate,
                                Overview overview, AppointmentStats appointments,
                                List<DailyPoint> daily, List<NamedCount> bySpecialty,
                                List<DoctorLoad> doctorLoad, AiStats ai) {}

    public record AuditLogDto(Long id, Instant createdAt, Long actorId, String actorEmail, String actorRole,
                              String action, String entityType, Long entityId, String detail) {
        static AuditLogDto from(AuditLog l) {
            return new AuditLogDto(l.getId(), l.getCreatedAt(), l.getActorId(), l.getActorEmail(), l.getActorRole(),
                    l.getAction(), l.getEntityType(), l.getEntityId(), l.getDetail());
        }
    }

    @GetMapping("/stats")
    @Transactional(readOnly = true)
    public ApiResponse<StatsResponse> stats(@RequestParam(defaultValue = "14") int days) {
        int window = Math.max(1, Math.min(days, 90));
        ZoneId zone = ZoneId.of(defaultTimezone);
        LocalDate today = LocalDate.now(zone);
        LocalDate fromDate = today.minusDays(window - 1L);
        Instant from = fromDate.atStartOfDay(zone).toInstant();
        Instant to = today.plusDays(1).atStartOfDay(zone).toInstant();

        // ---- Tổng quan ----
        List<User> users = userRepository.findAll();
        Map<String, Long> usersByRole = new LinkedHashMap<>();
        for (Role r : Role.values()) {
            usersByRole.put(r.name(), users.stream().filter(u -> u.getRole() == r && u.isActive()).count());
        }
        Overview overview = new Overview(
                users.stream().filter(User::isActive).count(),
                users.stream().filter(u -> !u.isActive()).count(),
                usersByRole,
                patientRepository.findAll().stream().filter(Patient::isActive).count(),
                doctorRepository.findActiveBySpecialty(null).size(),
                specialtyRepository.findByActiveTrueOrderByNameAsc().size(),
                medicineRepository.searchActive(null).size(),
                medicalRecordRepository.count());

        // ---- Lịch hẹn trong khoảng ----
        List<Appointment> appts = appointmentRepository.searchInRange(from, to, null, null);
        Map<String, Long> byStatus = new LinkedHashMap<>();
        for (AppointmentStatus s : AppointmentStatus.values()) {
            byStatus.put(s.name(), appts.stream().filter(a -> a.getStatus() == s).count());
        }
        long total = appts.size();
        long cancelled = byStatus.get("CANCELLED");
        long completed = byStatus.get("COMPLETED");
        Instant todayStart = today.atStartOfDay(zone).toInstant();
        List<Appointment> todayAppts = appts.stream().filter(a -> !a.getSlotStart().isBefore(todayStart)).toList();
        long upcoming = appointmentRepository.searchInRange(Instant.now(), Instant.now().plus(Duration.ofDays(7)), null, null)
                .stream().filter(a -> a.getStatus() == AppointmentStatus.BOOKED || a.getStatus() == AppointmentStatus.CHECKED_IN)
                .count();
        AppointmentStats apptStats = new AppointmentStats(
                total, byStatus,
                total == 0 ? 0 : round1(cancelled * 100.0 / total),
                (total - cancelled) == 0 ? 0 : round1(completed * 100.0 / (total - cancelled)),
                todayAppts.stream().filter(a -> a.getStatus() != AppointmentStatus.CANCELLED).count(),
                todayAppts.stream().filter(a -> a.getStatus() == AppointmentStatus.CHECKED_IN).count(),
                upcoming);

        // ---- Theo ngày ----
        Map<LocalDate, List<Appointment>> byDay = appts.stream()
                .collect(Collectors.groupingBy(a -> a.getSlotStart().atZone(zone).toLocalDate()));
        List<DailyPoint> daily = new ArrayList<>();
        for (LocalDate d = fromDate; !d.isAfter(today); d = d.plusDays(1)) {
            List<Appointment> list = byDay.getOrDefault(d, List.of());
            daily.add(new DailyPoint(d,
                    list.stream().filter(a -> a.getStatus() != AppointmentStatus.CANCELLED).count(),
                    list.stream().filter(a -> a.getStatus() == AppointmentStatus.COMPLETED).count(),
                    list.stream().filter(a -> a.getStatus() == AppointmentStatus.CANCELLED).count()));
        }

        // ---- Theo chuyên khoa ----
        List<NamedCount> bySpecialty = appts.stream()
                .filter(a -> a.getStatus() != AppointmentStatus.CANCELLED)
                .collect(Collectors.groupingBy(a -> a.getDoctor().getSpecialty().getName(), Collectors.counting()))
                .entrySet().stream()
                .map(e -> new NamedCount(e.getKey(), e.getValue()))
                .sorted(Comparator.comparingLong(NamedCount::count).reversed())
                .toList();

        // ---- Khối lượng theo bác sĩ ----
        List<DoctorLoad> doctorLoad = appts.stream()
                .collect(Collectors.groupingBy(a -> a.getDoctor().getId()))
                .values().stream()
                .map(list -> {
                    Doctor d = list.get(0).getDoctor();
                    return new DoctorLoad(d.getId(), d.getUser().getFullName(), d.getSpecialty().getName(),
                            list.stream().filter(a -> a.getStatus() != AppointmentStatus.CANCELLED).count(),
                            list.stream().filter(a -> a.getStatus() == AppointmentStatus.COMPLETED).count(),
                            list.stream().filter(a -> a.getStatus() == AppointmentStatus.CANCELLED).count());
                })
                .sorted(Comparator.comparingLong(DoctorLoad::total).reversed())
                .toList();

        // ---- AI ----
        List<AiTriageLog> logs = triageLogRepository.findSince(from);
        long fallback = logs.stream().filter(AiTriageLog::isUsedFallback).count();
        List<AiSummaryCache> summaries = summaryCacheRepository.findByCreatedAtAfter(from);
        List<NamedCount> topSuggested = logs.stream()
                .filter(l -> l.getSuggestedSpecialty() != null)
                .collect(Collectors.groupingBy(l -> l.getSuggestedSpecialty().getName(), Collectors.counting()))
                .entrySet().stream()
                .map(e -> new NamedCount(e.getKey(), e.getValue()))
                .sorted(Comparator.comparingLong(NamedCount::count).reversed())
                .limit(5).toList();
        AiStats ai = new AiStats(
                logs.size(), fallback,
                logs.isEmpty() ? 0 : round1(fallback * 100.0 / logs.size()),
                logs.stream().filter(AiTriageLog::isEmergency).count(),
                round1(logs.stream().filter(l -> l.getLatencyMs() != null).mapToInt(AiTriageLog::getLatencyMs).average().orElse(0)),
                summaries.size(),
                round1(summaries.stream().filter(s -> s.getLatencyMs() != null).mapToInt(AiSummaryCache::getLatencyMs).average().orElse(0)),
                topSuggested);

        return ApiResponse.ok(new StatsResponse(window, fromDate, today, overview, apptStats, daily, bySpecialty, doctorLoad, ai));
    }

    @GetMapping("/audit-logs")
    @Transactional(readOnly = true)
    public ApiResponse<List<AuditLogDto>> auditLogs(
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String entityType,
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "30") int days,
            @RequestParam(defaultValue = "200") int limit) {
        Instant from = Instant.now().minus(Duration.ofDays(Math.max(1, Math.min(days, 365))));
        return ApiResponse.ok(auditLogRepository.search(from, action, entityType, keyword,
                        PageRequest.of(0, Math.max(1, Math.min(limit, 1000))))
                .stream().map(AuditLogDto::from).toList());
    }

    private static double round1(double v) {
        return Math.round(v * 10.0) / 10.0;
    }
}
