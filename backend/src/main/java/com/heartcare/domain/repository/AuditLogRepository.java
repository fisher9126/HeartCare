package com.heartcare.domain.repository;

import com.heartcare.domain.entity.AuditLog;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {

    @Query("""
            SELECT l FROM AuditLog l
            WHERE l.createdAt >= :from
              AND (:action IS NULL OR :action = '' OR l.action = :action)
              AND (:entityType IS NULL OR :entityType = '' OR l.entityType = :entityType)
              AND (:keyword IS NULL OR :keyword = ''
                   OR LOWER(l.actorEmail) LIKE LOWER(CONCAT('%', :keyword, '%'))
                   OR LOWER(l.detail) LIKE LOWER(CONCAT('%', :keyword, '%')))
            ORDER BY l.createdAt DESC
            """)
    List<AuditLog> search(@Param("from") Instant from,
                          @Param("action") String action,
                          @Param("entityType") String entityType,
                          @Param("keyword") String keyword,
                          Pageable pageable);
}
