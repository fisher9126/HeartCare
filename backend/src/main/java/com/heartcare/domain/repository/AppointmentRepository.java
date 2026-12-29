package com.heartcare.domain.repository;

import com.heartcare.domain.entity.Appointment;
import com.heartcare.domain.entity.AppointmentStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface AppointmentRepository extends JpaRepository<Appointment, Long> {

    @Query("""
            SELECT a FROM Appointment a
            WHERE a.doctor.id = :doctorId
              AND a.slotStart >= :dayStart
              AND a.slotStart < :dayEnd
              AND a.status <> 'CANCELLED'
            """)
    List<Appointment> findActiveByDoctorAndDay(
            @Param("doctorId") Long doctorId,
            @Param("dayStart") Instant dayStart,
            @Param("dayEnd") Instant dayEnd);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            SELECT a FROM Appointment a
            WHERE a.doctor.id = :doctorId
              AND a.slotStart = :slotStart
              AND a.status <> 'CANCELLED'
            """)
    Optional<Appointment> findActiveSlotForUpdate(
            @Param("doctorId") Long doctorId,
            @Param("slotStart") Instant slotStart);

    @Query("""
            SELECT a FROM Appointment a
            JOIN FETCH a.patient p JOIN FETCH p.user
            JOIN FETCH a.doctor d JOIN FETCH d.user JOIN FETCH d.specialty
            WHERE a.patient.id = :patientId
            ORDER BY a.slotStart DESC
            """)
    List<Appointment> findByPatientIdWithDetails(@Param("patientId") Long patientId);

    @Query("""
            SELECT a FROM Appointment a
            JOIN FETCH a.patient p JOIN FETCH p.user
            JOIN FETCH a.doctor d JOIN FETCH d.user JOIN FETCH d.specialty
            WHERE a.doctor.id = :doctorId
              AND (:status IS NULL OR a.status = :status)
            ORDER BY a.slotStart ASC
            """)
    List<Appointment> findByDoctorIdWithDetails(
            @Param("doctorId") Long doctorId,
            @Param("status") AppointmentStatus status);

    @Query("""
            SELECT a FROM Appointment a
            JOIN FETCH a.patient p JOIN FETCH p.user
            JOIN FETCH a.doctor d JOIN FETCH d.user JOIN FETCH d.specialty
            WHERE (:status IS NULL OR a.status = :status)
            ORDER BY a.slotStart DESC
            """)
    List<Appointment> findAllWithDetails(@Param("status") AppointmentStatus status);

    @Query("""
            SELECT a FROM Appointment a
            JOIN FETCH a.patient p JOIN FETCH p.user
            JOIN FETCH a.doctor d JOIN FETCH d.user JOIN FETCH d.specialty
            WHERE a.slotStart >= :from AND a.slotStart < :to
              AND (:status IS NULL OR a.status = :status)
              AND (:doctorId IS NULL OR d.id = :doctorId)
            ORDER BY a.slotStart ASC
            """)
    List<Appointment> searchInRange(
            @Param("from") Instant from,
            @Param("to") Instant to,
            @Param("status") AppointmentStatus status,
            @Param("doctorId") Long doctorId);

    boolean existsByDoctorIdAndPatientId(Long doctorId, Long patientId);

    @Query("""
            SELECT a FROM Appointment a
            WHERE a.doctor.id = :doctorId
              AND a.slotStart >= :from AND a.slotStart < :to
              AND a.status IN ('BOOKED', 'CHECKED_IN')
            ORDER BY a.slotStart ASC
            """)
    List<Appointment> findActiveByDoctorInRange(
            @Param("doctorId") Long doctorId,
            @Param("from") Instant from,
            @Param("to") Instant to);

    boolean existsByPatientIdAndSlotStartAndStatusNot(Long patientId, Instant slotStart, AppointmentStatus status);
}
