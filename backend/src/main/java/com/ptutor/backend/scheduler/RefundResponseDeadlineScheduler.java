package com.ptutor.backend.scheduler;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Map;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.ptutor.backend.entity.enums.EmployeeJobFunction;
import com.ptutor.backend.entity.enums.NotificationEventType;
import com.ptutor.backend.entity.enums.NotificationReferenceType;
import com.ptutor.backend.entity.enums.RefundRequestStatus;
import com.ptutor.backend.event.NotificationDomainEvent;
import com.ptutor.backend.repository.EmployeeRepository;
import com.ptutor.backend.repository.RefundRequestRepository;

import lombok.RequiredArgsConstructor;

/** Moves expired tutor-response requests into the admin review queue. */
@Component
@RequiredArgsConstructor
public class RefundResponseDeadlineScheduler {

    private final RefundRequestRepository refundRequestRepository;
    private final EmployeeRepository employeeRepository;
    private final ApplicationEventPublisher eventPublisher;
    private final Clock clock;

    @Scheduled(fixedDelayString = "${app.refund.deadline-check-interval-ms:60000}")
    @Transactional(readOnly = true)
    public void notifyAdminForExpiredTutorResponses() {
        LocalDateTime now = LocalDateTime.now(clock);
        var expired = refundRequestRepository.findExpiredTutorResponseRequests(
                RefundRequestStatus.PENDING, now);
        if (expired.isEmpty()) {
            return;
        }

        var reviewers = employeeRepository.findActiveUserIdsForJobFunction(EmployeeJobFunction.ACCOUNTANT);
        for (var request : expired) {
            for (var reviewer : reviewers) {
                eventPublisher.publishEvent(NotificationDomainEvent.deduplicated(
                        reviewer,
                        NotificationEventType.REFUND_REQUEST_REVIEW_REQUIRED,
                        NotificationReferenceType.REFUND_REQUEST,
                        request.getId(),
                        Map.of("reason", "TUTOR_RESPONSE_DEADLINE_EXPIRED"),
                        "REFUND_REQUEST_REVIEW_REQUIRED:" + request.getId() + ":EXPIRED"));
            }
        }
    }
}
