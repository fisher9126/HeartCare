package com.heartcare.patient;

import com.heartcare.common.ApiResponse;
import com.heartcare.common.AuditService;
import com.heartcare.common.BusinessException;
import com.heartcare.domain.entity.Patient;
import com.heartcare.domain.entity.User;
import com.heartcare.domain.repository.PatientRepository;
import com.heartcare.domain.repository.UserRepository;
import com.heartcare.security.Role;
import com.heartcare.security.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/patients")
@RequiredArgsConstructor
public class PatientController {

    private final PatientRepository patientRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;

    public record PatientDto(
            Long id, Long userId, String fullName, String email, String phone,
            LocalDate dateOfBirth, String gender, String bloodType,
            String allergies, String medicalHistory, String emergencyContact, boolean active
    ) {
        static PatientDto from(Patient p) {
            User u = p.getUser();
            return new PatientDto(
                    p.getId(), u.getId(), u.getFullName(), u.getEmail(), u.getPhone(),
                    p.getDateOfBirth(), p.getGender(), p.getBloodType(),
                    p.getAllergies(), p.getMedicalHistory(), p.getEmergencyContact(), p.isActive());
        }
    }

    public record UpdateProfileRequest(
            @PastOrPresent LocalDate dateOfBirth,
            @Pattern(regexp = "^(MALE|FEMALE|OTHER)$", message = "Giới tính phải là MALE, FEMALE hoặc OTHER") String gender,
            String bloodType,
            String allergies,
            String medicalHistory,
            String emergencyContact
    ) {}

    public record StaffUpdatePatientRequest(
            @NotBlank @Size(min = 2, max = 120) String fullName,
            @Pattern(regexp = "^0[0-9]{9}$", message = "Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0") String phone,
            @PastOrPresent LocalDate dateOfBirth,
            @Pattern(regexp = "^(MALE|FEMALE|OTHER)$", message = "Giới tính phải là MALE, FEMALE hoặc OTHER") String gender,
            String bloodType,
            String allergies,
            String medicalHistory,
            String emergencyContact
    ) {}

    public record CreatePatientRequest(
            @NotBlank @Email String email,
            @Pattern(regexp = "^0[0-9]{9}$", message = "Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0") String phone,
            @NotBlank @Size(min = 2, max = 120) String fullName,
            @PastOrPresent LocalDate dateOfBirth,
            @Pattern(regexp = "^(MALE|FEMALE|OTHER)$") String gender,
            String bloodType,
            String allergies,
            String medicalHistory,
            String emergencyContact
    ) {}

    @GetMapping("/me")
    @PreAuthorize("hasRole('PATIENT')")
    @Transactional(readOnly = true)
    public ApiResponse<PatientDto> getMyProfile(@AuthenticationPrincipal UserPrincipal principal) {
        Patient p = patientRepository.findByUserId(principal.getId())
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy hồ sơ bệnh nhân."));
        return ApiResponse.ok(PatientDto.from(p));
    }

    @PutMapping("/me")
    @PreAuthorize("hasRole('PATIENT')")
    @Transactional
    public ApiResponse<PatientDto> updateMyProfile(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody UpdateProfileRequest req) {
        Patient p = patientRepository.findByUserId(principal.getId())
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy hồ sơ bệnh nhân."));
        applyProfileUpdates(p, req);
        Patient saved = patientRepository.save(p);
        auditService.record("PATIENT_SELF_UPDATE", "PATIENT", p.getId(), "Bệnh nhân tự cập nhật hồ sơ sức khỏe");
        return ApiResponse.ok(PatientDto.from(saved));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('RECEPTIONIST', 'DOCTOR', 'ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<List<PatientDto>> search(@RequestParam(required = false) String keyword) {
        return ApiResponse.ok(patientRepository.searchActive(keyword).stream().map(PatientDto::from).toList());
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('RECEPTIONIST', 'DOCTOR', 'ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<PatientDto> getById(@PathVariable Long id) {
        Patient p = patientRepository.findById(id)
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy bệnh nhân."));
        return ApiResponse.ok(PatientDto.from(p));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('RECEPTIONIST', 'ADMIN')")
    @Transactional
    public ResponseEntity<ApiResponse<PatientDto>> create(@Valid @RequestBody CreatePatientRequest req) {
        if (userRepository.existsByEmail(req.email())) {
            throw BusinessException.conflict("EMAIL_EXISTS", "Email đã tồn tại.");
        }
        if (req.phone() != null && !req.phone().isBlank() && userRepository.existsByPhone(req.phone())) {
            throw BusinessException.conflict("PHONE_EXISTS", "Số điện thoại đã được sử dụng.");
        }
        User user = userRepository.save(User.builder()
                .email(req.email().trim().toLowerCase())
                .phone(req.phone())
                .fullName(req.fullName().trim())
                .passwordHash(passwordEncoder.encode(UUID.randomUUID().toString()))
                .role(Role.PATIENT)
                .active(true)
                .build());
        Patient patient = patientRepository.save(Patient.builder()
                .user(user)
                .dateOfBirth(req.dateOfBirth())
                .gender(req.gender())
                .bloodType(req.bloodType())
                .allergies(req.allergies())
                .medicalHistory(req.medicalHistory())
                .emergencyContact(req.emergencyContact())
                .active(true)
                .build());
        auditService.record("PATIENT_CREATE", "PATIENT", patient.getId(),
                "Tạo hồ sơ bệnh nhân tại quầy: " + user.getFullName() + " (" + user.getEmail() + ")");
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(PatientDto.from(patient)));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('RECEPTIONIST', 'ADMIN')")
    @Transactional
    public ApiResponse<PatientDto> updateById(@PathVariable Long id, @Valid @RequestBody StaffUpdatePatientRequest req) {
        Patient p = patientRepository.findById(id)
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy bệnh nhân."));
        User u = p.getUser();
        if (req.phone() != null && !req.phone().isBlank() && userRepository.existsByPhoneAndIdNot(req.phone(), u.getId())) {
            throw BusinessException.conflict("PHONE_EXISTS", "Số điện thoại đã được sử dụng.");
        }
        u.setFullName(req.fullName().trim());
        u.setPhone(req.phone() == null || req.phone().isBlank() ? null : req.phone());
        applyProfileUpdates(p, new UpdateProfileRequest(req.dateOfBirth(), req.gender(), req.bloodType(),
                req.allergies(), req.medicalHistory(), req.emergencyContact()));
        Patient saved = patientRepository.save(p);
        auditService.record("PATIENT_UPDATE", "PATIENT", id, "Cập nhật hồ sơ bệnh nhân " + u.getFullName());
        return ApiResponse.ok(PatientDto.from(saved));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ApiResponse<Void> softDelete(@PathVariable Long id) {
        Patient p = patientRepository.findById(id)
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy bệnh nhân."));
        p.setActive(false);
        p.getUser().setActive(false);
        patientRepository.save(p);
        auditService.record("PATIENT_DEACTIVATE", "PATIENT", id, "Khóa hồ sơ bệnh nhân " + p.getUser().getFullName());
        return ApiResponse.ok(null, "Đã khóa hồ sơ bệnh nhân.");
    }

    private void applyProfileUpdates(Patient p, UpdateProfileRequest req) {
        p.setDateOfBirth(req.dateOfBirth());
        p.setGender(req.gender());
        p.setBloodType(req.bloodType());
        p.setAllergies(req.allergies());
        p.setMedicalHistory(req.medicalHistory());
        p.setEmergencyContact(req.emergencyContact());
    }
}
