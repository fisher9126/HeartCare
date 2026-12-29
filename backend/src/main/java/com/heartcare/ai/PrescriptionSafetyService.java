package com.heartcare.ai;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.heartcare.common.BusinessException;
import com.heartcare.domain.entity.MedicalRecord;
import com.heartcare.domain.entity.Patient;
import com.heartcare.domain.repository.MedicalRecordRepository;
import com.heartcare.domain.repository.PatientRepository;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;
import java.util.stream.Collectors;

/**
 * F10 — AI kiểm tra an toàn đơn thuốc trước khi bác sĩ lưu (dị ứng, tương tác thuốc, trùng nhóm hoạt chất).
 *
 * <p>Thiết kế 2 lớp:
 * <ol>
 *   <li><b>Rule engine nội bộ</b> (luôn chạy, phản hồi tức thì): đối chiếu dị ứng của bệnh nhân với nhóm thuốc,
 *   bảng cặp tương tác thường gặp, phát hiện kê trùng nhóm hoạt chất.</li>
 *   <li><b>LLM</b> (nếu có API key): bổ sung cảnh báo ngoài bảng quy tắc. Dữ liệu gửi đi chỉ gồm tên thuốc,
 *   dị ứng và bệnh nền đã ẩn danh PII. JSON trả về được validate; lỗi/timeout thì chỉ dùng kết quả rule engine.</li>
 * </ol>
 * Kết quả chỉ mang tính hỗ trợ, quyết định cuối cùng thuộc về bác sĩ.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PrescriptionSafetyService {

    public static final String DISCLAIMER =
            "Cảnh báo do hệ thống hỗ trợ ra quyết định lâm sàng tạo ra, không thay thế đánh giá chuyên môn của bác sĩ.";

    private final PatientRepository patientRepository;
    private final MedicalRecordRepository medicalRecordRepository;
    private final PiiMaskingService piiMaskingService;
    private final LlmGatewayClient llmClient;
    private final ObjectMapper objectMapper;
    private final Validator validator;

    @Value("${app.ai.summary-timeout-ms:4500}")
    private int timeoutMs;

    @Value("${app.booking.default-timezone:Asia/Ho_Chi_Minh}")
    private String defaultTimezone;

    // ---------------------------------------------------------------------------------------------
    // Cơ sở tri thức rút gọn (phục vụ demo đồ án; có thể mở rộng thành bảng CSDL)
    // ---------------------------------------------------------------------------------------------

    /** Nhóm thuốc → các từ khóa hoạt chất/biệt dược (đã bỏ dấu, chữ thường). */
    private static final Map<String, List<String>> DRUG_CLASSES = new LinkedHashMap<>();
    /** Từ khóa dị ứng → nhóm thuốc phải tránh. */
    private static final Map<String, List<String>> ALLERGY_TO_CLASSES = new LinkedHashMap<>();
    /** Nhóm tên hiển thị tiếng Việt. */
    private static final Map<String, String> CLASS_LABELS = new HashMap<>();
    private static final List<InteractionRule> INTERACTIONS = new ArrayList<>();

    record InteractionRule(String a, String b, String severity, String message) {}

    static {
        cls("PENICILLIN", "Kháng sinh nhóm Penicillin (Beta-lactam)",
                "penicillin", "amoxicillin", "amoxicilin", "ampicillin", "augmentin", "cloxacillin", "oxacillin", "piperacillin");
        cls("CEPHALOSPORIN", "Kháng sinh nhóm Cephalosporin (Beta-lactam)",
                "cef", "cephalexin", "zinnat", "ceftriaxone", "cefuroxime", "cefixime", "cefadroxil");
        cls("SULFONAMIDE", "Sulfonamide", "sulfamethoxazole", "cotrimoxazole", "bactrim", "biseptol", "sulfa");
        cls("NSAID", "Thuốc kháng viêm không steroid (NSAID)",
                "ibuprofen", "diclofenac", "naproxen", "meloxicam", "piroxicam", "celecoxib", "ketoprofen", "aspirin", "acetylsalicylic");
        cls("ASPIRIN", "Aspirin / Salicylat", "aspirin", "acetylsalicylic", "aspegic");
        cls("MACROLIDE", "Kháng sinh nhóm Macrolid", "clarithromycin", "erythromycin", "azithromycin");
        cls("STATIN", "Statin hạ mỡ máu", "simvastatin", "atorvastatin", "rosuvastatin", "lovastatin", "pravastatin");
        cls("ANTICOAGULANT", "Thuốc chống đông", "warfarin", "acenocoumarol", "sintrom", "rivaroxaban", "apixaban", "dabigatran", "heparin");
        cls("ANTIPLATELET", "Thuốc chống kết tập tiểu cầu", "clopidogrel", "plavix", "ticagrelor", "aspirin");
        cls("PPI", "Thuốc ức chế bơm proton (PPI)", "omeprazole", "esomeprazole", "lansoprazole", "pantoprazole", "rabeprazole");
        cls("ACEI", "Ức chế men chuyển (ACEi)", "enalapril", "lisinopril", "captopril", "perindopril", "ramipril", "coversyl");
        cls("ARB", "Chẹn thụ thể Angiotensin (ARB)", "losartan", "valsartan", "telmisartan", "irbesartan", "candesartan");
        cls("K_SPARING", "Lợi tiểu giữ kali", "spironolactone", "eplerenone", "amiloride");
        cls("NITRATE", "Nitrat", "nitroglycerin", "isosorbide", "nitromint");
        cls("PDE5", "Ức chế PDE5", "sildenafil", "tadalafil", "vardenafil");
        cls("CCB", "Chẹn kênh canxi", "amlodipine", "nifedipine", "felodipine", "diltiazem", "verapamil");
        cls("BETA_BLOCKER", "Chẹn beta", "bisoprolol", "metoprolol", "atenolol", "propranolol", "carvedilol", "nebivolol");
        cls("FLUOROQUINOLONE", "Kháng sinh nhóm Quinolon", "ciprofloxacin", "levofloxacin", "ofloxacin", "moxifloxacin");
        cls("CORTICOSTEROID", "Corticoid", "prednisolone", "methylprednisolone", "dexamethasone", "medrol", "hydrocortisone");
        cls("PARACETAMOL", "Paracetamol", "paracetamol", "acetaminophen", "panadol", "efferalgan", "hapacol");
        cls("METFORMIN", "Metformin", "metformin", "glucophage");
        cls("ANTIHISTAMINE", "Kháng histamin", "loratadine", "cetirizine", "fexofenadine", "chlorpheniramine", "desloratadine");

        allergy(List.of("penicillin", "penicilin", "amoxicillin", "amoxicilin", "beta-lactam", "beta lactam", "betalactam"),
                "PENICILLIN", "CEPHALOSPORIN");
        allergy(List.of("cephalosporin", "cef"), "CEPHALOSPORIN", "PENICILLIN");
        allergy(List.of("sulfa", "sulfonamide", "bactrim"), "SULFONAMIDE");
        allergy(List.of("aspirin", "nsaid", "khang viem", "ibuprofen", "salicylat"), "NSAID", "ASPIRIN");
        allergy(List.of("macrolid", "erythromycin", "clarithromycin", "azithromycin"), "MACROLIDE");
        allergy(List.of("quinolon", "ciprofloxacin", "levofloxacin"), "FLUOROQUINOLONE");
        allergy(List.of("paracetamol", "acetaminophen"), "PARACETAMOL");
        allergy(List.of("statin"), "STATIN");

        INTERACTIONS.add(new InteractionRule("ANTICOAGULANT", "NSAID", "HIGH",
                "Thuốc chống đông dùng cùng NSAID/Aspirin làm tăng mạnh nguy cơ xuất huyết (đặc biệt tiêu hóa)."));
        INTERACTIONS.add(new InteractionRule("ANTICOAGULANT", "ANTIPLATELET", "HIGH",
                "Phối hợp chống đông + chống kết tập tiểu cầu làm tăng nguy cơ chảy máu, cần chỉ định rõ ràng và theo dõi."));
        INTERACTIONS.add(new InteractionRule("NITRATE", "PDE5", "HIGH",
                "Nitrat + thuốc ức chế PDE5 có thể gây tụt huyết áp nghiêm trọng — chống chỉ định phối hợp."));
        INTERACTIONS.add(new InteractionRule("STATIN", "MACROLIDE", "HIGH",
                "Clarithromycin/Erythromycin ức chế CYP3A4 làm tăng nồng độ statin, nguy cơ tiêu cơ vân."));
        INTERACTIONS.add(new InteractionRule("ACEI", "K_SPARING", "MEDIUM",
                "ACEi + lợi tiểu giữ kali có nguy cơ tăng kali máu — cần theo dõi điện giải."));
        INTERACTIONS.add(new InteractionRule("ARB", "K_SPARING", "MEDIUM",
                "ARB + lợi tiểu giữ kali có nguy cơ tăng kali máu — cần theo dõi điện giải."));
        INTERACTIONS.add(new InteractionRule("ACEI", "ARB", "MEDIUM",
                "Phối hợp ACEi + ARB (ức chế kép hệ RAA) làm tăng nguy cơ tăng kali máu và suy thận, không khuyến cáo."));
        INTERACTIONS.add(new InteractionRule("ANTIPLATELET", "PPI", "LOW",
                "Omeprazole/Esomeprazole có thể giảm hiệu quả Clopidogrel; cân nhắc Pantoprazole nếu cần PPI."));
        INTERACTIONS.add(new InteractionRule("NSAID", "CORTICOSTEROID", "MEDIUM",
                "NSAID + Corticoid làm tăng nguy cơ loét/xuất huyết tiêu hóa — cân nhắc thêm thuốc bảo vệ dạ dày."));
        INTERACTIONS.add(new InteractionRule("NSAID", "ACEI", "MEDIUM",
                "NSAID có thể làm giảm tác dụng hạ áp của ACEi và tăng nguy cơ suy thận."));
        INTERACTIONS.add(new InteractionRule("NSAID", "ARB", "MEDIUM",
                "NSAID có thể làm giảm tác dụng hạ áp của ARB và tăng nguy cơ suy thận."));
        INTERACTIONS.add(new InteractionRule("FLUOROQUINOLONE", "CORTICOSTEROID", "MEDIUM",
                "Quinolon + Corticoid làm tăng nguy cơ viêm/đứt gân, đặc biệt ở người cao tuổi."));
        INTERACTIONS.add(new InteractionRule("BETA_BLOCKER", "CCB", "LOW",
                "Chẹn beta + Diltiazem/Verapamil có thể gây chậm nhịp tim, block nhĩ thất — theo dõi mạch."));
    }

    private static void cls(String code, String label, String... keywords) {
        DRUG_CLASSES.put(code, List.of(keywords));
        CLASS_LABELS.put(code, label);
    }

    private static void allergy(List<String> keywords, String... classes) {
        for (String k : keywords) ALLERGY_TO_CLASSES.put(k, List.of(classes));
    }

    // ---------------------------------------------------------------------------------------------
    // DTO
    // ---------------------------------------------------------------------------------------------

    public record CheckItem(@NotBlank String medicineName) {}

    public record Warning(String type, String severity, List<String> medicines, String message, String source) {}

    public record CheckResponse(
            String overallRisk,
            List<Warning> warnings,
            List<String> patientAllergies,
            List<String> activeMedications,
            boolean llmUsed,
            boolean usedFallback,
            int latencyMs,
            String disclaimer
    ) {}

    /** Schema JSON bắt buộc LLM trả về. */
    public record LlmWarning(
            @NotBlank @Pattern(regexp = "ALLERGY|INTERACTION|DUPLICATE|CONTRAINDICATION|DOSAGE") String type,
            @NotBlank @Pattern(regexp = "HIGH|MEDIUM|LOW") String severity,
            @NotNull List<String> medicines,
            @NotBlank String message
    ) {}

    public record LlmPayload(@NotNull List<LlmWarning> warnings) {}

    // ---------------------------------------------------------------------------------------------

    @Transactional(readOnly = true)
    public CheckResponse check(Long patientId, List<String> medicineNames) {
        long startNs = System.nanoTime();
        Patient patient = patientRepository.findById(patientId)
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy bệnh nhân."));
        List<String> meds = medicineNames.stream()
                .filter(Objects::nonNull).map(String::trim).filter(s -> !s.isEmpty()).distinct().toList();

        // Thuốc bệnh nhân còn đang dùng từ các đơn trước (chưa hết số ngày điều trị)
        List<String> activeMeds = findActiveMedications(patientId);
        List<String> allergies = splitList(patient.getAllergies());

        List<Warning> warnings = new ArrayList<>(ruleBasedCheck(meds, activeMeds, allergies));

        boolean llmUsed = false;
        boolean fallback = false;
        if (!meds.isEmpty()) {
            try {
                List<Warning> llmWarnings = llmCheck(patient, meds, activeMeds, allergies);
                llmUsed = true;
                for (Warning w : llmWarnings) {
                    boolean duplicate = warnings.stream().anyMatch(x ->
                            x.type().equals(w.type()) && new HashSet<>(lower(x.medicines())).containsAll(lower(w.medicines())));
                    if (!duplicate) warnings.add(w);
                }
            } catch (Exception ex) {
                fallback = true;
                log.info("Prescription safety LLM unavailable, rule engine only: {}", ex.getMessage());
            }
        }

        warnings.sort(Comparator.comparingInt(w -> severityRank(w.severity())));
        String overall = warnings.isEmpty() ? "NONE" : warnings.get(0).severity();
        int latencyMs = (int) ((System.nanoTime() - startNs) / 1_000_000L);
        return new CheckResponse(overall, warnings, allergies, activeMeds, llmUsed, fallback, latencyMs, DISCLAIMER);
    }

    // ------------------------------ Rule engine ------------------------------

    List<Warning> ruleBasedCheck(List<String> meds, List<String> activeMeds, List<String> allergies) {
        List<Warning> out = new ArrayList<>();
        Map<String, Set<String>> classesByMed = new LinkedHashMap<>();
        for (String m : meds) classesByMed.put(m, classify(m));

        // 1. Dị ứng: nhóm đầu tiên trong ALLERGY_TO_CLASSES là nhóm chính (HIGH), các nhóm sau là dị ứng chéo (MEDIUM)
        for (String allergy : allergies) {
            String a = normalize(allergy);
            Set<String> primary = new LinkedHashSet<>();
            Set<String> crossClasses = new LinkedHashSet<>();
            ALLERGY_TO_CLASSES.forEach((k, v) -> {
                if (a.contains(k)) {
                    primary.add(v.get(0));
                    crossClasses.addAll(v.subList(1, v.size()));
                }
            });
            crossClasses.removeAll(primary);
            for (String m : meds) {
                Set<String> cs = classesByMed.get(m);
                boolean directName = a.length() >= 4 && normalize(m).contains(a);
                Optional<String> hitPrimary = cs.stream().filter(primary::contains).findFirst();
                Optional<String> hitCross = cs.stream().filter(crossClasses::contains).findFirst();
                if (directName || hitPrimary.isPresent()) {
                    String label = hitPrimary.map(CLASS_LABELS::get).orElse(m);
                    out.add(new Warning("ALLERGY", "HIGH", List.of(m),
                            "Bệnh nhân dị ứng \"" + allergy + "\" — " + m + " thuộc nhóm " + label
                                    + ". Không nên kê, cân nhắc thay thuốc khác nhóm.", "RULE"));
                } else if (hitCross.isPresent()) {
                    out.add(new Warning("ALLERGY", "MEDIUM", List.of(m),
                            "Bệnh nhân dị ứng \"" + allergy + "\" — " + m + " thuộc nhóm "
                                    + CLASS_LABELS.get(hitCross.get()) + ", có nguy cơ dị ứng chéo. Theo dõi khi dùng.", "RULE"));
                }
            }
        }

        // 2. Tương tác giữa thuốc trong đơn và với thuốc đang dùng
        List<String> all = new ArrayList<>(meds);
        for (String am : activeMeds) if (!containsIgnoreCase(all, am)) all.add(am);
        Map<String, Set<String>> allClasses = new LinkedHashMap<>();
        for (String m : all) allClasses.put(m, classify(m));
        for (int i = 0; i < all.size(); i++) {
            for (int j = i + 1; j < all.size(); j++) {
                String m1 = all.get(i), m2 = all.get(j);
                if (!containsIgnoreCase(meds, m1) && !containsIgnoreCase(meds, m2)) continue; // 2 thuốc cũ: bỏ qua
                for (InteractionRule r : INTERACTIONS) {
                    Set<String> c1 = allClasses.get(m1), c2 = allClasses.get(m2);
                    if ((c1.contains(r.a()) && c2.contains(r.b())) || (c1.contains(r.b()) && c2.contains(r.a()))) {
                        boolean withActive = !containsIgnoreCase(meds, m1) || !containsIgnoreCase(meds, m2);
                        out.add(new Warning("INTERACTION", r.severity(), List.of(m1, m2),
                                r.message() + (withActive ? " (tương tác với thuốc bệnh nhân đang dùng)" : ""), "RULE"));
                        break;
                    }
                }
            }
        }

        // 3. Trùng nhóm hoạt chất trong cùng đơn
        Set<String> ignoreDup = Set.of("ASPIRIN", "ANTIPLATELET");
        Map<String, List<String>> byClass = new LinkedHashMap<>();
        classesByMed.forEach((m, cs) -> cs.stream().filter(c -> !ignoreDup.contains(c))
                .forEach(c -> byClass.computeIfAbsent(c, k -> new ArrayList<>()).add(m)));
        byClass.forEach((c, ms) -> {
            if (ms.size() > 1) {
                out.add(new Warning("DUPLICATE", "MEDIUM", ms,
                        "Đơn có " + ms.size() + " thuốc cùng nhóm " + CLASS_LABELS.get(c) + " — nguy cơ quá liều/tăng tác dụng phụ.",
                        "RULE"));
            }
        });

        // 4. Một thuốc bị kê 2 lần
        Map<String, Long> counts = meds.stream().collect(Collectors.groupingBy(this::normalize, Collectors.counting()));
        counts.forEach((k, v) -> {
            if (v > 1) out.add(new Warning("DUPLICATE", "LOW", List.of(k), "Thuốc bị kê lặp lại trong cùng đơn.", "RULE"));
        });
        return out;
    }

    Set<String> classify(String medicineName) {
        String n = normalize(medicineName);
        Set<String> result = new LinkedHashSet<>();
        DRUG_CLASSES.forEach((code, keys) -> {
            for (String k : keys) {
                boolean hit = k.equals("cef") ? n.matches(".*\\bcef[a-z]+.*") : n.contains(k);
                if (hit) { result.add(code); break; }
            }
        });
        return result;
    }

    // ------------------------------ LLM ------------------------------

    private List<Warning> llmCheck(Patient patient, List<String> meds, List<String> activeMeds, List<String> allergies) throws Exception {
        String context = "Dị ứng: " + (allergies.isEmpty() ? "không ghi nhận" : String.join(", ", allergies)) + "\n"
                + "Bệnh nền: " + Optional.ofNullable(patient.getMedicalHistory()).orElse("không ghi nhận") + "\n"
                + "Thuốc đang dùng: " + (activeMeds.isEmpty() ? "không" : String.join(", ", activeMeds)) + "\n"
                + "Đơn mới: " + String.join(", ", meds);
        String masked = piiMaskingService.mask(context, patient.getUser().getFullName());
        String systemPrompt = """
                Bạn là dược sĩ lâm sàng hỗ trợ bác sĩ kiểm tra đơn thuốc. Chỉ trả về JSON dạng:
                {"warnings":[{"type":"ALLERGY|INTERACTION|DUPLICATE|CONTRAINDICATION|DOSAGE","severity":"HIGH|MEDIUM|LOW",
                "medicines":["tên thuốc"],"message":"giải thích ngắn gọn tiếng Việt"}]}
                Chỉ nêu cảnh báo có ý nghĩa lâm sàng, dựa trên dị ứng, bệnh nền và thuốc đang dùng. Không có thì trả {"warnings":[]}.
                """;
        String raw = llmClient.chatJson(systemPrompt, masked, timeoutMs);
        LlmPayload payload = objectMapper.readValue(raw, LlmPayload.class);
        Set<ConstraintViolation<LlmPayload>> violations = validator.validate(payload);
        if (!violations.isEmpty()) {
            throw new IllegalStateException("LLM JSON sai schema: " + violations.size() + " lỗi");
        }
        List<Warning> out = new ArrayList<>();
        for (LlmWarning w : payload.warnings()) {
            Set<ConstraintViolation<LlmWarning>> v = validator.validate(w);
            if (v.isEmpty()) out.add(new Warning(w.type(), w.severity(), w.medicines(), w.message(), "AI"));
        }
        return out;
    }

    // ------------------------------ Helpers ------------------------------

    private List<String> findActiveMedications(Long patientId) {
        LocalDate today = LocalDate.now(ZoneId.of(defaultTimezone));
        ZoneId zone = ZoneId.of(defaultTimezone);
        List<String> out = new ArrayList<>();
        for (MedicalRecord r : medicalRecordRepository.findActiveByPatientIdWithDetails(patientId)) {
            LocalDate prescribed = r.getCreatedAt().atZone(zone).toLocalDate();
            r.getPrescriptionItems().forEach(i -> {
                if (!prescribed.plusDays(i.getDurationDays()).isBefore(today) && !containsIgnoreCase(out, i.getMedicineName())) {
                    out.add(i.getMedicineName());
                }
            });
        }
        return out;
    }

    static List<String> splitList(String raw) {
        if (raw == null || raw.isBlank()) return List.of();
        String n = normalizeStatic(raw);
        if (n.matches("^(khong|khong co|chua ghi nhan|none|no|-)\\.?$")) return List.of();
        return Arrays.stream(raw.split("[,;\\n]|\\s+và\\s+"))
                .map(String::trim).filter(s -> !s.isEmpty()).toList();
    }

    String normalize(String s) {
        return normalizeStatic(s);
    }

    static String normalizeStatic(String s) {
        if (s == null) return "";
        String n = Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return n.replace('đ', 'd').replace('Đ', 'D').toLowerCase(Locale.ROOT).trim();
    }

    private static boolean containsIgnoreCase(List<String> list, String v) {
        return list.stream().anyMatch(x -> x.equalsIgnoreCase(v));
    }

    private static List<String> lower(List<String> l) {
        return l.stream().map(x -> x.toLowerCase(Locale.ROOT)).toList();
    }

    private static int severityRank(String s) {
        return switch (s) {
            case "HIGH" -> 0;
            case "MEDIUM" -> 1;
            default -> 2;
        };
    }
}
