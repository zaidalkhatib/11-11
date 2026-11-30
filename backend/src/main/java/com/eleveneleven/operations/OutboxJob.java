package com.eleveneleven.operations;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** D-028: drain outbox → Expo push (and future providers). */
@Component
@EnableScheduling
@ConditionalOnProperty(name = "app.outbox.enabled", havingValue = "true")
public class OutboxJob {
    private static final Logger log = LoggerFactory.getLogger(OutboxJob.class);
    private final OutboxDispatchService dispatcher;

    public OutboxJob(OutboxDispatchService dispatcher) {
        this.dispatcher = dispatcher;
    }

    @Scheduled(fixedDelayString = "${app.outbox.interval-ms:60000}", initialDelayString = "${app.outbox.interval-ms:15000}")
    public void tick() {
        var summary = dispatcher.runOnce();
        if (summary.claimed() > 0) {
            log.info(
                    "outbox run claimed={} delivered={} deferred={} failed={}",
                    summary.claimed(),
                    summary.delivered(),
                    summary.deferred(),
                    summary.failed());
        }
    }
}
