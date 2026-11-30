package com.eleveneleven.admin;

import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.eleveneleven.api.ApiException;
import com.eleveneleven.api.ProfileService;
import com.eleveneleven.matching.MatchingAllocatorService;
import com.eleveneleven.matching.MatchingEngine;
import com.eleveneleven.matching.MatchingPreviewService;
import com.eleveneleven.operations.BookingService;
import com.eleveneleven.questionnaire.Catalog.Answer;

@Service
public class AdminOpsService {
    public record Overview(int people, int registeredComplete, int incomplete, int openEvents, int activeMatches, int phoneBans) {}
    public record PersonRow(String ownerId, String displayName, String phoneE164, String photoUrl,
                            LocalDate dateOfBirth, boolean suspended, boolean identityVerified,
                            boolean registeredComplete, int interestCount, int matchCount, OffsetDateTime createdHint) {}
    public record PersonDetail(PersonRow person, Map<String, Answer> answers,
                               List<Map<String, Object>> interests, List<Map<String, Object>> arrangements) {}
    public record EventRow(UUID id, String title, String cityCode, String neighborhood, String timeZone,
                           OffsetDateTime startsAt, OffsetDateTime endsAt, boolean interestOpen,
                           int interestCount, String arrangementState, String bookingState, String venueName) {}
    public record EventDetail(EventRow event, List<Map<String, Object>> waiters, Map<String, Object> arrangement,
                              Map<String, Object> venue, Map<String, Object> booking) {}
    public record BanRow(String phoneE164, String reason, OffsetDateTime createdAt) {}
    public record CreateEvent(String title, String cityCode, String neighborhood, String timeZone,
                              OffsetDateTime startsAt, OffsetDateTime endsAt, boolean interestOpen) {}
    public record VenueUpdate(String venueName, String venueAddress) {}
    public record MatchRequest(String ownerA, String ownerB) {}
    public record DisclosureUpdate(String mode) {}
    public record ConfirmBooking(String confirmationReference) {}
    public record BanRequest(String phoneE164, String reason) {}

    private final JdbcTemplate db;
    private final ProfileService profiles;
    private final MatchingAllocatorService allocator;
    private final MatchingPreviewService preview;
    private final BookingService bookings;

    public AdminOpsService(JdbcTemplate db, ProfileService profiles, MatchingAllocatorService allocator,
                           MatchingPreviewService preview, BookingService bookings) {
        this.db = db;
        this.profiles = profiles;
        this.allocator = allocator;
        this.preview = preview;
        this.bookings = bookings;
    }

    public Overview overview() {
        int people = count("SELECT COUNT(*) FROM profile");
        int complete = count("""
                SELECT COUNT(*) FROM profile p
                WHERE EXISTS (SELECT 1 FROM answer a WHERE a.owner_id=p.owner_id)
                  AND p.photo_url IS NOT NULL AND CHAR_LENGTH(TRIM(p.photo_url)) > 0
                """);
        int openEvents = count("SELECT COUNT(*) FROM experience WHERE interest_open=TRUE AND starts_at>CURRENT_TIMESTAMP");
        int matches = count("SELECT COUNT(*) FROM date_arrangement WHERE state='CONFIRMED'");
        int bans = count("SELECT COUNT(*) FROM phone_ban");
        return new Overview(people, complete, Math.max(0, people - complete), openEvents, matches, bans);
    }

    public List<PersonRow> people(String q, String status) {
        String needle = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        List<PersonRow> rows = db.query("""
                SELECT p.owner_id, p.display_name, p.phone_e164, p.photo_url, p.date_of_birth,
                       p.suspended, p.identity_verified,
                       (SELECT COUNT(*) FROM answer a WHERE a.owner_id=p.owner_id) AS answer_count,
                       (SELECT COUNT(*) FROM event_interest i WHERE i.owner_id=p.owner_id) AS interest_count,
                       (SELECT COUNT(*) FROM date_participant d WHERE d.owner_id=p.owner_id) AS match_count
                FROM profile p
                ORDER BY p.display_name, p.owner_id
                """, (r, n) -> {
            boolean complete = r.getInt("answer_count") > 0
                    && r.getString("photo_url") != null
                    && !r.getString("photo_url").isBlank();
            return new PersonRow(
                    r.getString("owner_id"),
                    r.getString("display_name"),
                    r.getString("phone_e164"),
                    r.getString("photo_url"),
                    r.getObject("date_of_birth", LocalDate.class),
                    r.getBoolean("suspended"),
                    r.getBoolean("identity_verified"),
                    complete,
                    r.getInt("interest_count"),
                    r.getInt("match_count"),
                    null);
        });
        return rows.stream()
                .filter(p -> {
                    if (!needle.isEmpty()) {
                        String hay = (p.displayName() + " " + Objects.toString(p.phoneE164(), "") + " " + p.ownerId()).toLowerCase(Locale.ROOT);
                        if (!hay.contains(needle)) return false;
                    }
                    if ("complete".equalsIgnoreCase(status)) return p.registeredComplete();
                    if ("incomplete".equalsIgnoreCase(status)) return !p.registeredComplete();
                    if ("suspended".equalsIgnoreCase(status)) return p.suspended();
                    return true;
                })
                .toList();
    }

