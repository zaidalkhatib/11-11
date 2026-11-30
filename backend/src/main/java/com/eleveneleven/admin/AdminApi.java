package com.eleveneleven.admin;

import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminApi {
    private final AdminOpsService ops;

    public AdminApi(AdminOpsService ops) {
        this.ops = ops;
    }

    @GetMapping("/overview")
    public AdminOpsService.Overview overview() {
        return ops.overview();
    }

    @GetMapping("/people")
    public Object people(@RequestParam(required = false) String q,
                         @RequestParam(required = false) String status) {
        return ops.people(q, status);
    }

    @GetMapping("/people/{ownerId}")
    public AdminOpsService.PersonDetail person(@PathVariable String ownerId) {
        return ops.person(ownerId);
    }

    @DeleteMapping("/people/{ownerId}")
    public Map<String, String> erase(@PathVariable String ownerId) {
        ops.erase(ownerId);
        return Map.of("state", "ERASED");
    }

    @PostMapping("/people/{ownerId}/suspend")
    public Map<String, Object> suspend(@PathVariable String ownerId) {
        ops.setSuspended(ownerId, true);
        return Map.of("suspended", true);
    }

    @PostMapping("/people/{ownerId}/unsuspend")
    public Map<String, Object> unsuspend(@PathVariable String ownerId) {
        ops.setSuspended(ownerId, false);
        return Map.of("suspended", false);
    }

    @GetMapping("/phone-bans")
    public Object bans() {
        return ops.bans();
    }

    @PostMapping("/phone-bans")
    public Map<String, String> ban(@RequestBody AdminOpsService.BanRequest body) {
        ops.banPhone(body);
        return Map.of("state", "BANNED");
    }

    @DeleteMapping("/phone-bans")
    public Map<String, String> unban(@RequestParam String phone) {
        ops.unbanPhone(phone);
        return Map.of("state", "UNBANNED");
    }

    @GetMapping("/events")
    public Object events() {
        return ops.events();
    }

    @GetMapping("/events/{id}")
    public AdminOpsService.EventDetail event(@PathVariable UUID id) {
        return ops.event(id);
    }

    @PostMapping("/events")
    public Map<String, Object> createEvent(@RequestBody AdminOpsService.CreateEvent body) {
        return Map.of("id", ops.createEvent(body));
    }

    @PutMapping("/events/{id}/venue")
    public Map<String, String> venue(@PathVariable UUID id, @RequestBody AdminOpsService.VenueUpdate body) {
        ops.setVenue(id, body);
        return Map.of("state", "SAVED");
    }

    @PostMapping("/events/{id}/booking/confirm")
    public Object confirmBooking(@PathVariable UUID id, @RequestBody AdminOpsService.ConfirmBooking body) {
        return ops.confirmBooking(id, body);
    }

    @PostMapping("/events/{id}/match")
    public Object match(@PathVariable UUID id, @RequestBody AdminOpsService.MatchRequest body) {
        return ops.match(id, body);
    }

    @GetMapping("/events/{id}/score")
    public Object score(@PathVariable UUID id, @RequestParam String a, @RequestParam String b) {
        return ops.score(id, a, b);
    }

    @PostMapping("/arrangements/{id}/unmatch")
    public Map<String, String> unmatch(@PathVariable UUID id) {
        ops.unmatch(id);
        return Map.of("state", "UNMATCHED");
    }

    @PutMapping("/arrangements/{id}/disclosure")
    public Map<String, String> disclosure(@PathVariable UUID id, @RequestBody AdminOpsService.DisclosureUpdate body) {
        ops.setDisclosure(id, body);
        return Map.of("state", body.mode() == null ? "AUTO" : body.mode().toUpperCase());
    }

    @PostMapping("/matcher/run")
    public Object runMatcher() {
        return ops.runMatcher();
    }
}
