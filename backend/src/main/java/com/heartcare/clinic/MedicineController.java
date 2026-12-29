package com.heartcare.clinic;

import com.heartcare.common.ApiResponse;
import com.heartcare.common.AuditService;
import com.heartcare.common.BusinessException;
import com.heartcare.domain.entity.Medicine;
import com.heartcare.domain.repository.MedicineRepository;
import com.heartcare.security.Role;
import com.heartcare.security.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/medicines")
@RequiredArgsConstructor
public class MedicineController {

    private final MedicineRepository medicineRepository;
    private final AuditService auditService;

    public record MedicineDto(Long id, String code, String name, String unit, String defaultDosage, boolean active) {
        static MedicineDto from(Medicine m) {
            return new MedicineDto(m.getId(), m.getCode(), m.getName(), m.getUnit(), m.getDefaultDosage(), m.isActive());
        }
    }

    public record MedicineRequest(
            @NotBlank @Size(max = 30) String code,
            @NotBlank @Size(max = 150) String name,
            @NotBlank @Size(max = 30) String unit,
            @Size(max = 100) String defaultDosage
    ) {}

    @GetMapping
    @PreAuthorize("hasAnyRole('DOCTOR', 'RECEPTIONIST', 'ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<List<MedicineDto>> search(
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "false") boolean includeInactive,
            @AuthenticationPrincipal UserPrincipal principal) {
        if (includeInactive && principal != null && principal.getRole() == Role.ADMIN) {
            String k = keyword == null ? "" : keyword.trim().toLowerCase();
            return ApiResponse.ok(medicineRepository.findAllByOrderByActiveDescNameAsc().stream()
                    .filter(m -> k.isEmpty() || m.getName().toLowerCase().contains(k) || m.getCode().toLowerCase().contains(k))
                    .map(MedicineDto::from).toList());
        }
        return ApiResponse.ok(medicineRepository.searchActive(keyword).stream().map(MedicineDto::from).toList());
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('DOCTOR', 'RECEPTIONIST', 'ADMIN')")
    public ApiResponse<MedicineDto> getById(@PathVariable Long id) {
        return ApiResponse.ok(MedicineDto.from(find(id)));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ResponseEntity<ApiResponse<MedicineDto>> create(@Valid @RequestBody MedicineRequest req) {
        if (medicineRepository.existsByCodeIgnoreCase(req.code().trim())) {
            throw BusinessException.conflict("CODE_EXISTS", "Mã thuốc đã tồn tại.");
        }
        Medicine saved = medicineRepository.save(Medicine.builder()
                .code(req.code().trim().toUpperCase())
                .name(req.name().trim())
                .unit(req.unit().trim())
                .defaultDosage(req.defaultDosage())
                .active(true)
                .build());
        auditService.record("MEDICINE_CREATE", "MEDICINE", saved.getId(), saved.getCode() + " - " + saved.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(MedicineDto.from(saved)));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ApiResponse<MedicineDto> update(@PathVariable Long id, @Valid @RequestBody MedicineRequest req) {
        Medicine m = find(id);
        String newCode = req.code().trim().toUpperCase();
        if (!newCode.equalsIgnoreCase(m.getCode()) && medicineRepository.existsByCodeIgnoreCase(newCode)) {
            throw BusinessException.conflict("CODE_EXISTS", "Mã thuốc đã tồn tại.");
        }
        m.setCode(newCode);
        m.setName(req.name().trim());
        m.setUnit(req.unit().trim());
        m.setDefaultDosage(req.defaultDosage());
        Medicine saved = medicineRepository.save(m);
        // Đơn thuốc cũ không bị ảnh hưởng nhờ snapshot medicine_name trong prescription_items
        auditService.record("MEDICINE_UPDATE", "MEDICINE", id, saved.getCode() + " - " + saved.getName());
        return ApiResponse.ok(MedicineDto.from(saved));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ApiResponse<Void> softDelete(@PathVariable Long id) {
        Medicine m = find(id);
        m.setActive(false);
        medicineRepository.save(m);
        auditService.record("MEDICINE_DEACTIVATE", "MEDICINE", id, m.getCode() + " - " + m.getName());
        return ApiResponse.ok(null, "Đã vô hiệu hóa thuốc khỏi danh mục.");
    }

    @PatchMapping("/{id}/restore")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ApiResponse<MedicineDto> restore(@PathVariable Long id) {
        Medicine m = find(id);
        m.setActive(true);
        Medicine saved = medicineRepository.save(m);
        auditService.record("MEDICINE_RESTORE", "MEDICINE", id, m.getCode() + " - " + m.getName());
        return ApiResponse.ok(MedicineDto.from(saved));
    }

    private Medicine find(Long id) {
        return medicineRepository.findById(id)
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy thuốc."));
    }
}
