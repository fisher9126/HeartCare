package com.heartcare.domain.repository;

import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;
import java.util.List;
import com.heartcare.domain.entity.AiTriageLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;

public interface AiTriageLogRepository extends JpaRepository<AiTriageLog, Long> {
    long countByPatientIdAndCreatedAtAfter(Long patientId, Instant after);

    @Query("SELECT l FROM AiTriageLog l LEFT JOIN FETCH l.suggestedSpecialty WHERE l.createdAt >= :from")
    List<AiTriageLog> findSince(@Param("from") Instant from);
}
