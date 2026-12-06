-- A refund request now represents exactly one disputed lesson. The old join
-- table is folded into refund_requests so a contract can have many requests,
-- while a lesson can have at most one request awaiting a decision.
ALTER TABLE refund_requests
    ADD COLUMN IF NOT EXISTS lesson_id uuid,
    ADD COLUMN IF NOT EXISTS claimed_outcome varchar(20),
    ADD COLUMN IF NOT EXISTS missed_minutes integer,
    ADD COLUMN IF NOT EXISTS tutor_position varchar(20),
    ADD COLUMN IF NOT EXISTS decision varchar(20);

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM refund_request_lessons
        GROUP BY refund_request_id
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION 'Cannot migrate refund requests containing multiple lessons';
    END IF;
END $$;

UPDATE refund_requests request
SET lesson_id = disputed.lesson_id,
    claimed_outcome = disputed.claimed_outcome,
    missed_minutes = disputed.missed_minutes,
    tutor_position = disputed.tutor_position,
    decision = disputed.decision
FROM refund_request_lessons disputed
WHERE disputed.refund_request_id = request.id;

ALTER TABLE refund_requests
    ALTER COLUMN lesson_id SET NOT NULL,
    ALTER COLUMN claimed_outcome SET NOT NULL,
    ADD CONSTRAINT fk_refund_requests_lesson FOREIGN KEY (lesson_id) REFERENCES lessons (id),
    ADD CONSTRAINT ck_refund_requests_claim CHECK (claimed_outcome IN ('TUTOR_ABSENT', 'STUDENT_ABSENT', 'TUTOR_LATE_OR_SHORT')),
    ADD CONSTRAINT ck_refund_requests_position CHECK (
        tutor_position IS NULL OR tutor_position IN ('TAUGHT', 'TUTOR_ABSENT', 'STUDENT_ABSENT', 'TUTOR_LATE_OR_SHORT')
    ),
    ADD CONSTRAINT ck_refund_requests_decision CHECK (
        decision IS NULL OR decision IN ('TAUGHT', 'TUTOR_ABSENT', 'STUDENT_ABSENT', 'TUTOR_LATE_OR_SHORT')
    );

DROP INDEX IF EXISTS uq_refund_requests_open_contract;
CREATE UNIQUE INDEX uq_refund_requests_open_lesson
    ON refund_requests (lesson_id)
    WHERE status IN ('PENDING', 'IN_REVIEW') AND deleted_at IS NULL;

DROP TABLE refund_request_lessons;
