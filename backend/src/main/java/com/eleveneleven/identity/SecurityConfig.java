package com.eleveneleven.identity;

import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.core.*;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
public class SecurityConfig {
    @Bean
    SecurityFilterChain security(HttpSecurity http, ObjectProvider<JwtDecoder> injected,
            AdminKeyFilter adminKeyFilter,
            @Value("${app.auth.issuer:}") String issuer,
            @Value("${app.auth.audience:}") String audience,
            @Value("${app.admin.cors-origins:}") String corsOrigins) throws Exception {
        JwtDecoder decoder = injected.getIfAvailable();
        if (decoder == null && !issuer.isBlank()) {
            if (!issuer.startsWith("https://"))
                throw new IllegalStateException("A trusted HTTPS issuer is required");
            Set<String> allowedAudiences = allowedAudiences(issuer, audience);
            if (allowedAudiences.isEmpty())
                throw new IllegalStateException("A trusted audience is required (set AUTH_AUDIENCE or use a Firebase AUTH_ISSUER)");
            NimbusJwtDecoder configured = JwtDecoders.fromIssuerLocation(issuer);
            configured.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                    JwtValidators.createDefaultWithIssuer(issuer), token -> {
                        boolean audienceOk = token.getAudience() != null
                                && token.getAudience().stream().anyMatch(allowedAudiences::contains);
                        boolean subjectOk = token.getSubject() != null && !token.getSubject().isBlank();
                        return audienceOk && subjectOk
                                ? OAuth2TokenValidatorResult.success()
                                : OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token"));
                    }));
            decoder = configured;
        }
        http.headers(h -> h.addHeaderWriter((request, response) -> {
            if (request.getRequestURI().startsWith(request.getContextPath() + "/api/v1/me/")
                    || request.getRequestURI().startsWith(request.getContextPath() + "/api/v1/admin/"))
                response.setHeader("Cache-Control", "no-store");
        }));
        http.addFilterAfter(new JsonBodyLimitFilter(), org.springframework.security.web.access.intercept.AuthorizationFilter.class);
        http.addFilterBefore(adminKeyFilter, UsernamePasswordAuthenticationFilter.class);
        if (!corsOrigins.isBlank()) {
            http.cors(c -> c.configurationSource(cors(corsOrigins)));
        }
        http.csrf(c -> c.disable()).sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(a -> {
                a.requestMatchers(org.springframework.http.HttpMethod.GET, "/api/v1/questionnaire", "/api/v1/events", "/health").permitAll();
                a.requestMatchers(org.springframework.http.HttpMethod.POST, "/api/v1/local-dev/session", "/api/v1/local-dev/run-matcher").permitAll();
                a.requestMatchers("/api/v1/admin/**").permitAll(); // gated by AdminKeyFilter
                a.requestMatchers(org.springframework.http.HttpMethod.OPTIONS, "/**").permitAll();
                if (injected.getIfAvailable() != null || !issuer.isBlank()) a.anyRequest().authenticated();
                else a.anyRequest().denyAll();
            });
        if (decoder != null) { JwtDecoder finalDecoder = decoder; http.oauth2ResourceServer(o -> o.jwt(j -> j.decoder(finalDecoder))); }
        http.exceptionHandling(e -> e.authenticationEntryPoint((req, res, ex) -> res.sendError(401)));
        return http.build();
    }

    /** Firebase ID tokens use the project id as `aud`; also accept an explicit AUTH_AUDIENCE. */
    static Set<String> allowedAudiences(String issuer, String audience) {
        Set<String> allowed = new HashSet<>();
        if (audience != null && !audience.isBlank()) {
            Arrays.stream(audience.split(",")).map(String::trim).filter(s -> !s.isEmpty()).forEach(allowed::add);
        }
        if (issuer.startsWith("https://securetoken.google.com/")) {
            String projectId = issuer.substring("https://securetoken.google.com/".length()).replaceAll("/+$", "");
            if (!projectId.isBlank()) allowed.add(projectId);
        }
        return allowed;
    }

    private static CorsConfigurationSource cors(String originsCsv) {
        CorsConfiguration config = new CorsConfiguration();
        List<String> origins = Arrays.stream(originsCsv.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
        config.setAllowedOrigins(origins);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("Content-Type", "X-Admin-Key", "Authorization"));
        config.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/v1/admin/**", config);
        return source;
    }
}
