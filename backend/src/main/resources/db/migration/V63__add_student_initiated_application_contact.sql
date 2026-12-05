ALTER TABLE student_tutor_requests
    ADD COLUMN tutor_contact_share_status varchar(30),
    ADD COLUMN tutor_contact_share_requested_at timestamp,
    ADD CONSTRAINT ck_student_tutor_requests_tutor_contact_status
        CHECK (tutor_contact_share_status IN ('PENDING', 'APPROVED', 'REJECTED'));
