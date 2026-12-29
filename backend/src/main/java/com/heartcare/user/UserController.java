package com.heartcare.user;

import com.heartcare.common.ApiResponse;
import com.heartcare.common.AuditService;
import com.heartcare.common.BusinessException;
import com.heartcare.domain.entity.Patient;
import com.heartcare.domain.entity.User;
import com.heartcare.domain.repository.DoctorRepository;
import com.heartcare.domain.repository.PatientRepository;
import com.heartcare.domain.repository.UserRepository;
import com.heartcare.security.Role;
import com.heartcare.security.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Set;

@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
public class UserController {

    /** Vai trò được tạo trực tiếp ở màn SCR-10. Bác sĩ tạo ở SCR-11 (cần chuyên khoa), bệnh nhân tự đăng ký hoặc do lễ tân tạo. */
    private static final Set<Role> STAFF_ROLES = Set.of(Role.RECEPTIONIST, Role.ADMIN);
    private static final String PASSWORD_REGEX = "^(?=.*[A-Za-z])(?=.*\\d).{8,100}$";
    private static final String PASSWORD_MSG = "Mật khẩu tối thiểu 8 ký tự, gồm cả chữ và số";

    private final UserRepository userRepository;
    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;

    public record UserDto(Long id, String email, String phone, String fullName, Role role, boolean active,
                          Instant createdAt, Instant updatedAt) {
        static UserDto from(User u) {
            return new UserDto(u.getId(), u.getEmail(), u.getPhone(), u.getFullName(), u.getRole(), u.isActive(),
                    u.getCreatedAt(), u.getUpdatedAt());
        }
    }

    public record CreateUserRequest(
            @NotBlank @Email String email,
            @Pattern(regexp = "^0[0-9]{9}$", message = "Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0") String phone,
            @NotBlank @Size(min = 2, max = 120) String fullName,
            @NotBlank @Pattern(regexp = PASSWORD_REGEX, message = PASSWORD_MSG) String password,
            @NotNull Role role
    ) {}

    public record UpdateUserRequest(
            @Pattern(regexp = "^0[0-9]{9}$", message = "Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0") String phone,
            @NotBlank @Size(min = 2, max = 120) String fullName,
            @NotNull Role role
    ) {}

    public record ChangePasswordRequest(
            @NotBlank String currentPassword,
            @NotBlank @Pattern(regexp = PASSWORD_REGEX, message = PASSWORD_MSG) String newPassword
    ) {}

