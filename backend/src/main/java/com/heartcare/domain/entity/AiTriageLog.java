package com.heartcare.domain.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;

@Entity
@Table(name = "ai_triage_logs")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AiTriageLog {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "patient_id")
    private Patient patient;

    @Column(name = "masked_symptoms", nullable = false, columnDefinition = "TEXT")
    private String maskedSymptoms;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "suggested_specialty_id")
    private Specialty suggestedSpecialty;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "response_json")
    private String responseJson;

    @Builder.Default
    @Column(name = "is_emergency", nullable = false)
    private boolean emergency = false;

    @Builder.Default
    @Column(name = "used_fallback", nullable = false)
    private boolean usedFallback = false;

    @Column(name = "latency_ms")
    private Integer latencyMs;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        this.createdAt = Instant.now();
    }
}
