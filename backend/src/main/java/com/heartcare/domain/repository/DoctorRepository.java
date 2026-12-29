package com.heartcare.domain.repository;

import com.heartcare.domain.entity.Doctor;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface DoctorRepository extends JpaRepository<Doctor, Long> {
    Optional<Doctor> findByUserId(Long userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT d FROM Doctor d WHERE d.id = :id")
    Optional<Doctor> findByIdForUpdate(@Param("id") Long id);

    @Query("""
            SELECT d FROM Doctor d
            JOIN FETCH d.user u
            JOIN FETCH d.specialty s
            WHERE d.active = true
              AND (:specialtyId IS NULL OR s.id = :specialtyId)
            ORDER BY u.fullName ASC
            """)
    List<Doctor> findActiveBySpecialty(@Param("specialtyId") Long specialtyId);

    @Query("""
            SELECT d FROM Doctor d
            JOIN FETCH d.user u
            JOIN FETCH d.specialty s
            ORDER BY d.active DESC, u.fullName ASC
            """)
    List<Doctor> findAllWithDetails();
}
