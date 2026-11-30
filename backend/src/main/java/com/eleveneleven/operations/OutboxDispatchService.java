package com.eleveneleven.operations;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Delivers pending outbox rows. MATCH_CONFIRMED → Expo push using stored device tokens.
 * Other event types are acknowledged without side effects until a provider exists.
 */
@Service
public class OutboxDispatchService {
    private static final Logger log = LoggerFactory.getLogger(OutboxDispatchService.class);
    private static final String EXPO_PUSH = "https://exp.host/--/api/v2/push/send";
    private static final int BATCH = 25;
    private static final int MAX_ATTEMPTS = 8;

    private final JdbcTemplate db;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final JsonMapper json = JsonMapper.builder().build();

    public OutboxDispatchService(JdbcTemplate db) {
        this.db = db;
    }

    public record Summary(int claimed, int delivered, int deferred, int failed) {}

    @Transactional
    public Summary runOnce() {
        List<Map<String, Object>> rows = db.queryForList(
                """
                SELECT id, aggregate_id, event_type, attempts
                FROM outbox
                WHERE delivered_at IS NULL AND available_at <= CURRENT_TIMESTAMP
                ORDER BY created_at
                LIMIT ?
                FOR UPDATE
                """,
                BATCH);
        int delivered = 0, deferred = 0, failed = 0;
        for (Map<String, Object> row : rows) {
            UUID id = (UUID) row.get("id");
            String type = String.valueOf(row.get("event_type"));
            int attempts = ((Number) row.get("attempts")).intValue();
            try {
                boolean ok = switch (type) {
                    case "MATCH_CONFIRMED" -> deliverMatchConfirmed(id);
                    default -> true; // acknowledge until a provider exists
                };
                if (ok) {
                    db.update("UPDATE outbox SET delivered_at=CURRENT_TIMESTAMP, attempts=attempts+1 WHERE id=?", id);
                    delivered++;
                } else {
                    defer(id, attempts + 1);
                    deferred++;
                }
            } catch (Exception ex) {
                log.warn("outbox dispatch failed id={} type={}", id, type, ex);
                defer(id, attempts + 1);
                failed++;
            }
        }
        return new Summary(rows.size(), delivered, deferred, failed);
    }

    private void defer(UUID id, int nextAttempts) {
        if (nextAttempts >= MAX_ATTEMPTS) {
            // Exhausted — mark delivered to stop loops; leave audit in match_notification.
            db.update("UPDATE outbox SET delivered_at=CURRENT_TIMESTAMP, attempts=? WHERE id=?", nextAttempts, id);
            log.error("outbox exhausted attempts id={}", id);
            return;
        }
        long delaySeconds = Math.min(3600, (long) Math.pow(2, Math.min(10, nextAttempts)));
        OffsetDateTime available = OffsetDateTime.now(ZoneOffset.UTC).plusSeconds(delaySeconds);
        db.update(
                "UPDATE outbox SET attempts=?, available_at=? WHERE id=?",
                nextAttempts,
                available,
                id);
    }

    /** Outbox id == match_notification id (allocator writes them together). */
    private boolean deliverMatchConfirmed(UUID notificationId) throws Exception {
        List<Map<String, Object>> notes = db.queryForList(
                "SELECT owner_id, event_id, arrangement_id FROM match_notification WHERE id=?",
                notificationId);
        if (notes.isEmpty()) return true; // nothing to notify
        String owner = String.valueOf(notes.getFirst().get("owner_id"));
        Object eventId = notes.getFirst().get("event_id");
        Object arrangementId = notes.getFirst().get("arrangement_id");
        List<String> tokens = db.query(
                "SELECT token FROM push_token WHERE owner_id=?",
                (r, n) -> r.getString(1),
                owner);
        if (tokens.isEmpty()) {
            log.info("MATCH_CONFIRMED no push token owner={}", owner);
            return true;
        }
        var messages = tokens.stream()
                .map(token -> Map.of(
                        "to", token,
                        "title", "You're matched",
                        "body", "Your 11:11 dinner is confirmed.",
                        "sound", "default",
                        "data", Map.of(
                                "type", "MATCH_CONFIRMED",
                                "eventId", String.valueOf(eventId),
                                "arrangementId", String.valueOf(arrangementId))))
                .toList();
        String body = json.writeValueAsString(messages.size() == 1 ? messages.getFirst() : messages);
        HttpRequest request = HttpRequest.newBuilder(URI.create(EXPO_PUSH))
                .timeout(Duration.ofSeconds(10))
                .header("Content-Type", "application/json")
                .header("Accept", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build();
        HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() >= 200 && response.statusCode() < 300) return true;
        String preview = response.body();
        if (preview.length() > 200) preview = preview.substring(0, 200);
        log.warn("Expo push HTTP {} body={}", response.statusCode(), preview);
        return false;
    }
}
