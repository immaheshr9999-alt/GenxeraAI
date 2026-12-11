package com.genxeraai.portal.config;

import com.genxeraai.portal.entity.Role;
import com.genxeraai.portal.entity.User;
import com.genxeraai.portal.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class AdminInitializer implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminInitializer.class);

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final String adminEmail;
    private final String adminPassword;

    public AdminInitializer(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            @Value("${app.admin.email}") String adminEmail,
            @Value("${app.admin.password}") String adminPassword) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.adminEmail = adminEmail;
        this.adminPassword = adminPassword;
    }

    @Override
    public void run(String... args) {
        String normalizedEmail = adminEmail == null ? "" : adminEmail.trim().toLowerCase();
        if (userRepository.existsByRole(Role.ROLE_ADMIN)
                || (!normalizedEmail.isEmpty() && userRepository.findByEmailIgnoreCase(normalizedEmail).isPresent())) {
            // Never overwrite an existing administrator password on restart.
            return;
        }
        if (normalizedEmail.isEmpty() || adminPassword == null || adminPassword.isBlank()) {
            log.warn("Initial administrator not created because ADMIN_EMAIL or ADMIN_PASSWORD environment variable is unset.");
            return;
        }
        User admin = new User();
        admin.setEmail(normalizedEmail);
        admin.setPasswordHash(passwordEncoder.encode(adminPassword));
        admin.setRole(Role.ROLE_ADMIN);
        admin.setFullName("S.N.R.S. GENXERAAI Administrator");
        admin.setActive(true);
        userRepository.save(admin);
        log.info("Initial administrator account initialized for {}", admin.getEmail());
    }
}

