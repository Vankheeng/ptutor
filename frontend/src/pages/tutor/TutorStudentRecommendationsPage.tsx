import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
import { getProvinces } from '../../services/locationApi';
import {
  getRecommendationTags,
  getStudentPage,
  parseQuery,
  recordEvent,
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
import { getMyTeachingRequests, getTutorProfile } from '../../services/tutorApi';
import type { Grade, Subject, TeachingRequest } from '../../types/api';
import { formatCurrency } from '../../utils/formatters';
import { TutorStudentSearchPage } from './TutorStudentSearchPage';
import type { TutorStudentFilters } from './components/TutorStudentSearchFilters';
import { MultiSelectDropdown } from '../common-user/components/MultiSelectDropdown';
import { initialTutorStudentFilters } from './tutorStudentFilterDefaults';

const PAGE_SIZE = 20;
const NEEDS_INPUT: Record<string, string> = { subjectId: 'môn dạy', gradeIds: 'lớp' };

/** Shared tutor search: ordinary request list and ranked student recommendations. */
export function TutorStudentRecommendationsPage() {
  const navigate = useNavigate();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [segmentTags, setSegmentTags] = useState<RecommendationTag[]>([]);
  const [myPostings, setMyPostings] = useState<TeachingRequest[]>([]);

  const [filters, setFilters] = useState<StudentSearchFilters>({});
  const [activeSmartFilters, setActiveSmartFilters] = useState<StudentSearchFilters>({});
  const [keyword, setKeyword] = useState('');
  const [budget, setBudget] = useState({ min: '', max: '' });
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [filterTab, setFilterTab] = useState<RecommendationFilterTab>('criteria');
  const filterTabsId = useId();
  const [appliedRegularFilters, setAppliedRegularFilters] = useState<TutorStudentFilters>(initialTutorStudentFilters);
  const [regularSearchVersion, setRegularSearchVersion] = useState(0);
  const [resultsMode, setResultsMode] = useState<'regular' | 'smart'>('regular');
  const [usePostingId, setUsePostingId] = useState('');
  const [sentence, setSentence] = useState('');
  const [fromSentence, setFromSentence] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState<string[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);

  const [result, setResult] = useState<StudentRecommendationResponse | null>(null);
  const [items, setItems] = useState<StudentRecommendationItem[]>([]);
  const [pagesLoaded, setPagesLoaded] = useState(0);
  const [allLoaded, setAllLoaded] = useState(false);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [hasNewSignal, setHasNewSignal] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [notVerified, setNotVerified] = useState(false);
  const [error, setError] = useState('');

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
      setResultsMode('smart');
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
        setDismissed(new Set());
        setFavorites(new Set());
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

  const runRegular = async () => {
    const slots = filters.availabilities ?? [];
    if (hasInvalidSlot(slots)) {
      setError('Khung giờ chưa hợp lệ: giờ kết thúc phải sau giờ bắt đầu.');
      return;
    }
    setIsFiltering(true);
    setError('');
    try {
      const area = filters.learningMode === 'ONLINE' ? undefined : filters.area;
      let provinceName = '';
      let districtIds = area?.scope === 'DISTRICTS' ? area.districtIds : undefined;
      if (area?.scope === 'PROVINCE' && area.provinceId) {
        const province = (await getProvinces()).find(({ id }) => id === area.provinceId);
        if (!province) {
          setError('Không tìm thấy tỉnh/thành đã chọn.');
          return;
        }
        provinceName = province.name;
      } else if (area?.scope === null) {
        const districtId = (await getTutorProfile()).address?.districtId;
        if (districtId) districtIds = [districtId];
      }
      setAppliedRegularFilters({
        ...initialTutorStudentFilters,
        search: keyword,
        subjectId: filters.subjectId ?? '',
        gradeIds: filters.gradeIds,
        learningMode: !filters.learningMode || filters.learningMode === 'ANY' ? 'ALL' : filters.learningMode,
        provinceName,
        districtIds,
        minBudget: budget.min,
        maxBudget: budget.max,
        scheduleSlots: slots.map((slot) => ({ ...slot, dayOfWeek: String(slot.dayOfWeek) }))
      });
      setRegularSearchVersion((version) => version + 1);
      setResultsMode('regular');
    } catch (caught) {
      setError(errorMessage(caught, 'Không tải được khu vực tìm kiếm. Vui lòng thử lại.'));
    } finally {
      setIsFiltering(false);
    }
  };

  const clearAll = () => {
    setKeyword('');
    setBudget({ min: '', max: '' });
    setAppliedRegularFilters(initialTutorStudentFilters);
    setRegularSearchVersion((version) => version + 1);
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
    setResultsMode('regular');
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

  const favorite = (item: StudentRecommendationItem) => {
    if (favorites.has(item.studyingRequestId)) return;
    setFavorites((previous) => new Set(previous).add(item.studyingRequestId));
    send(item, 'FAVORITED');
  };

  const dismiss = (item: StudentRecommendationItem) => {
    setDismissed((previous) => new Set(previous).add(item.studyingRequestId));
    send(item, 'DISMISSED');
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

  const visible = useMemo(() => items.filter((item) => !dismissed.has(item.studyingRequestId)), [items, dismissed]);
  const mark = (key: string) => (fromSentence.has(key) ? <em className="rec-from-sentence">từ câu của bạn</em> : null);
  const isOnline = filters.learningMode === 'ONLINE';
  const isDescriptionSearch = showAdvanced && filterTab === 'description';
  const busy = isParsing || isSearching || isFiltering;
  const slots = filters.availabilities ?? [];
  const activeAdvancedCount = [
    keyword.trim(),
    usePostingId,
    budget.min,
    budget.max,
    filters.targetSegmentCodes?.length,
    slots.length
  ].filter(Boolean).length;

  return (
    <section className="tutor-student-recommendations rec-search-form">
      <div className="tutor-page-heading">
        <div>
          <h1>Tìm yêu cầu học viên</h1>
        </div>
      </div>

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
          {myPostings.length > 0 && (
            <label className="rec-field rec-saved-request">
              <span>
                Yêu cầu của tôi <small className="rec-hint">(Ô để trống sẽ được điền từ yêu cầu này)</small>
              </span>
              <select value={usePostingId} onChange={(event) => setUsePostingId(event.target.value)}>
                <option value="">Không dùng</option>
                {myPostings.map((posting) => (
                  <option key={posting.id} value={posting.id}>
                    {posting.title || posting.subjectName || 'Yêu cầu dạy'}
                  </option>
                ))}
              </select>
            </label>
          )}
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
          <label className="rec-field rec-topic">
            <span>Từ khóa</span>
            <input
              type="search"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Tìm theo tên, môn học hoặc lớp"
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                if (!busy) void runRegular();
              }}
            />
          </label>
          <div className="rec-field rec-topic">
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
      {error && (
        <div className="tutor-error" role="alert">
          {error}
        </div>
      )}
      <div className="tutor-student-saved-searches">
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
          canSave={Boolean(resultsMode === 'smart' && result && result.needsInput.length === 0)}
          onRun={runSaved}
          variant="tutor"
        />
      </div>
      {resultsMode === 'regular' ? (
        <TutorStudentSearchPage
          key={regularSearchVersion}
          embedded
          appliedFilters={appliedRegularFilters}
          hasSearched={regularSearchVersion > 0}
        />
      ) : (
        <section className="rec-results" aria-live="polite">
          <div className="rec-toolbar">
            <strong>
              {result && result.needsInput.length === 0
                ? `Gợi ý thông minh – ${result.totalElements} yêu cầu phù hợp`
                : 'Gợi ý thông minh'}
            </strong>
          </div>
          {notVerified && (
            <div className="tutor-empty">
              <h3>Hồ sơ của bạn chưa được duyệt</h3>
              <p>Gợi ý học viên mở khi hồ sơ gia sư đã được xác minh.</p>
              <Link className="tutor-button" to="/tutor/profile">
                Xem hồ sơ
              </Link>
            </div>
          )}

          {isSearching && <div className="tutor-empty">Đang tìm học viên phù hợp…</div>}

          {!result && !isSearching && !notVerified && !error && (
            <div className="tutor-empty">
              <h3>Chọn môn và lớp rồi bấm “Gợi ý thông minh”</h3>
            </div>
          )}

          {result && result.needsInput.length > 0 && (
            <div className="tutor-empty">
              <h3>Cần thêm {result.needsInput.map((field) => NEEDS_INPUT[field] ?? field).join(' và ')}</h3>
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
                {visible.map((item) => (
                  <article
                    className={item.isExploration ? 'tutor-panel rec-card exploration' : 'tutor-panel rec-card'}
                    key={item.studyingRequestId}
                  >
                    <div className="rec-card-head">
                      <span className="rec-avatar">HS</span>
                      <div>
                        <h3>{item.student.displayName}</h3>
                        <small>{item.student.district ?? (item.learningMode === 'ONLINE' ? 'Học online' : '')}</small>
                      </div>
                      <span className="rec-score" title="Điểm phù hợp do hệ thống tính, từ 0 đến 100">
                        {Math.round(item.score * 100)}
                        <small>điểm phù hợp</small>
                      </span>
                    </div>
                    <button className="rec-title rec-title-button" type="button" onClick={() => open(item)}>
                      {item.title || 'Yêu cầu tìm gia sư'}
                    </button>
                    {item.learningGoals && <p className="rec-hint">{item.learningGoals}</p>}
                    <div className="rec-facts">
                      <span>{priceText(item.priceRange)}</span>
                      <span>{item.learningMode === 'ONLINE' ? 'Online' : 'Trực tiếp'}</span>
                      {item.isExploration && <span className="rec-badge">Gợi ý mới</span>}
                    </div>
                    {item.reasons.length > 0 && (
                      <ul className="rec-reasons">
                        {item.reasons.map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    )}
                    {item.caution && <p className="rec-caution">{item.caution}</p>}
                    <div className="rec-card-actions">
                      <button className="rec-link" type="button" onClick={() => open(item)}>
                        Xem chi tiết yêu cầu
                      </button>
                      <button className="rec-link" type="button" onClick={() => dismiss(item)}>
                        Không quan tâm
                      </button>
                      <button
                        className={favorites.has(item.studyingRequestId) ? 'rec-link active' : 'rec-link'}
                        type="button"
                        aria-pressed={favorites.has(item.studyingRequestId)}
                        onClick={() => favorite(item)}
                      >
                        {favorites.has(item.studyingRequestId) ? '♥ Đã lưu' : '♡ Lưu học viên'}
                      </button>
                      <button className="tutor-button" type="button" onClick={() => open(item)}>
                        Xem và gửi đề nghị
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              {!visible.length && (
                <div className="tutor-empty">
                  <h3>Chưa có yêu cầu nào khớp các tiêu chí này</h3>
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
      )}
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
