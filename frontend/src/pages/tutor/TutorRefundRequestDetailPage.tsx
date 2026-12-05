import { useCallback, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useResource } from '../../hooks/useResource';
import {
  getTutorRefundRequest,
  respondToRefundRequest,
  type EvidenceInput,
  type RefundRequest,
  type LessonOutcome
} from '../../services/refundApi';
import { RefundEvidenceField } from '../../components/refund/RefundEvidenceField';
import { Icon } from '../../components/ui/Icon';
import {
  StudentRefundEvidenceList,
  StudentRefundInformation,
  StudentRefundStatus,
  StudentRefundTimeline
} from '../student/StudentRefundRequestDetailPage';
import {
  formatClockTime,
  formatLessonDate,
  parseClockTime,
  refundErrorMessage,
  timeLeft
} from '../../components/refund/refundFormat';
import '../../components/refund/refund.css';

const MESSAGE_LIMIT = 2000;

function canRespond(request: RefundRequest) {
  return (request.status === 'PENDING' || request.status === 'IN_REVIEW') && !request.tutorRespondedAt;
}

function ResponseForm({ request, onSent }: { request: RefundRequest; onSent: () => void }) {
  const [positions, setPositions] = useState<Record<string, LessonOutcome>>({});
  const [message, setMessage] = useState('');
  const [evidences, setEvidences] = useState<EvidenceInput[]>([]);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [showAcceptConfirm, setShowAcceptConfirm] = useState(false);
  const [now] = useState(() => Date.now());
  const allPositioned = request.disputedLessons.every((lesson) => positions[lesson.lessonId]);
  const deadline = parseClockTime(request.tutorResponseDeadline);
  const responseWindowOpen = deadline !== null && deadline.getTime() > now;

  const sendResponse = async (acceptRefund: boolean) => {
    setTried(true);
    if (!allPositioned || !message.trim() || !responseWindowOpen) return;
    setBusy(true);
    setFailure(null);
    try {
      await respondToRefundRequest(request.id, {
        message: message.trim(),
        lessonPositions: request.disputedLessons.map((lesson) => ({
          lessonId: lesson.lessonId,
          position: positions[lesson.lessonId]
        })),
        evidences,
        acceptRefund
      });
      onSent();
    } catch (submitError) {
      setFailure(refundErrorMessage(submitError));
      setBusy(false);
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendResponse(false);
  };

  const askToAcceptRefund = () => {
    setTried(true);
    if (!allPositioned || !message.trim() || !responseWindowOpen) return;
    setShowAcceptConfirm(true);
  };

  return (
    <form
      className="student-refund-detail-card student-refund-detail-tutor-response rf-response-form"
      onSubmit={(event) => void submit(event)}
      noValidate
      aria-labelledby="rf-respond-title"
    >
      <div className="rf-heading">
        <h2 id="rf-respond-title">Phản hồi của bạn</h2>
        <span className="rf-badge rf-badge-pending">{timeLeft(deadline)}</span>
      </div>
      {failure && (
        <div className="rf-alert rf-alert-danger" role="alert">
          {failure}
        </div>
      )}
      {request.disputedLessons.length > 0 && (
        <div className="rf-rows">
          {request.disputedLessons.map((lesson) => (
            <div className="rf-row" key={lesson.lessonId}>
              <div className="rf-row-main">
                <strong>{formatLessonDate(lesson.date, lesson.startTime, lesson.endTime)}</strong>
                {lesson.missedMinutes !== null && <small>Học viên báo dạy thiếu {lesson.missedMinutes} phút</small>}
              </div>
              <div className="rf-seg" role="group" aria-label={`Phản hồi buổi ${lesson.date}`}>
                {(
                  [
                    'TAUGHT',
                    'TUTOR_ABSENT',
                    'STUDENT_ABSENT',
                    ...(lesson.missedMinutes !== null ? (['TUTOR_LATE_OR_SHORT'] as const) : [])
                  ] as const
                ).map((value) => (
                  <button
                    key={value}
                    type="button"
                    disabled={!responseWindowOpen}
                    aria-pressed={positions[lesson.lessonId] === value}
                    onClick={() => setPositions((current) => ({ ...current, [lesson.lessonId]: value }))}
                  >
                    {value === 'TAUGHT'
                      ? 'Tôi đã dạy'
                      : value === 'TUTOR_ABSENT'
                        ? 'Tôi không dạy'
                        : value === 'STUDENT_ABSENT'
                          ? 'Học viên nghỉ'
                          : 'Tôi dạy muộn/thiếu giờ'}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="rf-field">
        <label htmlFor="rf-message">
          Lời nhắn <span className="rf-required">*</span>
        </label>
        <textarea
          id="rf-message"
          rows={4}
          maxLength={MESSAGE_LIMIT}
          value={message}
          disabled={!responseWindowOpen}
          aria-invalid={tried && !message.trim()}
          onChange={(event) => setMessage(event.target.value)}
        />
        <div className="rf-help">
          <span className="rf-error">{tried && !message.trim() ? 'Vui lòng nhập lời nhắn.' : ''}</span>
          <span>
            {message.length}/{MESSAGE_LIMIT}
          </span>
        </div>
      </div>
      <RefundEvidenceField value={evidences} onChange={setEvidences} studentStyle />
      {showAcceptConfirm && (
        <div className="rf-confirm-overlay" role="presentation">
          <section className="rf-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="rf-accept-title">
            <strong id="rf-accept-title">Xác nhận hoàn tiền buổi học?</strong>
            <p>
              Chấp nhận sẽ tạo giao dịch hoàn tiền và hoàn tất yêu cầu ngay. Nếu chỉ muốn phản hồi, hãy quay lại và bấm
              “Gửi phản hồi” để chờ admin xử lý.
            </p>
            <div className="rf-confirm-actions">
              <button type="button" className="rf-button secondary" onClick={() => setShowAcceptConfirm(false)}>
                Quay lại
              </button>
              <button
                type="button"
                className="rf-button primary"
                disabled={busy}
                onClick={() => void sendResponse(true)}
              >
                Xác nhận hoàn tiền
              </button>
            </div>
          </section>
        </div>
      )}
      <div className="rf-actions">
        <button className="rf-button secondary" type="submit" disabled={busy || !responseWindowOpen}>
          Gửi phản hồi
        </button>
        <button
          className="rf-button primary"
          type="button"
          disabled={busy || !responseWindowOpen}
          onClick={askToAcceptRefund}
        >
          Chấp nhận hoàn tiền
        </button>
      </div>
    </form>
  );
}

export function TutorRefundRequestDetailPage() {
  const { refundRequestId = '' } = useParams();
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const load = useCallback((signal: AbortSignal) => getTutorRefundRequest(refundRequestId, signal), [refundRequestId]);
  const { data, error, isLoading } = useResource(load, revision);
  const studentEvidence = useMemo(
    () => data?.evidences.filter((item) => item.uploadedByUserId === data.studentUserId) ?? [],
    [data]
  );
  const tutorEvidence = useMemo(
    () => data?.evidences.filter((item) => item.uploadedByUserId === data.tutorUserId) ?? [],
    [data]
  );

  return (
    <div className="rf-page student-refund-detail-page">
      <Link className="student-refund-detail-back" to="/tutor/refund-requests">
        ← Quay lại danh sách yêu cầu
      </Link>
      {notice && (
        <div className="rf-alert rf-alert-success" role="status">
          {notice}
        </div>
      )}
      {isLoading && !data && <div className="rf-state">Đang tải…</div>}
      {error && (
        <div className="rf-alert rf-alert-danger" role="alert">
          {error}
        </div>
      )}
      {data && (
        <>
          <header className="student-refund-detail-header">
            <Link className="rf-button small secondary" to={`/tutor/sections/contracts/${data.contractId}`}>
              <Icon name="contract" size={15} /> Xem hợp đồng
            </Link>
            <h1>Chi tiết yêu cầu hoàn tiền</h1>
          </header>
          <div className="student-refund-detail-layout">
            <main className="student-refund-detail-main">
              <StudentRefundInformation request={data} />
              <section className="student-refund-detail-card student-refund-detail-content">
                <h2 className="student-refund-detail-card-title">
                  <Icon name="complaint" size={18} /> Nội dung yêu cầu hoàn tiền
                </h2>
                <p>{data.description}</p>
              </section>
              <section className="student-refund-detail-card student-refund-detail-evidence-card">
                <h2 className="student-refund-detail-card-title">
                  <Icon name="send" size={18} /> Minh chứng ({studentEvidence.length})
                </h2>
                <StudentRefundEvidenceList items={studentEvidence} />
              </section>
              {!canRespond(data) && (
                <section className="student-refund-detail-card student-refund-detail-tutor-response">
                  <div className="student-refund-detail-response-heading">
                    <h2 className="student-refund-detail-card-title">
                      <Icon name="complaint" size={18} /> Phản hồi của gia sư
                    </h2>
                    {data.status !== 'CANCELLED' && (
                      <span>
                        <Icon name="history" size={14} /> Hạn phản hồi: {formatClockTime(data.tutorResponseDeadline)}
                      </span>
                    )}
                  </div>
                  {data.tutorResponse ? (
                    <>
                      <p>{data.tutorResponse}</p>
                      {data.tutorRespondedAt && <small>Phản hồi lúc {formatClockTime(data.tutorRespondedAt)}</small>}
                      {tutorEvidence.length > 0 && <StudentRefundEvidenceList items={tutorEvidence} />}
                    </>
                  ) : (
                    <p className="student-refund-detail-empty-copy">Gia sư chưa gửi phản hồi.</p>
                  )}
                </section>
              )}
              {canRespond(data) && (
                <ResponseForm
                  request={data}
                  onSent={() => {
                    setNotice('Đã gửi phản hồi cho học viên.');
                    setRevision((value) => value + 1);
                  }}
                />
              )}
            </main>
            <aside className="student-refund-detail-sidebar">
              <StudentRefundStatus request={data} viewer="tutor" />
              <StudentRefundTimeline request={data} />
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
