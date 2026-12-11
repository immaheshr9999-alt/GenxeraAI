package com.genxeraai.portal.security;

import org.springframework.stereotype.Component;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class LoginRateLimiter {

    private static final int MAX_ATTEMPTS = 5;
    private static final long WINDOW_MS = 15 * 60 * 1000L;
    private final Map<String, Deque<Long>> attempts = new ConcurrentHashMap<>();

    public boolean isBlocked(String ip, String email) {
        String key = key(ip, email);
        long now = System.currentTimeMillis();
        Deque<Long> q = attempts.get(key);
        if (q == null) return false;
        synchronized (q) {
            prune(q, now);
            return q.size() >= MAX_ATTEMPTS;
        }
    }

    public void recordFailure(String ip, String email) {
        String key = key(ip, email);
        long now = System.currentTimeMillis();
        Deque<Long> q = attempts.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (q) {
            prune(q, now);
            q.addLast(now);
        }
    }

    public void clear(String ip, String email) {
        attempts.remove(key(ip, email));
    }

    private void prune(Deque<Long> q, long now) {
        while (!q.isEmpty() && now - q.peekFirst() >= WINDOW_MS) {
            q.pollFirst();
        }
    }

    private String key(String ip, String email) {
        return (ip == null ? "unknown" : ip) + ":" + (email == null ? "" : email.trim().toLowerCase());
    }
}

