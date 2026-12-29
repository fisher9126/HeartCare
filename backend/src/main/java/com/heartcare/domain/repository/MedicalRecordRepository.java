package com.heartcare.domain.repository;

import java.time.Instant;
import com.heartcare.domain.entity.MedicalRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface MedicalRecordRepository extends JpaRepository<MedicalRecord, Long> {

    boolean existsByAppointmentId(Long appointmentId);

    @Query("""
            SELECT DISTINCT m FROM MedicalRecord m
            LEFT JOIN FETCH m.prescriptionItems
            JOIN FETCH m.doctor d JOIN FETCH d.user
            JOIN FETCH m.appointment a
            WHERE m.id = :id AND m.deleted = false
            """)
    Optional<MedicalRecord> findActiveByIdWithDetails(@Param("id") Long id);

    @Query("""
            SELECT DISTINCT m FROM MedicalRecord m
            LEFT JOIN FETCH m.prescriptionItems
            JOIN FETCH m.doctor d JOIN FETCH d.user
            JOIN FETCH m.appointment a
            WHERE m.patient.id = :patientId AND m.deleted = false
            ORDER BY m.createdAt DESC
            """)
    List<MedicalRecord> findActiveByPatientIdWithDetails(@Param("patientId") Long patientId);

    @Query("""
            SELECT DISTINCT m FROM MedicalRecord m
            LEFT JOIN FETCH m.prescriptionItems
            JOIN FETCH m.doctor d JOIN FETCH d.user
            JOIN FETCH m.appointment a
            WHERE a.id = :appointmentId AND m.deleted = false
            """)
    Optional<MedicalRecord> findActiveByAppointmentIdWithDetails(@Param("appointmentId") Long appointmentId);

    @Query("""
            SELECT DISTINCT m FROM MedicalRecord m
            LEFT JOIN FETCH m.prescriptionItems
            JOIN FETCH m.doctor d JOIN FETCH d.user JOIN FETCH d.specialty
            JOIN FETCH m.patient p JOIN FETCH p.user
            JOIN FETCH m.appointment a
            ORDER BY m.createdAt DESC
            """)
    List<MedicalRecord> findAllForAdmin();

    @Query("""
            SELECT DISTINCT m FROM MedicalRecord m
            LEFT JOIN FETCH m.prescriptionItems
            JOIN FETCH m.doctor d JOIN FETCH d.user
            JOIN FETCH m.patient p JOIN FETCH p.user
            JOIN FETCH m.appointment a
            WHERE d.id = :doctorId AND m.deleted = false AND m.createdAt >= :from
            ORDER BY m.createdAt DESC
            """)
    List<MedicalRecord> findByDoctorSince(@Param("doctorId") Long doctorId, @Param("from") Instant from);

    @Query("SELECT DISTINCT m FROM MedicalRecord m WHERE m.id = :id")
    Optional<MedicalRecord> findAnyById(@Param("id") Long id);
}