    public PersonDetail person(String ownerId) {
        PersonRow row = people("", null).stream()
                .filter(p -> p.ownerId().equals(ownerId))
                .findFirst()
                .orElseThrow(() -> new ApiException(404, "PERSON_NOT_FOUND"));
        Map<String, Answer> answers = profiles.answers(ownerId);
        List<Map<String, Object>> interests = db.queryForList("""
                SELECT i.event_id, e.title, e.neighborhood, e.starts_at, e.ends_at, e.interest_open, i.created_at
                FROM event_interest i JOIN experience e ON e.id=i.event_id
                WHERE i.owner_id=? ORDER BY e.starts_at
                """, ownerId);
        List<Map<String, Object>> arrangements = db.queryForList("""
                SELECT a.id AS arrangement_id, a.event_id, a.state, a.disclosure_override, e.title, e.neighborhood, e.starts_at
                FROM date_participant d
                JOIN date_arrangement a ON a.id=d.arrangement_id
                JOIN experience e ON e.id=a.event_id
                WHERE d.owner_id=?
                ORDER BY e.starts_at DESC
                """, ownerId);
        for (Map<String, Object> arrangement : arrangements) {
            UUID arrangementId = (UUID) arrangement.get("arrangement_id");
            List<String> partners = db.query("""
                    SELECT p.display_name FROM date_participant dp
                    JOIN profile p ON p.owner_id=dp.owner_id
                    WHERE dp.arrangement_id=? AND dp.owner_id<>?
                    ORDER BY dp.seat
                    """, (r, n) -> r.getString(1), arrangementId, ownerId);
            arrangement.put("partner_names", String.join(", ", partners));
        }
        return new PersonDetail(row, answers, interests, arrangements);
    }

    @Transactional
    public void erase(String ownerId) {
        profiles.erase(ownerId);
    }

    @Transactional
    public void setSuspended(String ownerId, boolean suspended) {
        int n = db.update("UPDATE profile SET suspended=? WHERE owner_id=?", suspended, ownerId);
        if (n != 1) throw new ApiException(404, "PERSON_NOT_FOUND");
    }

    public List<BanRow> bans() {
        return db.query("SELECT phone_e164, reason, created_at FROM phone_ban ORDER BY created_at DESC",
                (r, n) -> new BanRow(r.getString(1), r.getString(2), r.getObject(3, OffsetDateTime.class)));
    }

    @Transactional
    public void banPhone(BanRequest req) {
        String phone = ProfileService.normalizePhone(req.phoneE164());
        if (phone == null || phone.length() < 8) throw new ApiException(400, "INVALID_PHONE");
        String reason = req.reason() == null ? null : req.reason().trim();
        if (reason != null && reason.length() > 300) throw new ApiException(400, "INVALID_REASON");
        Integer exists = db.queryForObject("SELECT COUNT(*) FROM phone_ban WHERE phone_e164=?", Integer.class, phone);
        if (exists != null && exists > 0) {
            db.update("UPDATE phone_ban SET reason=? WHERE phone_e164=?", reason, phone);
        } else {
            db.update("INSERT INTO phone_ban(phone_e164, reason) VALUES (?,?)", phone, reason);
        }
        db.update("UPDATE profile SET suspended=TRUE WHERE phone_e164=?", phone);
    }

    @Transactional
    public void unbanPhone(String phoneRaw) {
        String phone = ProfileService.normalizePhone(phoneRaw);
        if (phone == null) throw new ApiException(400, "INVALID_PHONE");
        db.update("DELETE FROM phone_ban WHERE phone_e164=?", phone);
    }

