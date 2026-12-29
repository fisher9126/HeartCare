package com.heartcare.auth;

import com.heartcare.common.ApiResponse;
import com.heartcare.common.AuditService;
import com.heartcare.common.BusinessException;
import com.heartcare.domain.entity.Patient;
import com.heartcare.domain.entity.User;
import com.heartcare.domain.repository.PatientRepository;
import com.heartcare.domain.repository.UserRepository;
import com.heartcare.security.JwtService;
import com.heartcare.security.Role;
import com.heartcare.security.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final UserRepository userRepository;
    private final PatientRepository patientRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final AuditService auditService;

    public record RegisterRequest(
            @NotBlank @Email String email,
            @Pattern(regexp = "^0[0-9]{9}$", message = "Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0") String phone,
            @NotBlank @Size(min = 2, max = 120) String fullName,
            @NotBlank @Size(min = 8, max = 100) String password
    ) {}

    public record LoginRequest(
            @NotBlank @Email String email,
            @NotBlank String password
    ) {}

    public record AuthResponse(
            String accessToken,
            Long userId,
            String email,
            String fullName,
            Role role
    ) {}

    @PostMapping("/register")
    @Transactional
    public ResponseEntity<ApiResponse<AuthResponse>> register(@Valid @RequestBody RegisterRequest req) {
        if (userRepository.existsByEmail(req.email())) {
            throw BusinessException.conflict("EMAIL_EXISTS", "Email đã được sử dụng.");
        }
        if (req.phone() != null && userRepository.existsByPhone(req.phone())) {
            throw BusinessException.conflict("PHONE_EXISTS", "Số điện thoại đã được sử dụng.");
        }

        User user = userRepository.save(User.builder()
                .email(req.email().trim().toLowerCase())
                .phone(req.phone())
                .fullName(req.fullName().trim())
                .passwordHash(passwordEncoder.encode(req.password()))
                .role(Role.PATIENT)
                .active(true)
                .build());

        patientRepository.save(Patient.builder().user(user).active(true).build());

        auditService.recordAs(user.getId(), user.getEmail(), "PATIENT", "AUTH_REGISTER", "USER", user.getId(),
                "Bệnh nhân tự đăng ký tài khoản");
        var principal = new UserPrincipal(user.getId(), user.getEmail(), user.getPasswordHash(), user.getRole(), true);
        String token = jwtService.generateToken(principal);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(new AuthResponse(token, user.getId(), user.getEmail(), user.getFullName(), user.getRole())));
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthResponse>> login(@Valid @RequestBody LoginRequest req) {
        String email = req.email().trim().toLowerCase();
        org.springframework.security.core.Authentication auth;
        try {
            auth = authenticationManager.authenticate(new UsernamePasswordAuthenticationToken(email, req.password()));
        } catch (org.springframework.security.core.AuthenticationException ex) {
            auditService.recordAs(null, email, null, "AUTH_LOGIN_FAILED", "USER", null,
                    ex instanceof org.springframework.security.authentication.DisabledException
                            ? "Đăng nhập vào tài khoản đã bị khóa" : "Sai email hoặc mật khẩu");
            throw ex;
        }
        UserPrincipal principal = (UserPrincipal) auth.getPrincipal();
        User user = userRepository.findById(principal.getId())
                .orElseThrow(() -> BusinessException.notFound("Không tìm thấy tài khoản."));
        String token = jwtService.generateToken(principal);
        auditService.recordAs(user.getId(), user.getEmail(), user.getRole().name(), "AUTH_LOGIN", "USER", user.getId(),
                "Đăng nhập thành công");
        return ResponseEntity.ok(ApiResponse.ok(
                new AuthResponse(token, user.getId(), user.getEmail(), user.getFullName(), user.getRole())));
    }
}
