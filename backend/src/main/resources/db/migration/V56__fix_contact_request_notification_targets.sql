-- Contact-share notifications open the existing tutor studying-request detail
-- page, whose route is keyed by studying_request_id rather than proposal id.
UPDATE notifications notification
SET reference_type = 'STUDYING_REQUEST',
    reference_id = proposal.studying_request_id::text
FROM tutor_student_requests proposal
WHERE notification.event_type = 'CONTACT_SHARE_REQUESTED'
  AND notification.reference_type = 'TUTOR_STUDENT_REQUEST'
  AND notification.reference_id = proposal.id::text;