    public List<EventRow> events() {
        return db.query("""
                SELECT e.id, e.title, e.city_code, e.neighborhood, e.time_zone, e.starts_at, e.ends_at, e.interest_open,
                       (SELECT COUNT(*) FROM event_interest i WHERE i.event_id=e.id) AS interest_count,
                       (SELECT MIN(a.state) FROM date_arrangement a WHERE a.event_id=e.id AND a.state<>'CANCELLED') AS arrangement_state,
                       (SELECT b.state FROM booking_request b WHERE b.event_id=e.id) AS booking_state,
                       (SELECT v.venue_name FROM event_private v WHERE v.event_id=e.id) AS venue_name
                FROM experience e
                ORDER BY e.starts_at DESC
                """, (r, n) -> new EventRow(
                r.getObject("id", UUID.class),
                r.getString("title"),
                r.getString("city_code"),
                r.getString("neighborhood"),
                r.getString("time_zone"),
                r.getObject("starts_at", OffsetDateTime.class),
                r.getObject("ends_at", OffsetDateTime.class),
                r.getBoolean("interest_open"),
                r.getInt("interest_count"),
                r.getString("arrangement_state"),
                r.getString("booking_state"),
                r.getString("venue_name")));
    }

    public EventDetail event(UUID id) {
        EventRow row = events().stream().filter(e -> e.id().equals(id)).findFirst()
                .orElseThrow(() -> new ApiException(404, "EVENT_NOT_FOUND"));
        List<Map<String, Object>> waiters = db.queryForList("""
                SELECT i.owner_id, p.display_name, p.phone_e164, p.photo_url, p.suspended, i.created_at,
                       EXISTS (SELECT 1 FROM date_participant d WHERE d.event_id=i.event_id AND d.owner_id=i.owner_id) AS matched
                FROM event_interest i
                JOIN profile p ON p.owner_id=i.owner_id
                WHERE i.event_id=?
                ORDER BY i.created_at, i.owner_id
                """, id);
        List<Map<String, Object>> arrangements = db.queryForList("""
                SELECT a.id, a.state, a.disclosure_override
                FROM date_arrangement a WHERE a.event_id=? ORDER BY a.id
                """, id);
        Map<String, Object> arrangement = arrangements.isEmpty() ? new LinkedHashMap<>() : new LinkedHashMap<>(arrangements.getFirst());
        if (!arrangement.isEmpty()) {
            UUID arrangementId = (UUID) arrangement.get("id");
            List<Map<String, Object>> participants = db.queryForList("""
                    SELECT d.owner_id, d.seat, p.display_name, p.phone_e164, p.photo_url
                    FROM date_participant d JOIN profile p ON p.owner_id=d.owner_id
                    WHERE d.arrangement_id=? ORDER BY d.seat
                    """, arrangementId);
            arrangement.put("participants", participants);
        }
        List<Map<String, Object>> venues = db.queryForList("SELECT venue_name, venue_address FROM event_private WHERE event_id=?", id);
        Map<String, Object> venue = venues.isEmpty() ? Map.of() : venues.getFirst();
        List<Map<String, Object>> bookingRows = db.queryForList(
                "SELECT id, state, version, provider, confirmation_reference FROM booking_request WHERE event_id=?", id);
        Map<String, Object> booking = bookingRows.isEmpty() ? Map.of() : bookingRows.getFirst();
        return new EventDetail(row, waiters, arrangement, venue, booking);
    }

    @Transactional
    public UUID createEvent(CreateEvent body) {
        if (body.title() == null || body.title().isBlank()) throw new ApiException(400, "INVALID_EVENT");
        if (body.startsAt() == null || body.endsAt() == null || !body.endsAt().isAfter(body.startsAt()))
            throw new ApiException(400, "INVALID_EVENT_WINDOW");
        UUID id = UUID.randomUUID();
        db.update("""
                INSERT INTO experience(id,title,city_code,starts_at,ends_at,interest_open,neighborhood,time_zone)
                VALUES (?,?,?,?,?,?,?,?)
                """,
                id,
                body.title().trim(),
                blank(body.cityCode(), "city"),
                body.startsAt(),
                body.endsAt(),
                body.interestOpen(),
                blank(body.neighborhood(), "Not announced"),
                blank(body.timeZone(), "America/Los_Angeles"));
        return id;
    }

