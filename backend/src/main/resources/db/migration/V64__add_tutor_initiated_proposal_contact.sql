ALTER TABLE tutor_student_requests
    ADD COLUMN student_contact_share_status varchar(30),
    ADD COLUMN student_contact_share_requested_at timestamp,
    ADD CONSTRAINT ck_tutor_student_requests_student_contact_status
        CHECK (student_contact_share_status IN ('PENDING', 'APPROVED', 'REJECTED'));
