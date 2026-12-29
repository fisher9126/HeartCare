package com.heartcare.ai;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.heartcare.common.BusinessException;
import com.heartcare.domain.entity.AiTriageLog;
import com.heartcare.domain.entity.Patient;
import com.heartcare.domain.entity.Specialty;
import com.heartcare.domain.repository.AiTriageLogRepository;
import com.heartcare.domain.repository.PatientRepository;
import com.heartcare.domain.repository.SpecialtyRepository;
import com.heartcare.security.UserPrincipal;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class AiTriageService {

    private static final String DISCLAIMER =
            "Thông tin chỉ mang tính chất gợi ý chuyên khoa, không thay thế chẩn đoán y khoa.";

    private static final List<String> EMERGENCY_KEYWORDS = List.of(
            "đau ngực", "khó thở", "ngất", "co giật", "chảy máu nhiều", "đột quỵ", "liệt");

    private final PiiMaskingService piiMaskingService;
    private final LlmGatewayClient llmClient;
    private final ObjectMapper objectMapper;
    private final Validator validator;
    private final SpecialtyRepository specialtyRepository;
    private final PatientRepository patientRepository;
    private final AiTriageLogRepository triageLogRepository;

    @Value("${app.ai.triage-timeout-ms:8000}")
    private int timeoutMs;

    @Value("${app.ai.max-retries:2}")
    private int maxRetries;

    @Value("${app.ai.rate-limit-per-hour:10}")
    private long rateLimitPerHour;

    public record LlmTriagePayload(
            @NotBlank String suggestedSpecialtyCode,
            @NotBlank String suggestedSpecialtyName,
            @NotBlank String confidence,
            @NotBlank String priorityLevel,
            @NotNull Boolean isEmergency,
            @NotBlank String reasoning
    ) {}

    public record TriageResponse(
            String suggestedSpecialtyCode,
            String suggestedSpecialtyName,
            String confidence,
            String priorityLevel,
            boolean isEmergency,
            String reasoning,
            String disclaimer,
            boolean usedFallback,
            List<String> availableSpecialties
    ) {}

    @Transactional
    public TriageResponse triage(String rawSymptoms, UserPrincipal principal) {
        long startNs = System.nanoTime();
        Patient patient = patientRepository.findByUserId(principal.getId())
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy hồ sơ bệnh nhân."));

        long recentCount = triageLogRepository.countByPatientIdAndCreatedAtAfter(
                patient.getId(), Instant.now().minusSeconds(3600));
        if (recentCount >= rateLimitPerHour) {
            throw new BusinessException(HttpStatus.TOO_MANY_REQUESTS,
                    "AI_RATE_LIMIT_EXCEEDED", "Bạn đã vượt quá giới hạn lượt gợi ý AI trong giờ này.");
        }

        String masked = piiMaskingService.mask(rawSymptoms, patient.getUser().getFullName());
        List<Specialty> specialties = specialtyRepository.findByActiveTrueOrderByNameAsc();
        String specialtyCatalog = specialties.stream()
                .map(s -> s.getCode() + ":" + s.getName())
                .collect(Collectors.joining(", "));

        String systemPrompt = """
                Bạn là trợ lý phân luồng chuyên khoa phòng khám.
                Chỉ trả về JSON hợp lệ với đúng các trường:
                suggestedSpecialtyCode, suggestedSpecialtyName, confidence (HIGH/MEDIUM/LOW),
                priorityLevel (URGENT/NORMAL), isEmergency (boolean), reasoning (tiếng Việt ngắn gọn).
                Danh sách chuyên khoa hợp lệ: [%s].
                Không chẩn đoán bệnh. Nếu có dấu hiệu nguy hiểm (đau ngực, khó thở, ngất, đột quỵ), đặt isEmergency=true.
                """.formatted(specialtyCatalog);

        LlmTriagePayload validated = null;
        String rawJson = null;

        for (int attempt = 0; attempt <= maxRetries; attempt++) {
            try {
                rawJson = llmClient.chatJson(systemPrompt, masked, timeoutMs);
                LlmTriagePayload candidate = objectMapper.readValue(rawJson, LlmTriagePayload.class);
                Set<ConstraintViolation<LlmTriagePayload>> violations = validator.validate(candidate);
                boolean validCode = specialties.stream()
                        .anyMatch(s -> s.getCode().equalsIgnoreCase(candidate.suggestedSpecialtyCode()));
                if (violations.isEmpty() && validCode) {
                    validated = candidate;
                    break;
                }
            } catch (Exception ex) {
                log.warn("AI triage attempt {} failed: {}", attempt + 1, ex.getMessage());
            }
        }

        int latencyMs = (int) ((System.nanoTime() - startNs) / 1_000_000L);
        boolean keywordEmergency = EMERGENCY_KEYWORDS.stream()
                .anyMatch(k -> masked.toLowerCase().contains(k));

        if (validated != null) {
            String code = validated.suggestedSpecialtyCode();
            Specialty matched = specialties.stream()
                    .filter(s -> s.getCode().equalsIgnoreCase(code))
                    .findFirst()
                    .orElse(null);
            boolean emergency = Boolean.TRUE.equals(validated.isEmergency()) || keywordEmergency;

            triageLogRepository.save(AiTriageLog.builder()
                    .patient(patient)
                    .maskedSymptoms(masked)
                    .suggestedSpecialty(matched)
                    .responseJson(rawJson)
                    .emergency(emergency)
                    .usedFallback(false)
                    .latencyMs(latencyMs)
                    .build());

            return new TriageResponse(
                    matched != null ? matched.getCode() : validated.suggestedSpecialtyCode(),
                    matched != null ? matched.getName() : validated.suggestedSpecialtyName(),
                    validated.confidence(),
                    emergency ? "URGENT" : validated.priorityLevel(),
                    emergency,
                    validated.reasoning(),
                    DISCLAIMER,
                    false,
                    specialties.stream().map(Specialty::getName).toList()
            );
        }

        // Fallback (R01 + F09)
        triageLogRepository.save(AiTriageLog.builder()
                .patient(patient)
                .maskedSymptoms(masked)
                .responseJson(null)
                .emergency(keywordEmergency)
                .usedFallback(true)
                .latencyMs(latencyMs)
                .build());

        return new TriageResponse(
                null,
                null,
                "LOW",
                keywordEmergency ? "URGENT" : "NORMAL",
                keywordEmergency,
                "Hệ thống AI tạm thời bận. Vui lòng chọn chuyên khoa trực tiếp từ danh sách bên dưới.",
                DISCLAIMER,
                true,
                specialties.stream().map(Specialty::getName).toList()
        );
    }
}
