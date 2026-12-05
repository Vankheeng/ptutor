import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth';
import { AreaPicker } from '../../components/recommendation/AreaPicker';
import { AvailabilityEditor } from '../../components/recommendation/AvailabilityEditor';
import { SavedSearchControls } from '../../components/recommendation/SavedSearches';
import { hasInvalidSlot } from '../../components/recommendation/availability';
import { TagChips } from '../../components/recommendation/TagChips';
import '../../components/recommendation/recommendation.css';
import { getGrades } from '../../services/gradeApi';
import { errorMessage } from '../../services/errorMessages';
import {
  getFavoriteTeachingRequestIds,
  getRecommendationTags,
  getTutorPage,
  parseQuery,
  recordEvent,
  refineTutors,
  searchTutors,
  type ModePreference,
  type RecommendationAction,
  type RecommendationTag,
  type Relaxation,
  type SavedSearch,
  type TutorRecommendationItem,
  type TutorRecommendationResponse,
  type TutorSearchFilters
} from '../../services/recommendationApi';
import {
  createStudentApplication,
  getStudentApplications,
  getMyStudyingRequests,
  getTeachingRequest,
  updateStudentApplication,
  type StudentApplication,
  type StudyingRequest
} from '../../services/studentApi';
import { getSubjects } from '../../services/subjectApi';
import type { Grade, Subject, TeachingRequest } from '../../types/api';
import { formatCurrency, getInitials } from '../../utils/formatters';
import { tutorScheduleLabel } from '../../utils/tutorDisplay';
import { formatDate, learningModeLabel } from '../../components/student/studentApplicationUtils';
import {
  StudentApplicationForm,
  type StudentApplicationFormValues
} from '../../components/student/StudentApplicationForm';

const PAGE_SIZE = 20;
const MODES: { value: ModePreference; label: string }[] = [
  { value: 'ANY', label: 'Tất cả hình thức' },
  { value: 'ONLINE', label: 'Trực tuyến' },
  { value: 'OFFLINE', label: 'Trực tiếp' }
];
const NEEDS_INPUT: Record<string, string> = { subjectId: 'môn học', gradeId: 'lớp' };
const FILTER_TABS = [
  { id: 'criteria', label: 'Lọc theo tiêu chí' },
  { id: 'description', label: 'Lọc theo mô tả' }
] as const;
type FilterTab = (typeof FILTER_TABS)[number]['id'];

interface SearchSnapshot {
  filters: TutorSearchFilters;
  showAdvanced: boolean;
  filterTab: FilterTab;
  useRequestId: string;
  sentence: string;
  parsedSentence: string | null;
  fromSentence: string[];
  notes: string[];
  result: TutorRecommendationResponse | null;
  items: TutorRecommendationItem[];
  requestDetails: Record<string, TeachingRequest | null>;
  pagesLoaded: number;
  allLoaded: boolean;
  viewed: string[];
  hasNewSignal: boolean;
}

// Giữ kết quả trong tab khi chuyển sang trang tin đã quan tâm rồi quay lại.
const searchSnapshots = new Map<string, SearchSnapshot>();

/** "Gợi ý cho bạn": tutors ranked for this student. The filters are the input; the sentence only fills them. */
export function StudentTutorRecommendations() {
  const { user } = useAuth();
  return <StudentTutorRecommendationsForUser key={user?.userId} userId={user?.userId ?? ''} />;
}

