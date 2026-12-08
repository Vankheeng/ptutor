import { useCallback, useEffect, useId, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth';
import { AreaPicker } from '../../components/recommendation/AreaPicker';
import { AvailabilityEditor } from '../../components/recommendation/AvailabilityEditor';
import {
  RecommendationFilterTabs,
  type RecommendationFilterTab
} from '../../components/recommendation/RecommendationFilterTabs';
import { SavedSearchControls } from '../../components/recommendation/SavedSearches';
import { hasInvalidSlot } from '../../components/recommendation/availability';
import { TagChips } from '../../components/recommendation/TagChips';
import '../../components/recommendation/recommendation.css';
import { getGrades } from '../../services/gradeApi';
import { errorMessage } from '../../services/errorMessages';
import { ApiError } from '../../services/httpClient';
import {
  addFavoriteStudyingRequest,
  getFavoriteStudyingRequestIds,
  getRecommendationTags,
  getStudentPage,
  parseQuery,
  recordEvent,
  removeFavoriteStudyingRequest,
  refineStudents,
  searchStudents,
  type ModePreference,
  type RecommendationAction,
  type RecommendationTag,
  type Relaxation,
  type SavedSearch,
  type StudentRecommendationItem,
  type StudentRecommendationResponse,
  type StudentSearchFilters
} from '../../services/recommendationApi';
import { getSubjects } from '../../services/subjectApi';
import { getMyTeachingRequests } from '../../services/tutorApi';
import type { Grade, Subject, TeachingRequest } from '../../types/api';
import { formatCurrency, getInitials } from '../../utils/formatters';
import { MultiSelectDropdown } from '../common-user/components/MultiSelectDropdown';

const PAGE_SIZE = 20;
const NEEDS_INPUT: Record<string, string> = { subjectId: 'môn dạy', gradeIds: 'lớp' };

interface SearchSnapshot {
  filters: StudentSearchFilters;
  activeSmartFilters: StudentSearchFilters;
  budget: { min: string; max: string };
  showAdvanced: boolean;
  filterTab: RecommendationFilterTab;
  usePostingId: string;
  sentence: string;
  fromSentence: string[];
  notes: string[];
  result: StudentRecommendationResponse | null;
  items: StudentRecommendationItem[];
  pagesLoaded: number;
  allLoaded: boolean;
  hasNewSignal: boolean;
}

const searchSnapshots = new Map<string, SearchSnapshot>();

/** Shared tutor search: ordinary request list and ranked student recommendations. */
export function TutorStudentRecommendationsPage() {
  const { user } = useAuth();
  return <TutorStudentRecommendationsForUser key={user?.userId} userId={user?.userId ?? ''} />;
}

function TutorStudentRecommendationsForUser({ userId }: { userId: string }) {
  const navigate = useNavigate();
  const [snapshot] = useState(() => searchSnapshots.get(userId));
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [segmentTags, setSegmentTags] = useState<RecommendationTag[]>([]);
  const [myPostings, setMyPostings] = useState<TeachingRequest[]>([]);

  const [filters, setFilters] = useState<StudentSearchFilters>(snapshot?.filters ?? {});
  const [activeSmartFilters, setActiveSmartFilters] = useState<StudentSearchFilters>(snapshot?.activeSmartFilters ?? {});
  const [budget, setBudget] = useState(snapshot?.budget ?? { min: '', max: '' });
  const [showAdvanced, setShowAdvanced] = useState(snapshot?.showAdvanced ?? false);
  const [filterTab, setFilterTab] = useState<RecommendationFilterTab>(snapshot?.filterTab ?? 'criteria');
  const filterTabsId = useId();
  const [usePostingId, setUsePostingId] = useState(snapshot?.usePostingId ?? '');
  const [sentence, setSentence] = useState(snapshot?.sentence ?? '');
  const [fromSentence, setFromSentence] = useState<Set<string>>(() => new Set(snapshot?.fromSentence ?? []));
  const [notes, setNotes] = useState<string[]>(snapshot?.notes ?? []);
  const [isParsing, setIsParsing] = useState(false);

  const [result, setResult] = useState<StudentRecommendationResponse | null>(snapshot?.result ?? null);
  const [items, setItems] = useState<StudentRecommendationItem[]>(snapshot?.items ?? []);
  const [pagesLoaded, setPagesLoaded] = useState(snapshot?.pagesLoaded ?? 0);
  const [allLoaded, setAllLoaded] = useState(snapshot?.allLoaded ?? false);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [favoritePending, setFavoritePending] = useState<Set<string>>(new Set());
  const [hasNewSignal, setHasNewSignal] = useState(snapshot?.hasNewSignal ?? false);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [notVerified, setNotVerified] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!userId) return;
    searchSnapshots.set(userId, {
      filters,
      activeSmartFilters,
      budget,
      showAdvanced,
      filterTab,
      usePostingId,
      sentence,
      fromSentence: [...fromSentence],
      notes,
      result,
      items,
      pagesLoaded,
      allLoaded,
      hasNewSignal
    });
  }, [userId, filters, activeSmartFilters, budget, showAdvanced, filterTab, usePostingId, sentence,
    fromSentence, notes, result, items, pagesLoaded, allLoaded, hasNewSignal]);

  useEffect(() => {
    const controller = new AbortController();
    getSubjects('name', controller.signal)
      .then(setSubjects)
      .catch(() => undefined);
    getGrades(controller.signal)
      .then(setGrades)
      .catch(() => undefined);
    getRecommendationTags('SEGMENT')
      .then(setSegmentTags)
      .catch(() => undefined);
    getMyTeachingRequests('OPEN', controller.signal)
      .then(setMyPostings)
      .catch(() => undefined);
    getFavoriteStudyingRequestIds(controller.signal)
      .then((ids) => setFavorites(new Set(ids)))
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const change = useCallback((changes: Partial<StudentSearchFilters>) => {
    setFilters((previous) => {
      const next = { ...previous, ...changes };
      if (next.learningMode === 'ONLINE') delete next.area;
      return next;
    });
    setFromSentence((previous) => {
      const next = new Set(previous);
      Object.keys(changes).forEach((key) => next.delete(key));
      return next;
    });
  }, []);

  /** @param savedSearchId run a saved search: the server uses its saved criteria */
  const run = useCallback(
    async (searchFilters: StudentSearchFilters, savedSearchId?: string, postingId = usePostingId) => {
      if (hasInvalidSlot(searchFilters.availabilities ?? [])) {
        setError('Khung giờ rảnh chưa hợp lệ: giờ kết thúc phải sau giờ bắt đầu.');
        return;
      }
      setError('');
      setActiveSmartFilters(searchFilters);
      setResult(null);
      setNotVerified(false);
      setIsSearching(true);
      try {
        const response = await searchStudents(
          { filters: searchFilters, useTeachingRequestId: postingId || undefined, savedSearchId },
          PAGE_SIZE
        );
        setNotVerified(false);
        setResult(response);
        setItems(response.items);
        setPagesLoaded(1);
        setAllLoaded(response.items.length >= response.totalElements);
        setHasNewSignal(false);
      } catch (caught) {
        if (caught instanceof ApiError && caught.code === 'TUTOR_PROFILE_NOT_VERIFIED') {
          setNotVerified(true);
          setResult(null);
        } else {
          setError(errorMessage(caught, 'Không tìm được gợi ý. Vui lòng thử lại.'));
        }
      } finally {
        setIsSearching(false);
      }
    },
    [usePostingId]
  );

  const clearAll = () => {
    setBudget({ min: '', max: '' });
    setFilters({});
    setActiveSmartFilters({});
    setFromSentence(new Set());
    setNotes([]);
    setSentence('');
    setUsePostingId('');
    setShowAdvanced(false);
    setFilterTab('criteria');
    setResult(null);
    setError('');
  };

  const runSmart = async () => {
    const minimum = budget.min === '' ? null : Number(budget.min);
    const maximum = budget.max === '' ? null : Number(budget.max);
    const expectedPrice =
      minimum !== null && maximum !== null ? Math.round((minimum + maximum) / 2) : (minimum ?? maximum ?? undefined);
    const next: StudentSearchFilters = { ...filters, expectedPrice };
    const description = filterTab === 'description' && showAdvanced ? sentence.trim() : '';
    if (description) {
      setIsParsing(true);
      setError('');
      try {
        const parsed = await parseQuery(description, 'TUTOR_TO_STUDENT');
        Object.assign(next, parsed.filters);
        if (next.learningMode === 'ONLINE') delete next.area;
        setFilters(next);
        if ('expectedPrice' in parsed.filters) setBudget(budgetFromPrice(parsed.filters.expectedPrice));
        setFromSentence(new Set(Object.keys(parsed.filters)));
        setNotes(parsed.notes);
      } catch (caught) {
        setError(errorMessage(caught, 'Chưa phân tích được câu. Bạn có thể chọn bộ lọc bằng tay.'));
        return;
      } finally {
        setIsParsing(false);
      }
    }
    void run(next);
  };

  const send = (item: StudentRecommendationItem, action: RecommendationAction) => {
    if (!result?.logId) return;
    // Feedback is best effort: a lost event must never get in the tutor's way.
    recordEvent(result.logId, item.studyingRequestId, action).catch(() => undefined);
    if (action !== 'DISMISSED') setHasNewSignal(true);
  };

  /** The posting page is the existing flow: full details and the proposal form. It reports the proposal (CONTACTED). */
  const open = (item: StudentRecommendationItem) => {
    send(item, 'VIEWED');
    navigate(`/tutor/studying-requests/${item.studyingRequestId}`, {
      state: result?.logId ? { recommendationLogId: result.logId } : undefined
    });
  };

  const favorite = async (item: StudentRecommendationItem) => {
    const requestId = item.studyingRequestId;
    if (favoritePending.has(requestId)) return;
    const wasFavorite = favorites.has(requestId);
    setFavoritePending((previous) => new Set(previous).add(requestId));
    setError('');
    try {
      if (wasFavorite) await removeFavoriteStudyingRequest(requestId);
      else await addFavoriteStudyingRequest(requestId);
      setFavorites((previous) => {
        const next = new Set(previous);
        if (wasFavorite) next.delete(requestId);
        else next.add(requestId);
        return next;
      });
      send(item, wasFavorite ? 'DISMISSED' : 'FAVORITED');
    } catch (caught) {
      setError(errorMessage(caught, 'Chưa cập nhật được yêu cầu đã quan tâm. Vui lòng thử lại.'));
    } finally {
      setFavoritePending((previous) => {
        const next = new Set(previous);
        next.delete(requestId);
        return next;
      });
    }
  };

  const loadMore = async () => {
    if (!result?.logId) return;
    setIsLoadingMore(true);
    try {
      if (hasNewSignal) {
        // What was liked so far reorders everything not shown yet; it all comes back at once.
        const refined = await refineStudents(result.logId, items.length);
        setItems((previous) => [...previous, ...refined.items]);
        setAllLoaded(true);
        setHasNewSignal(false);
      } else {
        const next = await getStudentPage(result.logId, pagesLoaded, PAGE_SIZE);
        setItems((previous) => [...previous, ...next.items]);
        setPagesLoaded((previous) => previous + 1);
        setAllLoaded(items.length + next.items.length >= next.totalElements || next.items.length === 0);
      }
    } catch (caught) {
      setError(errorMessage(caught, 'Không tải thêm được kết quả.'));
    } finally {
      setIsLoadingMore(false);
    }
  };

  const runSaved = (search: SavedSearch) => {
    const savedFilters = search.filters as StudentSearchFilters;
    setFilters(savedFilters);
    setBudget(budgetFromPrice(savedFilters.expectedPrice));
    setShowAdvanced(true);
    setFilterTab('criteria');
    setSentence(search.semanticText ?? '');
    setFromSentence(new Set());
    setNotes([]);
    setUsePostingId('');
    void run(savedFilters, search.id, '');
  };

  const applyRelaxation = (relaxation: Relaxation) => {
    const next = { ...activeSmartFilters, ...relaxation.apply } as StudentSearchFilters;
    setFilters(next);
    if ('expectedPrice' in relaxation.apply) setBudget(budgetFromPrice(next.expectedPrice));
    void run(next);
  };

  const mark = (key: string) => (
    fromSentence.has(key) ? <em className="rec-from-sentence" title="Từ câu của bạn">từ câu của bạn</em> : null
  );
  const isOnline = filters.learningMode === 'ONLINE';
  const isDescriptionSearch = showAdvanced && filterTab === 'description';
  const busy = isParsing || isSearching;
  const slots = filters.availabilities ?? [];
  const activeAdvancedCount = [
    usePostingId,
    budget.min,
    budget.max,
    filters.targetSegmentCodes?.length,
    slots.length
  ].filter(Boolean).length;

  return (
    <section className="rec-layout student-rec-layout tutor-student-recommendations rec-search-form">
      <header className="tutor-page-heading">
        <div>
          <h1>Tìm yêu cầu học viên</h1>
        </div>
        <Link className="student-button rec-favorites-toggle" to="/tutor/favorite-studying-requests">
          <span aria-hidden="true">♥</span> Yêu cầu đã quan tâm
        </Link>
      </header>

      <form
        className="tutor-panel rec-filters"
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) void runSmart();
        }}
      >
        <div className="rec-core-selects">
          <label className="rec-field">
            <span>Môn học {mark('subjectId')}</span>
            <select
              value={filters.subjectId ?? ''}
              onChange={(event) => change({ subjectId: event.target.value || undefined })}
            >
              <option value="">Chọn môn</option>
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
          </label>
          <MultiSelectDropdown
            className="rec-grade-field"
            label="Lớp"
            placeholder="Chọn lớp"
            options={grades.map(({ id, name }) => ({ value: id, label: name }))}
            values={filters.gradeIds ?? []}
            onChange={(gradeIds) => change({ gradeIds: gradeIds.length ? gradeIds : undefined })}
            disabled={!grades.length}
            showSelectionCount={false}
          />
          <label className="rec-field">
            <span>Hình thức {mark('learningMode')}</span>
            <select
              value={filters.learningMode ?? 'ANY'}
              onChange={(event) =>
                change({
                  learningMode: event.target.value === 'ANY' ? undefined : (event.target.value as ModePreference)
                })
              }
            >
              <option value="ANY">Tất cả hình thức</option>
              <option value="ONLINE">Trực tuyến</option>
              <option value="OFFLINE">Trực tiếp</option>
            </select>
          </label>
          <AreaPicker
            value={filters.area}
            onChange={(area) => change({ area })}
            areaHint={!isOnline && mark('area')}
            disabled={isOnline}
          />
          <button
            className="tutor-button rec-advanced-toggle"
            type="button"
            aria-expanded={showAdvanced}
            onClick={() => {
              setShowAdvanced((visible) => !visible);
              setFilterTab('criteria');
            }}
          >
            {showAdvanced
              ? 'Ẩn bộ lọc nâng cao'
              : `Lọc nâng cao${activeAdvancedCount ? ` (${activeAdvancedCount})` : ''}`}
          </button>
        </div>

        <RecommendationFilterTabs
          id={filterTabsId}
          label="Cách lọc yêu cầu học viên"
          value={filterTab}
          onChange={setFilterTab}
          hidden={!showAdvanced}
        />

        <div
          className="rec-criteria-panel"
          id={`${filterTabsId}-criteria-panel`}
          role="tabpanel"
          aria-labelledby={`${filterTabsId}-criteria-tab`}
          hidden={!showAdvanced || isDescriptionSearch}
        >
          <label className="rec-field rec-saved-request">
            <span>
              Yêu cầu của tôi <small className="rec-hint">(Ô để trống sẽ được điền từ yêu cầu này)</small>
            </span>
            <select
              value={usePostingId}
              onChange={(event) => setUsePostingId(event.target.value)}
              disabled={myPostings.length === 0}
            >
              <option value="">{myPostings.length ? 'Không dùng' : 'Chưa có yêu cầu dạy đang mở'}</option>
              {myPostings.map((posting) => (
                <option key={posting.id} value={posting.id}>
                  {posting.title || posting.subjectName || 'Yêu cầu dạy'}
                </option>
              ))}
            </select>
          </label>
          <div className="rec-field rec-price">
            <span>Học phí mỗi buổi {mark('expectedPrice')}</span>
            <div className="rec-row">
              <input
                type="number"
                min={0}
                placeholder="Từ"
                aria-label="Học phí tối thiểu"
                value={budget.min}
                onChange={(event) => {
                  setBudget({ ...budget, min: event.target.value });
                  change({ expectedPrice: undefined });
                }}
              />
              <input
                type="number"
                min={0}
                placeholder="Đến"
                aria-label="Học phí tối đa"
                value={budget.max}
                onChange={(event) => {
                  setBudget({ ...budget, max: event.target.value });
                  change({ expectedPrice: undefined });
                }}
              />
            </div>
          </div>
          <div className="rec-field rec-topic tutor-segment-field">
            <span>Đối tượng muốn dạy {mark('targetSegmentCodes')}</span>
            <TagChips
              tags={segmentTags}
              value={filters.targetSegmentCodes ?? []}
              onChange={(codes) => change({ targetSegmentCodes: codes.length ? codes : undefined })}
              emptyControlLabel="Đối tượng muốn dạy"
            />
          </div>
          <div className="rec-field rec-schedule">
            <span>Lịch mong muốn {mark('availabilities')}</span>
            <AvailabilityEditor
              value={slots}
              showHeaders
              onChange={(next) => change({ availabilities: next.length ? next : undefined })}
            />
          </div>
        </div>

        <div
          className="rec-ai-input"
          id={`${filterTabsId}-description-panel`}
          role="tabpanel"
          aria-labelledby={`${filterTabsId}-description-tab`}
          hidden={!isDescriptionSearch}
        >
          <label className="rec-field rec-description">
            <span>Mô tả nhanh bằng một câu</span>
            <textarea
              rows={3}
              maxLength={500}
              value={sentence}
              disabled={isParsing}
              onChange={(event) => setSentence(event.target.value)}
              placeholder="Ví dụ: Dạy Toán lớp 8, 9 trực tuyến, tối thứ 2 và 4"
            />
          </label>
          {notes.length > 0 && (
            <ul className="rec-notes">
              {notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="rec-actions">
          <button className="tutor-button secondary" type="button" disabled={busy} onClick={clearAll}>
            Xoá bộ lọc
          </button>
          <button className="tutor-button rec-smart-search-button" type="submit" disabled={busy}>
            {isSearching || isParsing ? 'Đang gợi ý…' : 'Gợi ý thông minh'}
          </button>
        </div>
      </form>
      {(showAdvanced || result) && <div className="rec-saved-controls-row">
        <SavedSearchControls
          direction="TUTOR_TO_STUDENT"
          filters={activeSmartFilters}
          suggestedName={[
            subjects.find((subject) => subject.id === activeSmartFilters.subjectId)?.name,
            grades
              .filter((grade) => (activeSmartFilters.gradeIds ?? []).includes(grade.id))
              .map((grade) => grade.name)
              .join(', ')
          ]
            .filter(Boolean)
            .join(' – ')}
          canSave={Boolean(result && result.needsInput.length === 0)}
          onRun={runSaved}
          variant="tutor"
        />
      </div>}
        <section className="rec-results" aria-live="polite">
          <div className="rec-section-title">
            <h2>Gợi ý học viên phù hợp</h2>
            <span className="rec-result-kind rec-result-kind-ai">AI đề xuất</span>
            {result && result.needsInput.length === 0 && (
              <strong className="rec-result-count">{result.totalElements} yêu cầu phù hợp</strong>
            )}
          </div>
          {error && <div className="tutor-error" role="alert">{error}</div>}
          {notVerified && (
            <div className="tutor-rec-empty">
              <h3>Hồ sơ của bạn chưa được duyệt</h3>
              <p>Gợi ý học viên mở khi hồ sơ gia sư đã được xác minh.</p>
              <Link className="tutor-button" to="/tutor/profile">
                Xem hồ sơ
              </Link>
            </div>
          )}

          {isSearching && <div className="tutor-rec-empty">Đang tìm gợi ý phù hợp…</div>}

          {!result && !isSearching && !notVerified && !error && (
            <div className="tutor-rec-empty">
              <h3>Chọn môn học và lớp để xem gợi ý</h3>
              <p>Các tiêu chí nâng cao giúp gợi ý sát hơn với nhu cầu của bạn.</p>
            </div>
          )}

          {result && result.needsInput.length > 0 && (
            <div className="tutor-rec-empty">
              <h3>Cần thêm {result.needsInput.map((field) => NEEDS_INPUT[field] ?? field).join(' và ')}</h3>
              <p>Chọn trong bộ lọc, hoặc dùng một yêu cầu dạy của bạn để điền sẵn.</p>
            </div>
          )}

          {result && result.needsInput.length === 0 && (
            <>
              <div className="rec-summary">
                {result.lowConfidence && (
                  <span className="rec-low-confidence">
                    Còn ít thông tin để so khớp. Thêm tiêu chí để gợi ý sát hơn.
                  </span>
                )}
              </div>

              {result.relaxations.length > 0 && (
                <div className="tutor-panel rec-relaxations">
                  <strong>Muốn có thêm lựa chọn?</strong>
                  {result.relaxations.map((relaxation) => (
                    <div className="rec-relaxation" key={relaxation.code}>
                      <span>{relaxation.message}</span>
                      <button
                        className="tutor-button secondary"
                        type="button"
                        disabled={busy}
                        onClick={() => applyRelaxation(relaxation)}
                      >
                        Áp dụng
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="rec-list">
                {items.map((item) => (
                  <article
                    className={item.isExploration ? 'tutor-panel rec-card exploration' : 'tutor-panel rec-card'}
                    key={item.studyingRequestId}
                  >
                    <a
                      className="rec-card-hit-area"
                      href={`/tutor/studying-requests/${item.studyingRequestId}`}
                      aria-label={`Xem chi tiết ${item.title || 'yêu cầu học viên'} của ${item.student.displayName}`}
                      onClick={(event) => {
                        event.preventDefault();
                        open(item);
                      }}
                    />
                    <button
                      className={favorites.has(item.studyingRequestId) ? 'rec-interest-button is-interested' : 'rec-interest-button'}
                      type="button"
                      aria-label={favorites.has(item.studyingRequestId) ? 'Bỏ quan tâm yêu cầu này' : 'Quan tâm yêu cầu này'}
                      aria-pressed={favorites.has(item.studyingRequestId)}
                      title={favorites.has(item.studyingRequestId) ? 'Bỏ quan tâm' : 'Quan tâm'}
                      disabled={favoritePending.has(item.studyingRequestId)}
                      onClick={() => void favorite(item)}
                    >
                      <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
                        <path d="M20.8 8.2c0 4.2-5.5 8.3-8.8 11-3.3-2.7-8.8-6.8-8.8-11a4.6 4.6 0 0 1 8.8-1.8 4.6 4.6 0 0 1 8.8 1.8Z" />
                      </svg>
                    </button>
                    <div className="rec-posting-top">
                      <span className="rec-posting-subject">Yêu cầu học viên</span>
                    </div>
                    <div className="rec-card-head">
                      <span className="rec-avatar">{getInitials(item.student.displayName)}</span>
                      <div>
                        <h3>{item.student.displayName}</h3>
                        <small>{item.student.district ?? (item.learningMode === 'ONLINE' ? 'Học online' : '')}</small>
                      </div>
                      <span className="rec-score" title="Điểm phù hợp do hệ thống tính, từ 0 đến 100">
                        {Math.round(item.score * 100)}
                        <small>điểm phù hợp</small>
                      </span>
                    </div>
                    <h3 className="rec-title">
                      {item.title || 'Yêu cầu tìm gia sư'}
                    </h3>
                    {item.learningGoals && <p className="rec-posting-description">{item.learningGoals}</p>}
                    <div className="rec-posting-details">
                      <span><small>Học phí dự kiến</small><strong>{priceText(item.priceRange)}</strong></span>
                      <span><small>Hình thức</small><strong>{item.learningMode === 'ONLINE' ? 'Trực tuyến' : 'Trực tiếp'}</strong></span>
                      <span><small>Khu vực</small><strong>{item.learningMode === 'ONLINE' ? 'Trực tuyến' : item.student.district || 'Chưa cung cấp'}</strong></span>
                    </div>
                    {item.isExploration && <span className="rec-badge">Gợi ý mới</span>}
                    {item.reasons.length > 0 && (
                      <ul className="rec-reasons">
                        {item.reasons.map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    )}
                    {item.caution && <p className="rec-caution">{item.caution}</p>}
                    <div className="rec-card-actions">
                      <button className="tutor-button" type="button" onClick={() => open(item)}>
                        Xem và gửi đề nghị
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              {!items.length && (
                <div className="tutor-rec-empty">
                  <h3>Chưa có yêu cầu nào khớp các tiêu chí này</h3>
                  <p>Thử nới khu vực, học phí hoặc lịch học.</p>
                </div>
              )}

              {!allLoaded && (
                <div className="rec-more">
                  <button
                    className="tutor-button secondary"
                    type="button"
                    disabled={isLoadingMore}
                    onClick={() => void loadMore()}
                  >
                    {isLoadingMore ? 'Đang tải…' : 'Xem thêm học viên'}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
    </section>
  );
}

function budgetFromPrice(price?: number | null) {
  const value = price === null || price === undefined ? '' : String(price);
  return { min: value, max: value };
}

function priceText(range: StudentRecommendationItem['priceRange']) {
  if (!range || (range.min === null && range.max === null)) return 'Học phí thoả thuận';
  if (range.min !== null && range.max !== null)
    return `${formatCurrency(range.min)} – ${formatCurrency(range.max)} / buổi`;
  return `${range.max !== null ? 'Đến' : 'Từ'} ${formatCurrency((range.max ?? range.min) as number)} / buổi`;
}
