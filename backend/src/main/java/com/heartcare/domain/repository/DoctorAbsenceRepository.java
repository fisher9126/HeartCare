package com.heartcare.domain.repository;

import com.heartcare.domain.entity.DoctorAbsence;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;

public interface DoctorAbsenceRepository extends JpaRepository<DoctorAbsence, Long> {
    List<DoctorAbsence> findByDoctorIdAndAbsenceDate(Long doctorId, LocalDate absenceDate);
    List<DoctorAbsence> findByDoctorIdOrderByAbsenceDateDesc(Long doctorId);

    List<DoctorAbsence> findByDoctorIdAndAbsenceDateGreaterThanEqualOrderByAbsenceDateAscStartTimeAsc(Long doctorId, LocalDate from);
}
