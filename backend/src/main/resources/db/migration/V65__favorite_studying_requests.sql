CREATE TABLE favorite_studying_requests (
    id UUID PRIMARY KEY,
    tutor_id UUID NOT NULL REFERENCES tutors(id),
    studying_request_id UUID NOT NULL REFERENCES studying_requests(id),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP,
    CONSTRAINT uk_favorite_studying_requests_tutor_request UNIQUE (tutor_id, studying_request_id)
);

CREATE INDEX idx_favorite_studying_requests_tutor ON favorite_studying_requests(tutor_id);
