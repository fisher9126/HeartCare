package com.heartcare.common;

import com.heartcare.domain.entity.AuditLog;
import com.heartcare.domain.repository.AuditLogRepository;
import com.heartcare.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

/**
 * Ghi nhật ký thao tác nghiệp vụ (audit log) phục vụ màn SCR-10 "Theo dõi log hệ thống".
 * Lỗi ghi log không được làm hỏng nghiệp vụ chính nên mọi exception đều bị nuốt và chỉ ghi warn.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AuditService {

    private final AuditLogRepository auditLogRepository;

    public void record(String action, String entityType, Long entityId, String detail) {
        try {
            AuditLog.AuditLogBuilder b = AuditLog.builder()
                    .action(action)
                    .entityType(entityType)
                    .entityId(entityId)
                    .detail(detail != null && detail.length() > 2000 ? detail.substring(0, 2000) : detail);
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.getPrincipal() instanceof UserPrincipal p) {
                b.actorId(p.getId()).actorEmail(p.getEmail()).actorRole(p.getRole().name());
            } else {
                b.actorEmail("system");
            }
            auditLogRepository.save(b.build());
        } catch (Exception ex) {
            log.warn("Cannot write audit log {} {}#{}: {}", action, entityType, entityId, ex.getMessage());
        }
    }

    /** Ghi log cho thao tác của người dùng chưa đăng nhập (đăng ký, đăng nhập). */
    public void recordAs(Long actorId, String actorEmail, String actorRole,
                         String action, String entityType, Long entityId, String detail) {
        try {
            auditLogRepository.save(AuditLog.builder()
                    .actorId(actorId).actorEmail(actorEmail).actorRole(actorRole)
                    .action(action).entityType(entityType).entityId(entityId).detail(detail)
                    .build());
        } catch (Exception ex) {
            log.warn("Cannot write audit log {}: {}", action, ex.getMessage());
        }
    }
}
