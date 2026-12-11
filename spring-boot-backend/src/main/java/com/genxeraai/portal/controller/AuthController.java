package com.genxeraai.portal.controller;

import com.genxeraai.portal.entity.Role;
import com.genxeraai.portal.entity.User;
import com.genxeraai.portal.repository.UserRepository;
import com.genxeraai.portal.security.JwtAuthenticationFilter;
import com.genxeraai.portal.security.JwtService;
import com.genxeraai.portal.security.LoginRateLimiter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final Logger log = LoggerFactory.getLogger(AuthController.class);
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final LoginRateLimiter rateLimiter;
    private final boolean cookieSecure;

    public AuthController(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            LoginRateLimiter rateLimiter,
            @Value("${app.security.cookie-secure:true}") boolean cookieSecure) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.rateLimiter = rateLimiter;
        this.cookieSecure = cookieSecure;
    }

    public record LoginRequest(@NotBlank @Email String email, @NotBlank String password) {}
    public record UserDto(Long id, String email, Role role, String fullName, boolean active) {}

    @PostMapping("/admin/login")
    public ResponseEntity<?> adminLogin(
            @Valid @RequestBody LoginRequest body,
            HttpServletRequest req,
            HttpServletResponse res) {
        String ip = clientIp(req);
        String email = body.email().trim().toLowerCase();
        if (rateLimiter.isBlocked(ip, email)) {
            log.warn("Admin login rate-limited for {} from {}", email, ip);
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("error", "Too many administrator login attempts. Please try again later."));
        }

        User user = userRepository.findByEmailIgnoreCase(email).orElse(null);
        if (user == null) {
            rateLimiter.recordFailure(ip, email);
            log.warn("Admin login failed: account not found for {}", email);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Invalid administrator credentials."));
        }
        if (!passwordEncoder.matches(body.password(), user.getPasswordHash())) {
            rateLimiter.recordFailure(ip, email);
            log.warn("Admin login failed: password mismatch for {}", email);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Invalid administrator credentials."));
        }
        if (!user.isActive()) {
            log.warn("Admin login blocked: inactive account {}", email);
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "Administrator account is inactive."));
        }
        if (user.getRole() != Role.ROLE_ADMIN) {
            rateLimiter.recordFailure(ip, email);
            log.warn("Admin login denied: non-admin role for {}", email);
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "Access denied. Administrator role required."));
        }

        rateLimiter.clear(ip, email);
        String token = jwtService.generateToken(user);
        setAuthCookie(res, token, 3600);
        return ResponseEntity.ok(Map.of("token", token, "user", toDto(user)));
    }

    @PostMapping("/login")
    public ResponseEntity<?> studentLogin(
            @Valid @RequestBody LoginRequest body,
            HttpServletRequest req,
            HttpServletResponse res) {
        String ip = clientIp(req);
        String email = body.email().trim().toLowerCase();
        if (rateLimiter.isBlocked(ip, email)) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("error", "Too many login attempts. Please try again later."));
        }

        User user = userRepository.findByEmailIgnoreCase(email).orElse(null);
        if (user == null || !passwordEncoder.matches(body.password(), user.getPasswordHash())) {
            rateLimiter.recordFailure(ip, email);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Invalid email address or password."));
        }
        if (!user.isActive()) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "This account has been deactivated."));
        }
        if (user.getRole() == Role.ROLE_ADMIN) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "Administrators must sign in through the dedicated Admin Login page."));
        }

        rateLimiter.clear(ip, email);
        String token = jwtService.generateToken(user);
        setAuthCookie(res, token, 86400);
        return ResponseEntity.ok(Map.of("token", token, "user", toDto(user)));
    }

    @PostMapping("/logout")
    public ResponseEntity<?> logout(HttpServletResponse res) {
        setAuthCookie(res, "", 0);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @GetMapping("/me")
    public ResponseEntity<?> me(@AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required."));
        }
        return ResponseEntity.ok(Map.of("user", toDto(user)));
    }

    private void setAuthCookie(HttpServletResponse res, String token, long maxAgeSec) {
        ResponseCookie cookie = ResponseCookie.from(JwtAuthenticationFilter.AUTH_COOKIE, token)
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite("Strict")
                .path("/")
                .maxAge(maxAgeSec)
                .build();
        res.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    private String clientIp(HttpServletRequest req) {
        String xff = req.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) return xff.split(",")[0].trim();
        return req.getRemoteAddr();
    }

    private UserDto toDto(User u) {
        return new UserDto(u.getId(), u.getEmail(), u.getRole(), u.getFullName(), u.isActive());
    }
}

