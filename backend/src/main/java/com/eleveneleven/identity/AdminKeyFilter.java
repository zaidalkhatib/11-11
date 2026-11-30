package com.eleveneleven.identity;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Shared-secret gate for /api/v1/admin/* when app.admin.api-key is set. */
@Component
public class AdminKeyFilter extends OncePerRequestFilter {
    private final String apiKey;

    public AdminKeyFilter(@Value("${app.admin.api-key:}") String apiKey) {
        this.apiKey = apiKey == null ? "" : apiKey.trim();
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        String context = request.getContextPath() == null ? "" : request.getContextPath();
        String relative = path.startsWith(context) ? path.substring(context.length()) : path;
        return !relative.startsWith("/api/v1/admin");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (apiKey.isBlank()) {
            response.sendError(HttpStatus.SERVICE_UNAVAILABLE.value(), "ADMIN_DISABLED");
            return;
        }
        String provided = request.getHeader("X-Admin-Key");
        if (provided == null || provided.isBlank() || !constantTimeEquals(apiKey, provided.trim())) {
            response.sendError(HttpStatus.UNAUTHORIZED.value(), "ADMIN_UNAUTHORIZED");
            return;
        }
        chain.doFilter(request, response);
    }

    private static boolean constantTimeEquals(String expected, String actual) {
        byte[] a = expected.getBytes(StandardCharsets.UTF_8);
        byte[] b = actual.getBytes(StandardCharsets.UTF_8);
        if (a.length != b.length) {
            MessageDigest.isEqual(a, a);
            return false;
        }
        return MessageDigest.isEqual(a, b);
    }
}
