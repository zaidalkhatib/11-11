package com.eleveneleven;

import static org.assertj.core.api.Assertions.assertThat;

import com.eleveneleven.api.ProfileService;
import com.eleveneleven.identity.Owners;
import com.eleveneleven.operations.OutboxDispatchService;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;

@SpringBootTest(properties = {
        "app.auth.issuer=",
        "app.matching.enabled=false",
        "app.outbox.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:outbox;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1"
})
class OutboxDispatchTest {
    @Autowired JdbcTemplate db;
    @Autowired ProfileService profiles;
    @Autowired OutboxDispatchService dispatcher;

    String owner;
    UUID event;
    UUID arrangement;
    UUID note;

    @BeforeEach
    void setup() {
        for (String table : List.of(
                "push_token", "match_notification", "date_participant", "date_arrangement",
                "event_interest", "answer", "profile", "experience", "outbox"))
            db.update("DELETE FROM " + table);
        owner = Owners.id(Jwt.withTokenValue("t").header("alg", "none").issuer("https://synthetic.example").subject("alice").build());
        profiles.put(owner, new ProfileService.Update("Alice", LocalDate.of(1994, 1, 1), null));
        event = UUID.randomUUID();
        arrangement = UUID.randomUUID();
        note = UUID.randomUUID();
        db.update(
                "INSERT INTO experience(id,title,city_code,starts_at,ends_at,interest_open,neighborhood,time_zone) VALUES (?,?,?,?,?,TRUE,?,?)",
                event, "Dinner", "san-diego",
                java.time.OffsetDateTime.parse("2099-12-01T19:00:00-08:00"),
                java.time.OffsetDateTime.parse("2099-12-01T21:00:00-08:00"),
                "North Park", "America/Los_Angeles");
        db.update("INSERT INTO date_arrangement(id,event_id,state) VALUES (? ,?, 'CONFIRMED')", arrangement, event);
        db.update(
                "INSERT INTO match_notification(id,arrangement_id,owner_id,event_id) VALUES (?,?,?,?)",
                note, arrangement, owner, event);
        db.update(
                "INSERT INTO outbox(id,aggregate_id,event_type) VALUES (?,?,?)",
                note, arrangement.toString(), "MATCH_CONFIRMED");
    }

    @Test
    void matchConfirmedWithoutTokenIsAcknowledged() {
        var summary = dispatcher.runOnce();
        assertThat(summary.claimed()).isEqualTo(1);
        assertThat(summary.delivered()).isEqualTo(1);
        assertThat(db.queryForObject("SELECT COUNT(*) FROM outbox WHERE delivered_at IS NOT NULL", Integer.class)).isEqualTo(1);
    }

    @Test
    void unknownEventTypesAreAcknowledged() {
        UUID id = UUID.randomUUID();
        db.update("INSERT INTO outbox(id,aggregate_id,event_type) VALUES (?,?,?)", id, event.toString(), "INTEREST_RECORDED");
        var summary = dispatcher.runOnce();
        assertThat(summary.delivered()).isGreaterThanOrEqualTo(1);
        assertThat(db.queryForObject("SELECT COUNT(*) FROM outbox WHERE id=? AND delivered_at IS NOT NULL", Integer.class, id)).isEqualTo(1);
    }
}
