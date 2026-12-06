import { useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { ProfileNameLink } from '../../../components/common-user/ProfileNameLink';
import { tutorScheduleLabel } from '../../../utils/tutorDisplay';
import {
  submitTutorStudyingRequestProposal,
  type StudyingRequestSearchResponse
} from '../../../services/studyingRequestApi';
import { cancelTutorProposal, updateTutorProposal, type TutorTeachingProposal } from '../../../services/tutorApi';
import { TutorApplicationForm, type TutorApplicationValues } from './TutorApplicationForm';

interface Props {
  request: StudyingRequestSearchResponse;
  actionLabel: string;
  applyInPlace?: boolean;
  proposal?: TutorTeachingProposal;
  favorite?: boolean;
  onToggleFavorite?: () => void;
  favoritePending?: boolean;
}

export function TutorStudyingRequestCard({
  request,
  actionLabel,
  applyInPlace = false,
  proposal,
  favorite = false,
  onToggleFavorite,
  favoritePending
}: Props) {
  const navigate = useNavigate();
  const detailPath = `/tutor/studying-requests/${request.id}`;
  const [showApply, setShowApply] = useState(false);
  const [proposalOverride, setProposalOverride] = useState<{ requestId: string; value: TutorTeachingProposal } | null>(
    null
  );
  const [sending, setSending] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const gradeName = request.gradeName?.trim();
  const gradeLabel = gradeName && /^Lớp\b/i.test(gradeName) ? gradeName : `Lớp ${gradeName || 'chưa xác định'}`;

  const currentProposal = cancelled
    ? undefined
    : proposalOverride?.requestId === request.id
      ? proposalOverride.value
      : proposal;

  const submitApplication = async (values: TutorApplicationValues) => {
    setSending(true);
    setError('');
    try {
      const payload = { ...values, gradeId: request.gradeId };
      if (currentProposal?.status === 'PENDING') {
        const updated = await updateTutorProposal(currentProposal.id, payload);
        setProposalOverride({ requestId: request.id, value: updated });
        setNotice('Đề xuất của bạn đã được cập nhật.');
      } else {
        const created = await submitTutorStudyingRequestProposal(request.id, payload);
        setProposalOverride({ requestId: request.id, value: created });
        setNotice('Đề xuất đã được gửi đến học viên.');
      }
      setCancelled(false);
      setShowApply(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể gửi đề xuất.');
    } finally {
      setSending(false);
    }
  };

  const cancelApplication = async (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (!currentProposal) return;
    setCancelling(true);
    setError('');
    try {
      await cancelTutorProposal(currentProposal.id);
      setCancelled(true);
      setNotice('Đề xuất đã được hủy.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể hủy đề xuất.');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <article
      className="tutor-request-card tutor-student-search-card"
      role="link"
      tabIndex={0}
      onClick={() => navigate(detailPath)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          navigate(detailPath);
        }
      }}
    >
      <div className="tutor-card-top">
        <span className="tutor-subject-tag">{request.subjectName || 'Môn học'}</span>
        <span className="tutor-card-top-actions">
          {request.createdAt ? new Date(request.createdAt).toLocaleDateString('vi-VN') : ''}
          {onToggleFavorite && (
            <button
              className={favorite ? 'tutor-favorite-heart is-favorite' : 'tutor-favorite-heart'}
              type="button"
              aria-label={`${favorite ? 'Bỏ quan tâm' : 'Quan tâm'} yêu cầu học viên`}
              aria-pressed={favorite}
              title={favorite ? 'Bỏ quan tâm' : 'Quan tâm'}
              disabled={favoritePending}
              onClick={(event) => {
                event.stopPropagation();
                onToggleFavorite();
              }}
              onKeyDown={(event) => event.stopPropagation()}
            >
              <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
                <path d="M20.8 8.2c0 4.2-5.5 8.3-8.8 11-3.3-2.7-8.8-6.8-8.8-11a4.6 4.6 0 0 1 8.8-1.8 4.6 4.6 0 0 1 8.8 1.8Z" />
              </svg>
            </button>
          )}
        </span>
      </div>
      <h3>{request.title || `Tìm gia sư môn ${request.subjectName ?? ''}`}</h3>
      <p className="tutor-request-meta">
        <ProfileNameLink role="student" profileId={request.studentId}>
          {[request.studentFirstName, request.studentLastName].filter(Boolean).join(' ') || 'Học viên'}
        </ProfileNameLink>
        {' – '}
        {gradeLabel}
        {request.learningMode === 'OFFLINE' && request.districtName ? ` – ${request.districtName}` : ''}
      </p>
      <p className="tutor-request-description">
        {request.description || request.learningGoals || 'Học viên chưa bổ sung mô tả.'}
      </p>
      <div className="tutor-request-details">
        <span>
          <small>Ngân sách</small>
          <strong>{formatBudget(request.minPrice, request.maxPrice)}</strong>
        </span>
        <span>
          <small>Lịch mong muốn</small>
          <strong>{tutorScheduleLabel(request.preferredSchedule)}</strong>
        </span>
        <span>
          <small>Phương thức</small>
          <strong>{request.learningMode === 'ONLINE' ? 'Trực tuyến' : 'Trực tiếp'}</strong>
        </span>
        {request.learningMode === 'OFFLINE' && (
          <span>
            <small>Địa chỉ</small>
            <strong>
              {[request.districtName, request.provinceName].filter(Boolean).join(', ') ||
                'Học viên chưa cung cấp địa chỉ'}
            </strong>
          </span>
        )}
      </div>
      {notice && (
        <div className="tutor-notice" role="status">
          {notice}
        </div>
      )}
      {error && !showApply && (
        <div className="tutor-error" role="alert">
          {error}
        </div>
      )}
      {applyInPlace ? (
        currentProposal?.status === 'PENDING' && !cancelled ? (
          <div className="tutor-student-card-actions">
            <button
              className="tutor-button tutor-student-apply-button"
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setError('');
                setShowApply(true);
              }}
              onKeyDown={(event) => event.stopPropagation()}
            >
              Sửa đề xuất
            </button>
            <button
              className="tutor-button secondary tutor-student-cancel-button"
              type="button"
              disabled={cancelling}
              onClick={(event) => void cancelApplication(event)}
              onKeyDown={(event) => event.stopPropagation()}
            >
              {cancelling ? 'Đang hủy…' : 'Hủy đề xuất'}
            </button>
          </div>
        ) : (
          <button
            className="tutor-button tutor-propose-button tutor-student-apply-button"
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              setError('');
              setShowApply(true);
            }}
            onKeyDown={(event) => event.stopPropagation()}
          >
            {cancelled || currentProposal?.status === 'CANCELLED' ? 'Gửi lại đề xuất' : actionLabel}
          </button>
        )
      ) : (
        <Link
          className="tutor-button tutor-propose-button tutor-student-apply-button"
          to={detailPath}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          {actionLabel}
        </Link>
      )}
      {showApply && (
        <div onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
          {createPortal(
            <TutorApplicationForm
              subjectName={request.subjectName}
              requestMode={request.learningMode}
              requestProvinceId={request.provinceId}
              requestDistrictId={request.districtId}
              proposal={currentProposal?.status === 'PENDING' ? currentProposal : undefined}
              editing={currentProposal?.status === 'PENDING'}
              sending={sending}
              error={error}
              onClose={() => setShowApply(false)}
              onSubmit={(values) => void submitApplication(values)}
            />,
            document.body
          )}
        </div>
      )}
    </article>
  );
}

function formatBudget(min: number | null, max: number | null) {
  const format = (amount: number) => `${new Intl.NumberFormat('vi-VN').format(amount)} ₫`;
  if (min === null && max === null) return 'Có thể thương lượng';
  if (min !== null && max !== null) return `${format(min)} – ${format(max)}`;
  return format(min ?? max ?? 0);
}
