import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useResource } from '../../hooks/useResource';
import { getTutorProposals, type TutorTeachingProposal } from '../../services/tutorApi';
import { errorMessage } from '../../services/errorMessages';
import {
  getFavoriteStudyingRequestIds,
  getFavoriteStudyingRequests,
  removeFavoriteStudyingRequest
} from '../../services/recommendationApi';
import { TutorStudyingRequestCard } from './components/TutorStudyingRequestCard';
import '../../components/recommendation/recommendation.css';

export function TutorFavoriteStudyingRequestsPage() {
  const [revision, setRevision] = useState(0);
  const [removingId, setRemovingId] = useState('');
  const [removedIds, setRemovedIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');
  const load = useCallback(async (signal: AbortSignal) => {
    const [requests, ids, proposals] = await Promise.all([
      getFavoriteStudyingRequests(signal),
      getFavoriteStudyingRequestIds(signal),
      getTutorProposals(undefined, signal, 0, 100)
    ]);
    return { requests, savedCount: ids.length, proposals: proposals.content };
  }, []);
  const query = useResource(load, revision);
  const proposalsByRequest = useMemo(() => {
    const byRequest = new Map<string, TutorTeachingProposal>();
    query.data?.proposals.forEach((proposal) => {
      if (!byRequest.has(proposal.studyingRequestId)) byRequest.set(proposal.studyingRequestId, proposal);
    });
    return byRequest;
  }, [query.data?.proposals]);
  const requests = query.data?.requests.filter((request) => !removedIds.has(request.id)) ?? [];

  const remove = async (requestId: string) => {
    setRemovingId(requestId);
    setError('');
    try {
      await removeFavoriteStudyingRequest(requestId);
      setRemovedIds((previous) => new Set(previous).add(requestId));
      setRevision((value) => value + 1);
    } catch (caught) {
      setError(errorMessage(caught, 'Chưa bỏ quan tâm được yêu cầu. Vui lòng thử lại.'));
    } finally {
      setRemovingId('');
    }
  };

  return (
    <section className="rec-layout student-rec-layout student-favorites-page">
      <header className="tutor-page-heading">
        <h1>Yêu cầu đã quan tâm</h1>
        <Link className="student-button secondary" to="/tutor/students">← Tìm yêu cầu học viên</Link>
      </header>
      <section className="tutor-marketplace" aria-label="Yêu cầu học viên đã quan tâm">
        <div className="tutor-section-heading">
          <h2>Yêu cầu đã quan tâm</h2>
          <span className="tutor-count">{requests.length} yêu cầu</span>
        </div>
        {error && <div className="tutor-error" role="alert">{error}</div>}
        {query.error ? (
          <div className="tutor-error" role="alert">{query.error}</div>
        ) : query.isLoading ? (
          <div className="tutor-request-grid">{[0, 1, 2].map((index) => <div className="tutor-skeleton" key={index} />)}</div>
        ) : requests.length ? (
          <div className="tutor-request-grid tutor-student-search-grid">
            {requests.map((request) => (
              <TutorStudyingRequestCard
                key={request.id}
                request={request}
                actionLabel="Ứng tuyển yêu cầu này"
                proposal={proposalsByRequest.get(request.id)}
                applyInPlace
                favorite
                onToggleFavorite={() => void remove(request.id)}
                favoritePending={removingId === request.id}
              />
            ))}
          </div>
        ) : (
          <div className="tutor-empty">
            <h3>{query.data?.savedCount ? 'Hiện không có yêu cầu nào còn mở' : 'Chưa có yêu cầu đã quan tâm'}</h3>
            <p>{query.data?.savedCount
              ? 'Các lượt quan tâm vẫn được lưu để cải thiện gợi ý học viên.'
              : 'Bấm biểu tượng trái tim trên thẻ yêu cầu học viên để lưu tại đây.'}</p>
          </div>
        )}
      </section>
    </section>
  );
}