function StudentTutorRecommendationsForUser({ userId }: { userId: string }) {
  const navigate = useNavigate();
  const [snapshot] = useState(() => searchSnapshots.get(userId));
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [styleTags, setStyleTags] = useState<RecommendationTag[]>([]);
  const [goalTags, setGoalTags] = useState<RecommendationTag[]>([]);
  const [topics, setTopics] = useState<{ subjectId: string; tags: RecommendationTag[] } | null>(null);
  const [myRequests, setMyRequests] = useState<StudyingRequest[]>([]);

  const [filters, setFilters] = useState<TutorSearchFilters>(snapshot?.filters ?? {});
  const [showAdvanced, setShowAdvanced] = useState(snapshot?.showAdvanced ?? false);
  const [filterTab, setFilterTab] = useState<FilterTab>(snapshot?.filterTab ?? 'criteria');
  const filterTabsId = useId();
  const filterTabButtons = useRef<Partial<Record<FilterTab, HTMLButtonElement | null>>>({});
  const searchSequence = useRef(0);
  const [useRequestId, setUseRequestId] = useState(snapshot?.useRequestId ?? '');
  const [sentence, setSentence] = useState(snapshot?.sentence ?? '');
  /** The sentence the current filters came from; sent along so the search also uses its meaning. */
  const [parsedSentence, setParsedSentence] = useState<string | null>(snapshot?.parsedSentence ?? null);
  const [fromSentence, setFromSentence] = useState<Set<string>>(() => new Set(snapshot?.fromSentence ?? []));
  const [notes, setNotes] = useState<string[]>(snapshot?.notes ?? []);
  const [isParsing, setIsParsing] = useState(false);

  const [result, setResult] = useState<TutorRecommendationResponse | null>(snapshot?.result ?? null);
  const [items, setItems] = useState<TutorRecommendationItem[]>(snapshot?.items ?? []);
  const [requestDetails, setRequestDetails] = useState<Record<string, TeachingRequest | null>>(snapshot?.requestDetails ?? {});
  const requestedDetails = useRef(new Set(Object.keys(snapshot?.requestDetails ?? {})));
  const [pagesLoaded, setPagesLoaded] = useState(snapshot?.pagesLoaded ?? 0);
  const [allLoaded, setAllLoaded] = useState(snapshot?.allLoaded ?? false);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [pendingInterest, setPendingInterest] = useState<Set<string>>(new Set());
  const [viewed, setViewed] = useState<Set<string>>(() => new Set(snapshot?.viewed ?? []));
  /** Something was opened or liked since the list was last ordered: the rest can be ordered better. */
  const [hasNewSignal, setHasNewSignal] = useState(snapshot?.hasNewSignal ?? false);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [active, setActive] = useState<TutorRecommendationItem | null>(null);
  const [activeApplication, setActiveApplication] = useState<StudentApplication | undefined>();
  const [savingApplication, setSavingApplication] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!userId) return;
    searchSnapshots.set(userId, {
      filters, showAdvanced, filterTab, useRequestId, sentence, parsedSentence, fromSentence: [...fromSentence], notes,
      result, items, requestDetails, pagesLoaded, allLoaded, viewed: [...viewed], hasNewSignal
    });
  }, [userId, filters, showAdvanced, filterTab, useRequestId, sentence, parsedSentence, fromSentence, notes,
    result, items, requestDetails, pagesLoaded, allLoaded, viewed, hasNewSignal]);

  useEffect(() => {
    for (const item of items) {
      const id = item.teachingRequestId;
      if (requestedDetails.current.has(id)) continue;
      requestedDetails.current.add(id);
      getTeachingRequest(id)
        .then((request) => setRequestDetails((previous) => ({ ...previous, [id]: request })))
        .catch(() => setRequestDetails((previous) => ({ ...previous, [id]: null })));
    }
  }, [items]);

  useEffect(() => {
    const controller = new AbortController();
    getSubjects('name', controller.signal)
      .then(setSubjects)
      .catch(() => undefined);
    getGrades(controller.signal)
      .then(setGrades)
      .catch(() => undefined);
    getRecommendationTags('STYLE')
      .then(setStyleTags)
      .catch(() => undefined);
    getRecommendationTags('GOAL')
      .then(setGoalTags)
      .catch(() => undefined);
    getMyStudyingRequests('OPEN', 0, 50, controller.signal)
      .then((page) => setMyRequests(page.content))
      .catch(() => undefined);
    getFavoriteTeachingRequestIds(controller.signal)
      .then((ids) => setFavorites(new Set(ids)))
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const { subjectId } = filters;
  // Topics belong to a subject: another subject means another list, and the old choices no longer apply.
  useEffect(() => {
    if (!subjectId) return;
    let current = true;
    getRecommendationTags('TOPIC', subjectId)
      .then((tags) => {
        if (current) setTopics({ subjectId, tags });
      })
      .catch(() => {
        if (current) setTopics({ subjectId, tags: [] });
      });
    return () => {
      current = false;
    };
  }, [subjectId]);

  const change = useCallback((changes: Partial<TutorSearchFilters>) => {
    setFilters((previous) => {
      const next = { ...previous, ...changes };
      if ('subjectId' in changes && changes.subjectId !== previous.subjectId) delete next.topicTagCodes;
      if (changes.learningMode === 'ONLINE') delete next.area;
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
    async (searchFilters: TutorSearchFilters, savedSearchId?: string, semanticText = parsedSentence) => {
      const currentSearch = ++searchSequence.current;
      setResult(null);
      setItems([]);
      setIsSearching(false);
      if (hasInvalidSlot(searchFilters.availabilities ?? [])) {
        setError('Khung giờ rảnh chưa hợp lệ: giờ kết thúc phải sau giờ bắt đầu.');
        return;
      }
      if (searchFilters.area?.scope === 'DISTRICTS' && !searchFilters.area.districtIds?.length) {
        setError('Vui lòng chọn ít nhất một quận / phường trước khi tìm thông minh.');
        return;
      }
      setError('');
      setNotice('');
      setIsSearching(true);
      try {
        const response = await searchTutors(
          {
            filters: searchFilters,
            semanticText: semanticText ?? undefined,
            queryText: semanticText ?? undefined,
            useStudyingRequestId: savedSearchId ? undefined : useRequestId || undefined,
            savedSearchId
          },
          PAGE_SIZE
        );
        if (currentSearch !== searchSequence.current) return;
        setResult(response);
        setItems(response.items);
        setPagesLoaded(1);
        setAllLoaded(response.items.length >= response.totalElements);
        setViewed(new Set());
        setHasNewSignal(false);
        setActive(null);
      } catch (caught) {
        if (currentSearch === searchSequence.current)
          setError(errorMessage(caught, 'Không tìm được gợi ý. Vui lòng thử lại.'));
      } finally {
        if (currentSearch === searchSequence.current) setIsSearching(false);
      }
    },
    [parsedSentence, useRequestId]
  );

  const searchFromDescription = async (text: string) => {
    setIsParsing(true);
    setError('');
    try {
      const parsed = await parseQuery(text, 'STUDENT_TO_TUTOR');
      const next = { ...filters, ...parsed.filters };
      if (next.learningMode === 'ONLINE') delete next.area;
      const semanticText = parsed.semanticText ?? text;
      setFilters(next);
      setFromSentence(new Set(Object.keys(parsed.filters)));
      setNotes(parsed.notes);
      setParsedSentence(semanticText);
      void run(next, undefined, semanticText);
    } catch (caught) {
      setError(errorMessage(caught, 'Chưa phân tích được câu. Bạn có thể chọn bộ lọc bằng tay.'));
    } finally {
      setIsParsing(false);
    }
  };

  const send = (item: TutorRecommendationItem, action: RecommendationAction) => {
    if (!result?.logId) return;
    // Feedback is best effort: a lost event must never get in the user's way.
    recordEvent(result.logId, item.teachingRequestId, action).catch(() => undefined);
    if (action !== 'DISMISSED') setHasNewSignal(true);
  };

  const open = async (item: TutorRecommendationItem) => {
    setError('');
    try {
      const [detail, applications] = await Promise.all([
        requestDetails[item.teachingRequestId] ?? getTeachingRequest(item.teachingRequestId),
        getStudentApplications(undefined, 0, 100)
      ]);
      const application = applications.content.find((entry) => entry.teachingRequestId === item.teachingRequestId);
      if (application && application.status !== 'PENDING') {
        navigate(`/student/applications/${application.id}`);
        return;
      }
      setRequestDetails((previous) => ({ ...previous, [item.teachingRequestId]: detail }));
      setActiveApplication(application);
      setActive(item);
    } catch (caught) {
      setError(errorMessage(caught, 'Không thể mở biểu mẫu ứng tuyển. Vui lòng thử lại.'));
      return;
    }
    if (!viewed.has(item.teachingRequestId)) {
      setViewed((previous) => new Set(previous).add(item.teachingRequestId));
      send(item, 'VIEWED');
    }
  };

  const viewPosting = (item: TutorRecommendationItem) => {
    if (!viewed.has(item.teachingRequestId)) {
      setViewed((previous) => new Set(previous).add(item.teachingRequestId));
      send(item, 'VIEWED');
    }
    navigate(`/student/teaching-requests/${item.teachingRequestId}`);
  };

  const toggleInterest = async (item: TutorRecommendationItem) => {
    const requestId = item.teachingRequestId;
    const logId = result?.logId;
    if (!logId || pendingInterest.has(requestId)) return;
    const wasFavorite = favorites.has(requestId);
    setPendingInterest((previous) => new Set(previous).add(requestId));
    setFavorites((previous) => {
      const next = new Set(previous);
      if (wasFavorite) next.delete(requestId);
      else next.add(requestId);
      return next;
    });
    try {
      await recordEvent(logId, item.teachingRequestId, wasFavorite ? 'DISMISSED' : 'FAVORITED');
      setHasNewSignal(true);
    } catch (caught) {
      setFavorites((previous) => {
        const next = new Set(previous);
        if (wasFavorite) next.add(requestId);
        else next.delete(requestId);
        return next;
      });
      setError(errorMessage(caught, 'Chưa cập nhật được trạng thái quan tâm. Vui lòng thử lại.'));
    } finally {
      setPendingInterest((previous) => {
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
        // What was opened or liked so far reorders everything not shown yet; it all comes back at once.
        const refined = await refineTutors(result.logId, items.length);
        setItems((previous) => [...previous, ...refined.items]);
        setAllLoaded(true);
        setHasNewSignal(false);
      } else {
        const next = await getTutorPage(result.logId, pagesLoaded, PAGE_SIZE);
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
    setFilters(search.filters as TutorSearchFilters);
    setFilterTab('criteria');
    setShowAdvanced(true);
    setFromSentence(new Set());
    setNotes([]);
    setParsedSentence(search.semanticText);
    setSentence(search.semanticText ?? '');
    setUseRequestId('');
    void run(search.filters as TutorSearchFilters, search.id, search.semanticText);
  };

  const applyRelaxation = (relaxation: Relaxation) => {
    const next = { ...filters, ...relaxation.apply } as TutorSearchFilters;
    setFilters(next);
    setShowAdvanced(true);
    void run(next);
  };

  const apply = async (values: StudentApplicationFormValues) => {
    if (!active) return;
    setError('');
    setSavingApplication(true);
    try {
      if (activeApplication?.status === 'PENDING') {
        await updateStudentApplication(activeApplication.id, values);
      } else {
        await createStudentApplication(active.teachingRequestId, values);
      }
      send(active, 'CONTACTED');
      setNotice(`Đã gửi ứng tuyển tới ${active.tutor.displayName}.`);
      setActive(null);
    } catch (caught) {
      setError(errorMessage(caught, 'Chưa gửi được ứng tuyển.'));
    } finally {
      setSavingApplication(false);
    }
  };

  const visible = items;
  const mark = (key: string) => (fromSentence.has(key) ? <em className="rec-from-sentence">từ câu của bạn</em> : null);
  const slots = filters.availabilities ?? [];
  const isOnline = filters.learningMode === 'ONLINE';
  const isDescriptionSearch = showAdvanced && filterTab === 'description';
  const activeAdvancedCount = [
    useRequestId,
    filters.price?.min,
    filters.price?.max,
    slots.length,
    filters.styleTagCodes?.length,
    filters.goalTagCodes?.length,
    filters.topicTagCodes?.length
  ].filter(Boolean).length;

  return (
    <div className="rec-layout student-rec-layout">
      <header className="tutor-page-heading">
        <div>
          <h1>Tìm kiếm gia sư</h1>
        </div>
        <Link className="student-button rec-favorites-toggle" to="/student/favorite-teaching-requests">
          <span aria-hidden="true">♥</span> Yêu cầu đã quan tâm
        </Link>
      </header>
      <form
        className="student-panel rec-filters"
        onSubmit={(event) => {
          event.preventDefault();
          if (isParsing || isSearching) return;
          const description = sentence.trim();
          if (isDescriptionSearch && description) void searchFromDescription(description);
          else void run(filters, undefined, isDescriptionSearch ? null : parsedSentence);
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
          <label className="rec-field">
            <span>Lớp {mark('gradeId')}</span>
            <select
              value={filters.gradeId ?? ''}
              onChange={(event) => change({ gradeId: event.target.value || undefined })}
            >
              <option value="">Chọn lớp</option>
              {grades.map((grade) => (
                <option key={grade.id} value={grade.id}>
                  {grade.name}
                </option>
              ))}
            </select>
          </label>
          <label className="rec-field">
            <span>Hình thức {mark('learningMode')}</span>
            <select
              aria-label="Hình thức"
              value={filters.learningMode ?? 'ANY'}
              onChange={(event) =>
                change({
                  learningMode: event.target.value === 'ANY' ? undefined : (event.target.value as ModePreference)
                })
              }
            >
              {MODES.map((mode) => (
                <option key={mode.value} value={mode.value}>
                  {mode.label}
                </option>
              ))}
            </select>
          </label>

          <AreaPicker
            value={filters.area}
            onChange={(area) => change({ area })}
            areaHint={!isOnline && mark('area')}
            disabled={isOnline}
          />

          <button
            className="student-button rec-advanced-toggle"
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

        <div
          className="student-filter-tabs rec-filter-tabs"
          role="tablist"
          aria-label="Cách lọc gia sư"
          hidden={!showAdvanced}
        >
          {FILTER_TABS.map(({ id, label }) => (
            <button
              key={id}
              ref={(button) => {
                filterTabButtons.current[id] = button;
              }}
              id={`${filterTabsId}-${id}-tab`}
              type="button"
              className={filterTab === id ? 'active' : undefined}
              role="tab"
              aria-selected={filterTab === id}
              aria-controls={`${filterTabsId}-${id}-panel`}
              tabIndex={filterTab === id ? 0 : -1}
              onClick={() => setFilterTab(id)}
              onKeyDown={(event) => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                event.preventDefault();
                const next =
                  event.key === 'Home' || (event.key !== 'End' && id === 'description') ? 'criteria' : 'description';
                setFilterTab(next);
                filterTabButtons.current[next]?.focus();
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div
          className="rec-criteria-panel"
          id={`${filterTabsId}-criteria-panel`}
          role="tabpanel"
          aria-labelledby={`${filterTabsId}-criteria-tab`}
          hidden={!showAdvanced || filterTab !== 'criteria'}
        >
          {showAdvanced && myRequests.length > 0 && (
            <label className="rec-field rec-saved-request">
              <span>
                Yêu cầu của tôi <small className="rec-hint">(Ô để trống sẽ được điền từ yêu cầu này)</small>
              </span>
              <select value={useRequestId} onChange={(event) => setUseRequestId(event.target.value)}>
                <option value="">Không dùng</option>
                {myRequests.map((request) => (
                  <option key={request.id} value={request.id}>
                    {request.title || `${request.subjectName} – ${request.gradeName}`}
                  </option>
                ))}
              </select>
            </label>
          )}

          {showAdvanced && (
            <div className="rec-field rec-price">
              <span>Học phí mỗi buổi {mark('price')}</span>
              <div className="rec-row">
                <input
                  type="number"
                  min={0}
                  step={10000}
                  placeholder="Từ"
                  aria-label="Học phí tối thiểu"
                  value={filters.price?.min ?? ''}
                  onChange={(event) => change({ price: priceOf(event.target.value, filters.price?.max) })}
                />
                <input
                  type="number"
                  min={0}
                  step={10000}
                  placeholder="Đến"
                  aria-label="Học phí tối đa"
                  value={filters.price?.max ?? ''}
                  onChange={(event) => change({ price: priceOf(filters.price?.min, event.target.value) })}
                />
              </div>
            </div>
          )}

          {showAdvanced && (
            <div className="rec-field rec-style">
              <span>Phong cách dạy mong muốn {mark('styleTagCodes')}</span>
              <TagChips
                tags={styleTags}
                value={filters.styleTagCodes ?? []}
                onChange={(codes) => change({ styleTagCodes: codes.length ? codes : undefined })}
              />
            </div>
          )}
          {showAdvanced && (
            <div className="rec-field rec-goal">
              <span>Mục tiêu {mark('goalTagCodes')}</span>
              <TagChips
                tags={goalTags}
                value={filters.goalTagCodes ?? []}
                onChange={(codes) => change({ goalTagCodes: codes.length ? codes : undefined })}
              />
            </div>
          )}
          {showAdvanced && (
            <div className="rec-field rec-topic">
              <span>Phần cần cải thiện {mark('topicTagCodes')}</span>
              <TagChips
                tags={topics && topics.subjectId === subjectId ? topics.tags : []}
                value={filters.topicTagCodes ?? []}
                onChange={(codes) => change({ topicTagCodes: codes.length ? codes : undefined })}
                emptyControlLabel="Phần cần cải thiện"
              />
            </div>
          )}

          {showAdvanced && (
            <div className="rec-field rec-schedule">
              <span>Lịch học mong muốn {mark('availabilities')}</span>
              {filters.availabilities && filters.availabilities.length === 0 && (
                <small className="rec-hint">Đang tìm không xét lịch.</small>
              )}
              <AvailabilityEditor
                value={slots}
                showHeaders
                onChange={(next) => change({ availabilities: next.length ? next : undefined })}
              />
            </div>
          )}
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
              placeholder="Ví dụ: Gia sư Toán lớp 9 kiên nhẫn, tối thứ 3 và 5, dưới 200k, học ở Cầu Giấy"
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
          <button
            className="student-button secondary"
            type="button"
            disabled={isParsing}
            onClick={() => {
              setFilters({});
              setFromSentence(new Set());
              setNotes([]);
              setParsedSentence(null);
              setSentence('');
              setUseRequestId('');
              setShowAdvanced(false);
              searchSequence.current += 1;
              setIsSearching(false);
              setError('');
              setNotice('');
              setResult(null);
              setItems([]);
              setActive(null);
            }}
          >
            Xoá bộ lọc
          </button>
          <button className="student-button rec-smart-search-button" type="submit" disabled={isSearching || isParsing}>
            {isSearching || isParsing ? 'Đang gợi ý…' : 'Gợi ý thông minh'}
          </button>
        </div>
      </form>

      {(showAdvanced || result) && (
        <div className="rec-saved-controls-row">
          <SavedSearchControls
            direction="STUDENT_TO_TUTOR"
            filters={filters}
            semanticText={parsedSentence}
            suggestedName={[
              subjects.find((subject) => subject.id === filters.subjectId)?.name,
              grades.find((grade) => grade.id === filters.gradeId)?.name
            ]
              .filter(Boolean)
              .join(' – ')}
            canSave={Boolean(result && result.needsInput.length === 0)}
            onRun={runSaved}
            variant="student"
          />
        </div>
      )}

        <section className="rec-results" aria-live="polite">
          <div className="rec-section-title">
            <h2>Gợi ý gia sư phù hợp</h2>
            <span className="rec-result-kind rec-result-kind-ai">AI đề xuất</span>
            {result && result.needsInput.length === 0 && (
              <strong className="rec-result-count">{result.totalElements} yêu cầu phù hợp</strong>
            )}
          </div>
          {notice && (
            <div className="student-notice" role="status">
              {notice}
            </div>
          )}
          {error && (
            <div className="student-error" role="alert">
              {error}
            </div>
          )}

          {isSearching && <div className="student-empty">Đang tìm gợi ý phù hợp…</div>}

          {!result && !isSearching && !error && (
            <div className="student-empty">
              <h3>Chọn môn học và lớp để xem gợi ý</h3>
              <p>Các tiêu chí nâng cao giúp gợi ý sát hơn với nhu cầu của bạn.</p>
            </div>
          )}

          {result && result.needsInput.length > 0 && (
            <div className="student-empty">
              <h3>Cần thêm {result.needsInput.map((field) => NEEDS_INPUT[field] ?? field).join(' và ')}</h3>
              <p>Chọn trong bộ lọc, hoặc dùng một yêu cầu học của bạn để điền sẵn.</p>
            </div>
          )}

          {result && result.needsInput.length === 0 && (
            <>
              <div className="rec-summary">
                {result.lowConfidence && (
                  <span className="rec-low-confidence">
                    Hệ thống còn ít thông tin để so khớp. Thêm tiêu chí để gợi ý chính xác hơn.
                  </span>
                )}
              </div>

              {result.relaxations.length > 0 && (
                <div className="student-panel rec-relaxations">
                  <strong>Muốn có thêm lựa chọn?</strong>
                  {result.relaxations.map((relaxation) => (
                    <div className="rec-relaxation" key={relaxation.code}>
                      <span>{relaxation.message}</span>
                      <button
                        className="student-button secondary"
                        type="button"
                        disabled={isSearching}
                        onClick={() => applyRelaxation(relaxation)}
                      >
                        Áp dụng
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="rec-list">
                {visible.map((item) => {
                  const detail = requestDetails[item.teachingRequestId];
                  const subject = detail?.subjectName || detail?.customSubjectName || 'Môn học';
                  const gradeNames = detail?.grades.map((grade) => grade.name).join(', ') || 'Chưa xác định';
                  const location = detail
                    ? [detail.detailAddress, ...detail.districts.map((district) => district.name)]
                        .filter(Boolean)
                        .join(', ')
                    : item.districts.join(', ');
                  const schedule =
                    detail?.preferredSchedule || formatAvailabilities(detail?.availabilities ?? []) || 'Lịch linh hoạt';
                  return (
                    <article
                      className={item.isExploration ? 'student-panel rec-card exploration' : 'student-panel rec-card'}
                      key={item.teachingRequestId}
                    >
                      <a
                        className="rec-card-hit-area"
                        href={`/student/teaching-requests/${item.teachingRequestId}`}
                        aria-label={`Xem chi tiết yêu cầu ${detail?.title || item.title || 'dạy học'} của ${item.tutor.displayName}`}
                        onClick={(event) => {
                          event.preventDefault();
                          viewPosting(item);
                        }}
                      />
                      <button
                        className={
                          favorites.has(item.teachingRequestId)
                            ? 'rec-interest-button is-interested'
                            : 'rec-interest-button'
                        }
                        type="button"
                        aria-label={`${favorites.has(item.teachingRequestId) ? 'Bỏ quan tâm' : 'Quan tâm'} yêu cầu của ${item.tutor.displayName}`}
                        aria-pressed={favorites.has(item.teachingRequestId)}
                        title={favorites.has(item.teachingRequestId) ? 'Bỏ quan tâm' : 'Quan tâm'}
                        disabled={pendingInterest.has(item.teachingRequestId)}
                        onClick={() => void toggleInterest(item)}
                      >
                        <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
                          <path d="M20.8 8.2c0 4.2-5.5 8.3-8.8 11-3.3-2.7-8.8-6.8-8.8-11a4.6 4.6 0 0 1 8.8-1.8 4.6 4.6 0 0 1 8.8 1.8Z" />
                        </svg>
                      </button>
                      <div className="rec-posting-top">
                        <span className="rec-posting-subject">{subject}</span>
                        {detail && <span>{formatDate(detail.createdAt)}</span>}
                      </div>
                      <div className="rec-card-head">
                        <span className="rec-avatar">
                          {item.tutor.avatarUrl ? (
                            <img src={item.tutor.avatarUrl} alt="" />
                          ) : (
                            getInitials(item.tutor.displayName)
                          )}
                        </span>
                        <div>
                          <h3>{item.tutor.displayName}</h3>
                          <small>
                            {item.tutor.totalReviews
                              ? `★ ${Number(item.tutor.averageRating ?? 0).toFixed(1)} – ${item.tutor.totalReviews} đánh giá`
                              : 'Chưa có đánh giá'}
                          </small>
                        </div>
                        <span className="rec-score" title="Điểm phù hợp do hệ thống tính, từ 0 đến 100">
                          {Math.round(item.score * 100)}
                          <small>điểm phù hợp</small>
                        </span>
                      </div>
                      <h3 className="rec-title">{detail?.title || item.title || 'Yêu cầu'}</h3>
                      {detail ? (
                        <>
                          <p className="rec-posting-meta">
                            Gia sư: {detail.tutorName || item.tutor.displayName} – Khối {gradeNames}
                            {detail.districts.length > 0
                              ? ` – ${detail.districts.map((district) => district.name).join(', ')}`
                              : ''}
                          </p>
                          <p className="rec-posting-description">
                            {detail.description || detail.note || 'Gia sư chưa bổ sung mô tả cho yêu cầu này.'}
                          </p>
                          <div className="rec-posting-details">
                            <span>
                              <small>Học phí dự kiến</small>
                              <strong>
                                {detail.expectedPrice === null
                                  ? 'Thỏa thuận'
                                  : `${formatCurrency(detail.expectedPrice)} VNĐ`}
                              </strong>
                            </span>
                            <span>
                              <small>Lịch mong muốn</small>
                              <strong>{tutorScheduleLabel(schedule, 'Lịch linh hoạt')}</strong>
                            </span>
                            <span>
                              <small>Hình thức</small>
                              <strong>{learningModeLabel(detail.teachingMode)}</strong>
                            </span>
                            <span>
                              <small>Địa điểm</small>
                              <strong>
                                {detail.teachingMode === 'ONLINE' ? 'Trực tuyến' : location || 'Chưa cung cấp'}
                              </strong>
                            </span>
                          </div>
                        </>
                      ) : (
                        <div className="rec-facts">
                          <span>
                            {item.expectedPrice ? `${formatCurrency(item.expectedPrice)} / buổi` : 'Học phí thoả thuận'}
                          </span>
                          <span>{item.teachingMode === 'ONLINE' ? 'Online' : 'Trực tiếp'}</span>
                          {item.districts.length > 0 && <span>{item.districts.slice(0, 3).join(', ')}</span>}
                        </div>
                      )}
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
                        <button className="student-button" type="button" onClick={() => void open(item)}>
                          Ứng tuyển ngay
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {!visible.length && (
                <div className="student-empty">
                  <h3>Chưa có yêu cầu nào khớp các tiêu chí này</h3>
                  <p>Thử nới khu vực, học phí hoặc lịch học.</p>
                </div>
              )}

              {!allLoaded && (
                <div className="rec-more">
                  <button
                    className="student-button secondary"
                    type="button"
                    disabled={isLoadingMore}
                    onClick={() => void loadMore()}
                  >
                    {isLoadingMore ? 'Đang tải…' : 'Xem thêm gia sư'}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      {active &&
        requestDetails[active.teachingRequestId] &&
        createPortal(
          <StudentApplicationForm
            application={activeApplication?.status === 'PENDING' ? activeApplication : undefined}
            initialValues={
              activeApplication
                ? undefined
                : {
                    gradeId:
                      requestDetails[active.teachingRequestId]!.grades.length === 1
                        ? requestDetails[active.teachingRequestId]!.grades[0].id
                        : '',
                    proposedPrice: requestDetails[active.teachingRequestId]!.expectedPrice ?? undefined,
                    learningMode: requestDetails[active.teachingRequestId]!.teachingMode,
                    preferredSchedule: requestDetails[active.teachingRequestId]!.preferredSchedule ?? ''
                  }
            }
            grades={requestDetails[active.teachingRequestId]!.grades}
            saving={savingApplication}
            error={error}
            title={activeApplication?.status === 'PENDING' ? 'Chỉnh sửa chi tiết ứng tuyển' : 'Ứng tuyển với gia sư'}
            submitLabel={activeApplication?.status === 'PENDING' ? 'Lưu thay đổi' : 'Gửi ứng tuyển'}
            onClose={() => {
              setActive(null);
              setError('');
            }}
            onSubmit={(values) => void apply(values)}
          />,
          document.body
        )}
    </div>
  );
}

function priceOf(min: number | string | null | undefined, max: number | string | null | undefined) {
  const low = min === '' || min === null || min === undefined ? null : Number(min);
  const high = max === '' || max === null || max === undefined ? null : Number(max);
  return low === null && high === null ? undefined : { min: low, max: high };
}

function formatAvailabilities(slots: TeachingRequest['availabilities']) {
  const weekdays = ['', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];
  return slots
    .map(
      (slot) =>
        `${weekdays[slot.dayOfWeek] || `Thứ ${slot.dayOfWeek}`}, ${slot.startTime.slice(0, 5)}–${slot.endTime.slice(0, 5)}`
    )
    .join('; ');
}
