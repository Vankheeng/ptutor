import { useCallback, useMemo, useState } from 'react';
import { useResource } from '../../hooks/useResource';
import { getFavoriteTeachingRequestIds, getFavoriteTutorRequests, removeFavoriteTeachingRequest } from '../../services/recommendationApi';
import { getStudentApplications, type StudentApplication } from '../../services/studentApi';
import { errorMessage } from '../../services/errorMessages';
import { StudentTeachingRequestCard } from './StudentTeachingRequestCard';

export function FavoriteTutorResults() {
  const [revision, setRevision] = useState(0);
  const [removingId, setRemovingId] = useState('');
  const [removedIds, setRemovedIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');
  const load = useCallback(async (signal: AbortSignal) => {
    const [requests, applications, savedIds] = await Promise.all([
      getFavoriteTutorRequests(signal),
      getStudentApplications(undefined, 0, 100, signal),
      getFavoriteTeachingRequestIds(signal)
    ]);
    return { requests, applications: applications.content, savedCount: savedIds.length };
  }, []);
  const query = useResource(load, revision);
  const applicationsByRequest = useMemo(() => {
    const byRequest = new Map<string, StudentApplication>();
    query.data?.applications.forEach((application) => {
      if (!byRequest.has(application.teachingRequestId)) byRequest.set(application.teachingRequestId, application);
    });
    return byRequest;
  }, [query.data?.applications]);
  const visibleRequests = query.data?.requests.filter((request) => !removedIds.has(request.id)) ?? [];

  const remove = async (requestId: string) => {
    setRemovingId(requestId);
    setError('');
    try {
      await removeFavoriteTeachingRequest(requestId);
      setRemovedIds((previous) => new Set(previous).add(requestId));
      setRevision((value) => value + 1);
    } catch (caught) {
      setError(errorMessage(caught, 'Chưa bỏ quan tâm được gia sư. Vui lòng thử lại.'));
    } finally {
      setRemovingId('');
    }
  };

  return (
    <section className="tutor-marketplace" aria-label="Gia sư đã quan tâm">
      <div className="tutor-section-heading">
        <h2>Yêu cầu đã quan tâm</h2>
        <span className="tutor-count">{visibleRequests.length} yêu cầu</span>
      </div>
      {error && (
        <div className="tutor-error" role="alert">
          {error}
        </div>
      )}
      {query.error ? (
        <div className="tutor-error" role="alert">
          {query.error}
        </div>
      ) : query.isLoading ? (
        <div className="tutor-request-grid">
          {[0, 1, 2].map((index) => (
            <div className="tutor-skeleton" key={index} />
          ))}
        </div>
      ) : visibleRequests.length ? (
        <div className="tutor-request-grid tutor-student-search-grid">
          {visibleRequests.map((request) => (
            <StudentTeachingRequestCard
              key={request.id}
              request={request}
              application={applicationsByRequest.get(request.id)}
              onChanged={() => setRevision((value) => value + 1)}
              favorite
              onToggleFavorite={() => void remove(request.id)}
              favoritePending={removingId === request.id}
            />
          ))}
        </div>
      ) : (
        <div className="tutor-empty">
          <h3>{query.data?.savedCount ? 'Hiện không có yêu cầu nào còn mở' : 'Chưa có yêu cầu đã quan tâm'}</h3>
          <p>
            {query.data?.savedCount
              ? 'Các lượt quan tâm vẫn được lưu để cải thiện gợi ý gia sư.'
              : 'Bấm biểu tượng trái tim trên thẻ gia sư để lưu tại đây.'}
          </p>
        </div>
      )}
    </section>
  );
}
