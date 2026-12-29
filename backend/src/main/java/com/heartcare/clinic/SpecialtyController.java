package com.heartcare.clinic;

import com.heartcare.common.ApiResponse;
import com.heartcare.common.AuditService;
import com.heartcare.common.BusinessException;
import com.heartcare.domain.entity.Specialty;
import com.heartcare.domain.repository.DoctorRepository;
import com.heartcare.domain.repository.SpecialtyRepository;
import com.heartcare.security.Role;
import com.heartcare.security.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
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
@RequestMapping("/api/v1/specialties")
@RequiredArgsConstructor
public class SpecialtyController {

    private final SpecialtyRepository specialtyRepository;
    private final DoctorRepository doctorRepository;
    private final AuditService auditService;

    public record SpecialtyDto(Long id, String code, String name, String description, boolean active, long doctorCount) {
        static SpecialtyDto from(Specialty s, long doctorCount) {
            return new SpecialtyDto(s.getId(), s.getCode(), s.getName(), s.getDescription(), s.isActive(), doctorCount);
        }
    }

    public record SpecialtyRequest(
            @NotBlank @Size(max = 30)
            @Pattern(regexp = "^[A-Za-z0-9_\\-]+$", message = "Mã chuyên khoa chỉ gồm chữ, số, '_' hoặc '-'") String code,
            @NotBlank @Size(max = 100) String name,
            String description
    ) {}

    @GetMapping
    @Transactional(readOnly = true)
    public ApiResponse<List<SpecialtyDto>> list(
            @RequestParam(defaultValue = "false") boolean includeInactive,
            @AuthenticationPrincipal UserPrincipal principal) {
        boolean all = includeInactive && principal != null && principal.getRole() == Role.ADMIN;
        List<Specialty> list = all
                ? specialtyRepository.findAllByOrderByActiveDescNameAsc()
                : specialtyRepository.findByActiveTrueOrderByNameAsc();
        return ApiResponse.ok(list.stream().map(this::toDto).toList());
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public ApiResponse<SpecialtyDto> getById(@PathVariable Long id) {
        return ApiResponse.ok(toDto(find(id)));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ResponseEntity<ApiResponse<SpecialtyDto>> create(@Valid @RequestBody SpecialtyRequest req) {
        if (specialtyRepository.existsByCodeIgnoreCase(req.code().trim())) {
            throw BusinessException.conflict("CODE_EXISTS", "Mã chuyên khoa đã tồn tại.");
        }
        Specialty saved = specialtyRepository.save(Specialty.builder()
                .code(req.code().trim().toUpperCase())
                .name(req.name().trim())
                .description(req.description())
                .active(true)
                .build());
        auditService.record("SPECIALTY_CREATE", "SPECIALTY", saved.getId(), saved.getCode() + " - " + saved.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(toDto(saved)));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ApiResponse<SpecialtyDto> update(@PathVariable Long id, @Valid @RequestBody SpecialtyRequest req) {
        Specialty s = find(id);
        String newCode = req.code().trim().toUpperCase();
        if (!newCode.equalsIgnoreCase(s.getCode()) && specialtyRepository.existsByCodeIgnoreCase(newCode)) {
            throw BusinessException.conflict("CODE_EXISTS", "Mã chuyên khoa đã tồn tại.");
        }
        s.setCode(newCode);
        s.setName(req.name().trim());
        s.setDescription(req.description());
        Specialty saved = specialtyRepository.save(s);
        auditService.record("SPECIALTY_UPDATE", "SPECIALTY", id, saved.getCode() + " - " + saved.getName());
        return ApiResponse.ok(toDto(saved));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ApiResponse<Void> softDelete(@PathVariable Long id) {
        Specialty s = find(id);
        long activeDoctors = doctorRepository.findActiveBySpecialty(id).size();
        if (activeDoctors > 0) {
            throw BusinessException.badRequest("SPECIALTY_IN_USE",
                    "Chuyên khoa đang có " + activeDoctors + " bác sĩ hoạt động. Hãy chuyển hoặc vô hiệu hóa các bác sĩ này trước.");
        }
        s.setActive(false);
        specialtyRepository.save(s);
        auditService.record("SPECIALTY_DEACTIVATE", "SPECIALTY", id, s.getCode() + " - " + s.getName());
        return ApiResponse.ok(null, "Đã vô hiệu hóa chuyên khoa.");
    }

    @PatchMapping("/{id}/restore")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ApiResponse<SpecialtyDto> restore(@PathVariable Long id) {
        Specialty s = find(id);
        s.setActive(true);
        Specialty saved = specialtyRepository.save(s);
        auditService.record("SPECIALTY_RESTORE", "SPECIALTY", id, s.getCode() + " - " + s.getName());
        return ApiResponse.ok(toDto(saved));
    }

    private Specialty find(Long id) {
        return specialtyRepository.findById(id)
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy chuyên khoa."));
    }

    private SpecialtyDto toDto(Specialty s) {
        return SpecialtyDto.from(s, doctorRepository.findActiveBySpecialty(s.getId()).size());
    }
}
