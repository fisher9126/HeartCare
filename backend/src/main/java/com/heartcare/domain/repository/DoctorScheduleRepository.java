package com.heartcare.domain.repository;

import com.heartcare.domain.entity.DoctorSchedule;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DoctorScheduleRepository extends JpaRepository<DoctorSchedule, Long> {
    List<DoctorSchedule> findByDoctorIdAndActiveTrueOrderByDayOfWeekAscStartTimeAsc(Long doctorId);
    List<DoctorSchedule> findByDoctorIdAndDayOfWeekAndActiveTrueOrderByStartTimeAsc(Long doctorId, short dayOfWeek);
}
