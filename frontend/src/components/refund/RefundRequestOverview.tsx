import type { LessonOutcome, RefundRequest } from '../../services/refundApi';
import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth';
import { useResource } from '../../hooks/useResource';
import { getContract } from '../../services/studentApi';
import { ProfileNameLink } from '../common-user/ProfileNameLink';
import { RefundEvidenceList } from './RefundEvidenceField';
import {
  formatClockTime,
  formatLessonDate,
  formatLocalDateTime,
  formatMoney,
  outcomeLabels,
  outcomeTone,
  refundRequestTitle,
  refundStatusMeta
} from './refundFormat';

export function RefundStatusBadge({ status, label }: { status: RefundRequest['status']; label?: string }) {
  const meta = refundStatusMeta[status];
  return <span className={`rf-badge rf-badge-${meta.tone}`}>{label ?? meta.label}</span>;
}

function OutcomeBadge({ label, outcome }: { label: string; outcome: LessonOutcome }) {
  return (
    <span className={`rf-badge rf-badge-${outcomeTone[outcome]}`}>
      {label}: {outcomeLabels[outcome].toLowerCase()}
    </span>
  );
}

/**
 * The request as both participants see it: what the student claimed and, once given, the tutor's reply and the outcome.
 */
export function RefundRequestOverview({ request }: { request: RefundRequest }) {
  const { user } = useAuth();
  const loadContract = useCallback(() => getContract(request.contractId), [request.contractId]);
  const contract = useResource(loadContract).data;
  const studentEvidence = request.evidences.filter((item) => item.uploadedByUserId === request.studentUserId);
  const tutorEvidence = request.evidences.filter((item) => item.uploadedByUserId === request.tutorUserId);
  const contractHref =
    user?.role === 'TUTOR'
      ? `/tutor/sections/contracts/${request.contractId}`
      : `/student/contracts/${request.contractId}`;
  return (
    <>
      {request.status === 'REFUNDED' && (
        <>
          <div className="rf-amount">
            <span>Đã cộng vào ví học viên</span>
            <strong>{formatMoney(request.refundAmount)}</strong>
          </div>
          {(request.tutorShareAmount ?? 0) > 0 && (
            <div className="rf-amount">
              <span>Đã cộng vào ví gia sư</span>
              <strong>{formatMoney(request.tutorShareAmount)}</strong>
            </div>
          )}
        </>
      )}
      {request.status === 'REJECTED' && request.rejectionReason && (
        <div className="rf-alert rf-alert-danger">Lý do từ chối: {request.rejectionReason}</div>
      )}

      <section className="rf-card rf-request-meta-card">
        <div className="rf-request-card-heading">
          <div>
            <span className="rf-kicker">YÊU CẦU HOÀN TIỀN</span>
            <h2>Yêu cầu hoàn tiền buổi học</h2>
          </div>
          <div className="rf-request-card-actions">
            <Link className="rf-button small secondary" to={contractHref}>
              Xem chi tiết hợp đồng →
            </Link>
          </div>
        </div>
        <dl className="rf-facts">
          <div>
            <dt>Hợp đồng</dt>
            <dd>{refundRequestTitle(request)}</dd>
          </div>
          <div>
            <dt>Người gửi</dt>
            <dd>
              <ProfileNameLink role="student" profileId={contract?.studentId}>
                {request.studentName} (Học viên)
              </ProfileNameLink>
            </dd>
          </div>
          <div>
            <dt>Đối tượng yêu cầu</dt>
            <dd>
              <ProfileNameLink role="tutor" profileId={contract?.tutorId}>
                {request.tutorName} (Gia sư)
              </ProfileNameLink>
            </dd>
          </div>
          <div>
            <dt>Học viên</dt>
            <dd>
              <ProfileNameLink role="student" profileId={contract?.studentId}>
                {request.studentName}
              </ProfileNameLink>
            </dd>
          </div>
          <div>
            <dt>Gia sư</dt>
            <dd>
              <ProfileNameLink role="tutor" profileId={contract?.tutorId}>
                {request.tutorName}
              </ProfileNameLink>
            </dd>
          </div>
          <div>
            <dt>Gửi lúc</dt>
            <dd>{formatLocalDateTime(request.createdAt)}</dd>
          </div>
          {request.reviewedAt && (
            <div>
              <dt>Xử lý lúc</dt>
              <dd>{formatClockTime(request.reviewedAt)}</dd>
            </div>
          )}
        </dl>
        <h2 className="rf-subsection-title">Nội dung yêu cầu hoàn tiền</h2>
        <p className="rf-text">{request.description}</p>
        <h2 className="rf-subsection-title">Minh chứng ({studentEvidence.length})</h2>
        <RefundEvidenceList items={studentEvidence} />
      </section>

      <section className="rf-card" aria-labelledby="rf-disputed-title">
        <h2 id="rf-disputed-title">Buổi học yêu cầu hoàn tiền ({request.disputedLessons.length})</h2>
        <div className="rf-rows">
          {request.disputedLessons.map((lesson) => (
            <div className="rf-row" key={lesson.lessonId}>
              <div className="rf-row-main">
                <strong>{formatLessonDate(lesson.date, lesson.startTime, lesson.endTime)}</strong>
                <small>Gia sư báo đã dạy lúc {formatClockTime(lesson.markedTaughtAt)}</small>
                {lesson.missedMinutes !== null && (
                  <small>Thời lượng học viên báo bị thiếu: {lesson.missedMinutes} phút</small>
                )}
              </div>
              <div className="rf-row-side">
                <OutcomeBadge label="Học viên" outcome={lesson.claimedOutcome} />
                {lesson.tutorPosition && <OutcomeBadge label="Gia sư" outcome={lesson.tutorPosition} />}
                {lesson.decision && <OutcomeBadge label="Kết luận" outcome={lesson.decision} />}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rf-card" aria-labelledby="rf-tutor-title">
        <div className="rf-heading">
          <h2 id="rf-tutor-title">Phản hồi của gia sư</h2>
          <span className="rf-kicker">
            {request.tutorRespondedAt
              ? `Phản hồi lúc ${formatClockTime(request.tutorRespondedAt)}`
              : request.status !== 'CANCELLED'
                ? `Hạn phản hồi ${formatClockTime(request.tutorResponseDeadline)}`
                : null}
          </span>
        </div>
        {request.tutorResponse ? (
          <>
            <p className="rf-text">{request.tutorResponse}</p>
            <RefundEvidenceList items={tutorEvidence} />
          </>
        ) : (
          <p className="rf-text rf-kicker">Chưa có phản hồi.</p>
        )}
      </section>
    </>
  );
}
