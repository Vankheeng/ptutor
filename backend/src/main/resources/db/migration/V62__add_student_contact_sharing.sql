ALTER TABLE student_tutor_requests
    ADD COLUMN contact_share_status varchar(30),
    ADD COLUMN contact_share_requested_at timestamp,
    ADD COLUMN contact_share_responded_at timestamp,
    ADD CONSTRAINT ck_student_tutor_requests_contact_share_status
        CHECK (contact_share_status IN ('PENDING', 'APPROVED', 'REJECTED'));
