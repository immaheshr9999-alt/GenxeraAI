package com.genxeraai.portal.repository;

import com.genxeraai.portal.entity.Role;
import com.genxeraai.portal.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmailIgnoreCase(String email);
    boolean existsByRole(Role role);
}