    @Transactional
    public void setVenue(UUID eventId, VenueUpdate body) {
        if (db.queryForList("SELECT id FROM experience WHERE id=?", eventId).isEmpty())
            throw new ApiException(404, "EVENT_NOT_FOUND");
        String name = requireText(body.venueName(), 160, "INVALID_VENUE");
        String address = requireText(body.venueAddress(), 300, "INVALID_ADDRESS");
        Integer n = db.queryForObject("SELECT COUNT(*) FROM event_private WHERE event_id=?", Integer.class, eventId);
        if (n != null && n > 0) {
            db.update("UPDATE event_private SET venue_name=?, venue_address=? WHERE event_id=?", name, address, eventId);
        } else {
            db.update("INSERT INTO event_private(event_id, venue_name, venue_address) VALUES (?,?,?)", eventId, name, address);
        }
    }

    @Transactional
    public Map<String, Object> confirmBooking(UUID eventId, ConfirmBooking body) {
        String reference = requireText(body.confirmationReference(), 160, "REAL_CONFIRMATION_REFERENCE_REQUIRED");
        UUID bookingId = bookings.request(eventId);
        var rows = db.queryForList("SELECT state, version FROM booking_request WHERE id=?", bookingId);
        String state = (String) rows.getFirst().get("state");
        long version = ((Number) rows.getFirst().get("version")).longValue();
        while (!"CONFIRMED".equals(state) && !"CANCELLED".equals(state)) {
            BookingService.State next = switch (state) {
                case "REQUESTED" -> BookingService.State.HOLD_PENDING;
                case "HOLD_PENDING" -> BookingService.State.HELD;
                case "HELD" -> BookingService.State.CONFIRMED;
                default -> throw new ApiException(409, "INVALID_TRANSITION");
            };
            String ref = next == BookingService.State.CONFIRMED ? reference : null;
            version = bookings.transition(bookingId, UUID.randomUUID(), version, next, ref);
            state = next.name();
        }
        if ("CANCELLED".equals(state)) throw new ApiException(409, "BOOKING_CANCELLED");
        return Map.of("bookingId", bookingId, "state", state, "version", version, "confirmationReference", reference);
    }

    @Transactional
    public Map<String, Object> match(UUID eventId, MatchRequest body) {
        UUID arrangement = allocator.adminLockPair(eventId, body.ownerA(), body.ownerB());
        return Map.of("arrangementId", arrangement);
    }

    @Transactional
    public void unmatch(UUID arrangementId) {
        allocator.adminUnmatch(arrangementId);
    }

    @Transactional
    public void setDisclosure(UUID arrangementId, DisclosureUpdate body) {
        String mode = body.mode() == null ? "" : body.mode().trim().toUpperCase(Locale.ROOT);
        if (!Set.of("AUTO", "FORCE_REVEAL", "FORCE_HIDE").contains(mode))
            throw new ApiException(400, "INVALID_DISCLOSURE_MODE");
        int n = db.update("UPDATE date_arrangement SET disclosure_override=? WHERE id=?", mode, arrangementId);
        if (n != 1) throw new ApiException(404, "ARRANGEMENT_NOT_FOUND");
    }

    public Map<String, Object> score(UUID eventId, String a, String b) {
        MatchingEngine.Result result = preview.evaluate(a, b, eventId, MatchingEngine.Policy.reciprocalV2());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("eligibility", result.eligibility().name());
        out.put("compatibility", result.compatibility());
        out.put("coverage", result.coverage());
        out.put("confidence", result.confidence());
        out.put("pairingHeld", result.relationships().pairingHeld());
        out.put("relationshipReadiness", result.relationshipReadiness());
        out.put("reasons", result.reasons());
        out.put("evidence", result.evidence());
        out.put("previouslyMatched", allocator.previouslyMatched(a, b));
        return out;
    }

    public MatchingAllocatorService.RunSummary runMatcher() {
        return allocator.runOnce();
    }

    private int count(String sql) {
        Integer n = db.queryForObject(sql, Integer.class);
        return n == null ? 0 : n;
    }

    private static String blank(String value, String fallback) {
        if (value == null || value.isBlank()) return fallback;
        return value.trim();
    }

    private static String requireText(String value, int max, String code) {
        if (value == null || value.isBlank() || value.length() > max || value.contains("\n"))
            throw new ApiException(400, code);
        return value.trim();
    }
}
