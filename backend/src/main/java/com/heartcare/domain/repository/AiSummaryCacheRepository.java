package com.heartcare.domain.repository;

import java.util.List;
import java.time.Instant;
import com.heartcare.domain.entity.AiSummaryCache;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface AiSummaryCacheRepository extends JpaRepository<AiSummaryCache, Long> {
    Optional<AiSummaryCache> findTopByPatientIdAndSourceHashOrderByCreatedAtDesc(Long patientId, String sourceHash);

    List<AiSummaryCache> findByCreatedAtAfter(Instant from);
}
