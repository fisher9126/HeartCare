package com.heartcare.ai;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.heartcare.common.BusinessException;
import com.heartcare.domain.entity.AiSummaryCache;
import com.heartcare.domain.entity.MedicalRecord;
import com.heartcare.domain.entity.Patient;
import com.heartcare.domain.repository.AiSummaryCacheRepository;
import com.heartcare.domain.repository.MedicalRecordRepository;
import com.heartcare.domain.repository.PatientRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class AiSummaryService {

    private final PatientRepository patientRepository;
    private final MedicalRecordRepository medicalRecordRepository;
    private final AiSummaryCacheRepository summaryCacheRepository;
    private final PiiMaskingService piiMaskingService;
    private final LlmGatewayClient llmClient;
    private final ObjectMapper objectMapper;

    @Value("${app.ai.summary-timeout-ms:4500}")
    private int summaryTimeoutMs;

    public record SummaryPayload(
            List<String> allergiesHighlight,
            List<String> chronicConditions,
            List<String> recentMedications,
            String clinicalSummary,
            String attentionNotes
    ) {}

    public record SummaryResponse(
            SummaryPayload summary,
            boolean cached,
            int latencyMs
    ) {}

    @Transactional
    public SummaryResponse summarizePatient(Long patientId) {
        long startNs = System.nanoTime();
        Patient patient = patientRepository.findById(patientId)
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy bệnh nhân."));

        List<MedicalRecord> records = medicalRecordRepository.findActiveByPatientIdWithDetails(patientId)
                .stream().limit(5).toList();

        String rawContext = buildContext(patient, records);
        String maskedContext = piiMaskingService.mask(rawContext, patient.getUser().getFullName());
        String sourceHash = sha256(maskedContext);

        // Cache hit (< 50ms)
        var cachedOpt = summaryCacheRepository.findTopByPatientIdAndSourceHashOrderByCreatedAtDesc(patientId, sourceHash);
        if (cachedOpt.isPresent()) {
            try {
                SummaryPayload payload = objectMapper.readValue(cachedOpt.get().getSummaryJson(), SummaryPayload.class);
                int latencyMs = (int) ((System.nanoTime() - startNs) / 1_000_000L);
                return new SummaryResponse(payload, true, latencyMs);
            } catch (Exception ignored) {
                // Recompute if cached JSON is malformed
            }
        }

        SummaryPayload result = null;
        String serialized = null;
        try {
            String systemPrompt = """
                    Bạn là trợ lý tóm tắt hồ sơ bệnh án cho bác sĩ. Chỉ trả JSON với đúng 5 trường:
                    allergiesHighlight (string[]), chronicConditions (string[]), recentMedications (string[]),
                    clinicalSummary (string ngắn gọn tiếng Việt), attentionNotes (string).
                    """;
            String rawJson = llmClient.chatJson(systemPrompt, maskedContext, summaryTimeoutMs);
            result = objectMapper.readValue(rawJson, SummaryPayload.class);
            serialized = objectMapper.writeValueAsString(result);
        } catch (Exception ex) {
            log.warn("AI summary fallback for patientId={}: {}", patientId, ex.getMessage());
            result = buildDeterministicFallback(patient, records);
            try {
                serialized = objectMapper.writeValueAsString(result);
            } catch (Exception ignored) {
                serialized = "{}";
            }
        }

        int latencyMs = (int) ((System.nanoTime() - startNs) / 1_000_000L);
        summaryCacheRepository.save(AiSummaryCache.builder()
                .patient(patient)
                .sourceHash(sourceHash)
                .summaryJson(serialized)
                .latencyMs(latencyMs)
                .build());

        return new SummaryResponse(result, false, latencyMs);
    }

    private String buildContext(Patient p, List<MedicalRecord> records) {
        StringBuilder sb = new StringBuilder();
        sb.append("BloodType: ").append(p.getBloodType()).append('\n');
        sb.append("Allergies: ").append(p.getAllergies()).append('\n');
        sb.append("MedicalHistory: ").append(p.getMedicalHistory()).append('\n');
        for (MedicalRecord r : records) {
            sb.append("Visit ").append(r.getCreatedAt()).append(" | Diagnosis: ").append(r.getDiagnosis());
            if (!r.getPrescriptionItems().isEmpty()) {
                sb.append(" | Meds: ");
                r.getPrescriptionItems().forEach(m -> sb.append(m.getMedicineName()).append(" ").append(m.getDosage()).append("; "));
            }
            sb.append('\n');
        }
        return sb.toString();
    }

    private SummaryPayload buildDeterministicFallback(Patient p, List<MedicalRecord> records) {
        List<String> allergies = (p.getAllergies() != null && !p.getAllergies().isBlank())
                ? List.of(p.getAllergies()) : List.of();
        List<String> history = (p.getMedicalHistory() != null && !p.getMedicalHistory().isBlank())
                ? List.of(p.getMedicalHistory()) : List.of();
        List<String> recentMeds = records.stream()
                .flatMap(r -> r.getPrescriptionItems().stream())
                .map(m -> m.getMedicineName() + " (" + m.getDosage() + ")")
                .distinct().limit(5).toList();
        String summary = records.isEmpty()
                ? "Bệnh nhân chưa có lịch sử khám trước đó tại phòng khám."
                : "Đã ghi nhận " + records.size() + " lần khám gần đây. Chẩn đoán gần nhất: " + records.get(0).getDiagnosis();
        String attention = allergies.isEmpty()
                ? "Kiểm tra dấu hiệu sinh tồn trước khi kê đơn."
                : "Chú ý dị ứng: " + String.join(", ", allergies);
        return new SummaryPayload(allergies, history, recentMeds, summary, attention);
    }

    private String sha256(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hash = md.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }
}