    public record ResetPasswordRequest(
            @NotBlank @Pattern(regexp = PASSWORD_REGEX, message = PASSWORD_MSG) String newPassword
    ) {}

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<List<UserDto>> listAll(
            @RequestParam(required = false) Role role,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Boolean active) {
        String k = keyword == null ? "" : keyword.trim().toLowerCase();
        return ApiResponse.ok(userRepository.findAll().stream()
                .filter(u -> role == null || u.getRole() == role)
                .filter(u -> active == null || u.isActive() == active)
                .filter(u -> k.isEmpty()
                        || u.getFullName().toLowerCase().contains(k)
                        || u.getEmail().toLowerCase().contains(k)
                        || (u.getPhone() != null && u.getPhone().contains(k)))
                .sorted(Comparator.comparing(User::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(UserDto::from).toList());
    }

    @GetMapping("/me")
    @Transactional(readOnly = true)
    public ApiResponse<UserDto> me(@AuthenticationPrincipal UserPrincipal principal) {
        return ApiResponse.ok(UserDto.from(find(principal.getId())));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ResponseEntity<ApiResponse<UserDto>> create(@Valid @RequestBody CreateUserRequest req) {
        if (req.role() == Role.DOCTOR) {
            throw BusinessException.badRequest("USE_DOCTOR_ENDPOINT",
                    "Tài khoản bác sĩ cần gắn chuyên khoa. Vui lòng tạo tại Danh mục Phòng khám › Bác sĩ.");
        }
        String email = req.email().trim().toLowerCase();
        if (userRepository.existsByEmail(email)) {
            throw BusinessException.conflict("EMAIL_EXISTS", "Email đã được sử dụng.");
        }
        if (req.phone() != null && !req.phone().isBlank() && userRepository.existsByPhone(req.phone())) {
            throw BusinessException.conflict("PHONE_EXISTS", "Số điện thoại đã được sử dụng.");
        }
        User user = userRepository.save(User.builder()
                .email(email)
                .phone(req.phone() == null || req.phone().isBlank() ? null : req.phone())
                .fullName(req.fullName().trim())
                .passwordHash(passwordEncoder.encode(req.password()))
                .role(req.role())
                .active(true)
                .build());
        if (req.role() == Role.PATIENT) {
            patientRepository.save(Patient.builder().user(user).active(true).build());
        }
        auditService.record("USER_CREATE", "USER", user.getId(), "Tạo tài khoản " + email + " (" + req.role() + ")");
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(UserDto.from(user)));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ApiResponse<UserDto> update(
            @PathVariable Long id,
            @Valid @RequestBody UpdateUserRequest req,
            @AuthenticationPrincipal UserPrincipal principal) {
        User user = find(id);
        if (req.role() != user.getRole()) {
            // Bác sĩ/bệnh nhân có hồ sơ nghiệp vụ riêng nên không cho đổi vai trò qua lại
            if (!STAFF_ROLES.contains(user.getRole()) || !STAFF_ROLES.contains(req.role())) {
                throw BusinessException.badRequest("ROLE_CHANGE_NOT_ALLOWED",
                        "Chỉ được đổi vai trò giữa Lễ tân và Quản trị viên.");
            }
            if (user.getId().equals(principal.getId())) {
                throw BusinessException.badRequest("ROLE_CHANGE_NOT_ALLOWED", "Bạn không thể tự đổi vai trò của chính mình.");
            }
        }
        if (req.phone() != null && !req.phone().isBlank() && userRepository.existsByPhoneAndIdNot(req.phone(), id)) {
            throw BusinessException.conflict("PHONE_EXISTS", "Số điện thoại đã được sử dụng.");
        }
        String oldRole = user.getRole().name();
        user.setFullName(req.fullName().trim());
        user.setPhone(req.phone() == null || req.phone().isBlank() ? null : req.phone());
        user.setRole(req.role());
        User saved = userRepository.save(user);
        auditService.record("USER_UPDATE", "USER", id, "Cập nhật " + user.getEmail()
                + (oldRole.equals(req.role().name()) ? "" : " (vai trò " + oldRole + " → " + req.role() + ")"));
        return ApiResponse.ok(UserDto.from(saved));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ApiResponse<UserDto> toggleStatus(
            @PathVariable Long id,
            @RequestParam boolean active,
            @AuthenticationPrincipal UserPrincipal principal) {
        User user = find(id);
        if (!active && user.getId().equals(principal.getId())) {
            throw BusinessException.badRequest("CANNOT_LOCK_SELF", "Bạn không thể tự khóa tài khoản của chính mình.");
        }
        user.setActive(active);
        // Đồng bộ trạng thái với hồ sơ bác sĩ / bệnh nhân
        doctorRepository.findByUserId(id).ifPresent(d -> d.setActive(active));
        patientRepository.findByUserId(id).ifPresent(p -> p.setActive(active));
        User saved = userRepository.save(user);
        auditService.record(active ? "USER_UNLOCK" : "USER_LOCK", "USER", id,
                (active ? "Mở khóa " : "Khóa ") + user.getEmail());
        return ApiResponse.ok(UserDto.from(saved));
    }

    @PutMapping("/{id}/reset-password")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ApiResponse<Void> resetPassword(@PathVariable Long id, @Valid @RequestBody ResetPasswordRequest req) {
        User user = find(id);
        user.setPasswordHash(passwordEncoder.encode(req.newPassword()));
        userRepository.save(user);
        auditService.record("USER_RESET_PASSWORD", "USER", id, "Đặt lại mật khẩu cho " + user.getEmail());
        return ApiResponse.ok(null, "Đã đặt lại mật khẩu. Hãy gửi mật khẩu mới cho người dùng qua kênh an toàn.");
    }

    @PutMapping("/me/password")
    @Transactional
    public ApiResponse<Void> changeMyPassword(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody ChangePasswordRequest req) {
        User user = find(principal.getId());
        if (!passwordEncoder.matches(req.currentPassword(), user.getPasswordHash())) {
            throw BusinessException.badRequest("INVALID_PASSWORD", "Mật khẩu hiện tại không chính xác.");
        }
        if (passwordEncoder.matches(req.newPassword(), user.getPasswordHash())) {
            throw BusinessException.badRequest("VALIDATION_ERROR", "Mật khẩu mới phải khác mật khẩu hiện tại.");
        }
        user.setPasswordHash(passwordEncoder.encode(req.newPassword()));
        userRepository.save(user);
        auditService.record("USER_CHANGE_PASSWORD", "USER", user.getId(), user.getEmail() + " tự đổi mật khẩu");
        return ApiResponse.ok(null, "Đổi mật khẩu thành công.");
    }

    private User find(Long id) {
        return userRepository.findById(id)
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy tài khoản."));
    }
}
