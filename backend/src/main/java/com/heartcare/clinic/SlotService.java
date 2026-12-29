package com.heartcare.clinic;

import com.heartcare.domain.entity.*;
import com.heartcare.domain.repository.AppointmentRepository;
import com.heartcare.domain.repository.DoctorAbsenceRepository;
import com.heartcare.domain.repository.DoctorScheduleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.util.*;

/**
 * Thuật toán sinh slot (F03) dùng chung cho API slot trống và API gợi ý bác sĩ có giờ khám sớm nhất.
 */
@Service
@RequiredArgsConstructor
public class SlotService {

    private final DoctorScheduleRepository scheduleRepository;
    private final DoctorAbsenceRepository absenceRepository;
    private final AppointmentRepository appointmentRepository;

    @Value("${app.booking.default-timezone:Asia/Ho_Chi_Minh}")
    private String defaultTimezone;

    public record Slot(Instant slotStart, Instant slotEnd, boolean available) {}

    public ZoneId zone() {
        return ZoneId.of(defaultTimezone);
    }

    @Transactional(readOnly = true)
    public List<Slot> generateSlots(Doctor doctor, LocalDate date) {
        ZoneId zone = zone();
        short dayOfWeek = (short) date.getDayOfWeek().getValue();
        List<DoctorSchedule> schedules = scheduleRepository
                .findByDoctorIdAndDayOfWeekAndActiveTrueOrderByStartTimeAsc(doctor.getId(), dayOfWeek);
        if (schedules.isEmpty()) {
            return List.of();
        }

        List<DoctorAbsence> absences = absenceRepository.findByDoctorIdAndAbsenceDate(doctor.getId(), date);
        boolean fullDayAbsent = absences.stream().anyMatch(a -> a.getStartTime() == null || a.getEndTime() == null);
        if (fullDayAbsent) {
            return List.of();
        }

        Instant dayStart = date.atStartOfDay(zone).toInstant();
        Instant dayEnd = date.plusDays(1).atStartOfDay(zone).toInstant();
        Set<Instant> bookedStarts = new HashSet<>();
        for (Appointment appt : appointmentRepository.findActiveByDoctorAndDay(doctor.getId(), dayStart, dayEnd)) {
            bookedStarts.add(appt.getSlotStart());
        }

        Instant now = Instant.now();
        int duration = doctor.getSlotDurationMinutes();
        List<Slot> slots = new ArrayList<>();
        for (DoctorSchedule sc : schedules) {
            LocalTime cursor = sc.getStartTime();
            while (!cursor.plusMinutes(duration).isAfter(sc.getEndTime())
                    && cursor.plusMinutes(duration).isAfter(cursor)) {
                LocalTime slotEndLocal = cursor.plusMinutes(duration);
                Instant sStart = ZonedDateTime.of(date, cursor, zone).toInstant();
                Instant sEnd = ZonedDateTime.of(date, slotEndLocal, zone).toInstant();
                LocalTime c = cursor;
                boolean inAbsence = absences.stream().anyMatch(a ->
                        c.isBefore(a.getEndTime()) && slotEndLocal.isAfter(a.getStartTime()));
                boolean available = sStart.isAfter(now) && !inAbsence && !bookedStarts.contains(sStart);
                slots.add(new Slot(sStart, sEnd, available));
                cursor = slotEndLocal;
            }
        }
        slots.sort(Comparator.comparing(Slot::slotStart));
        return slots;
    }

    /** Tìm slot trống sớm nhất trong {@code days} ngày tới (tính cả hôm nay). */
    @Transactional(readOnly = true)
    public Optional<Slot> findEarliestSlot(Doctor doctor, int days) {
        LocalDate today = LocalDate.now(zone());
        for (int i = 0; i < days; i++) {
            Optional<Slot> first = generateSlots(doctor, today.plusDays(i)).stream()
                    .filter(Slot::available).findFirst();
            if (first.isPresent()) return first;
        }
        return Optional.empty();
    }

    @Transactional(readOnly = true)
    public long countAvailable(Doctor doctor, int days) {
        LocalDate today = LocalDate.now(zone());
        long total = 0;
        for (int i = 0; i < days; i++) {
            total += generateSlots(doctor, today.plusDays(i)).stream().filter(Slot::available).count();
        }
        return total;
    }
}
