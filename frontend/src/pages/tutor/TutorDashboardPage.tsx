import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  DashboardBook,
  StateNotice,
  Stat,
  WeeklyChart,
  type DashboardState
} from '../../components/common-user/DashboardOverviewParts';
import type { Contract } from '../../services/studentApi';
import { dashboardProgress, dashboardWeeks, dashboardWindow, isUpcoming } from '../student/studentDashboardData';
import { useTutorDashboard } from '../../hooks/useTutorWorkspace';
import { useAuth } from '../../auth/useAuth';
import { setTutorLessonStatus, updateTutorLesson, type TutorLesson } from '../../services/tutorApi';
import '../common-user/lesson-calendar.css';
import '../student/student-dashboard.css';
import { TutorLessonCancellationDialog } from '../../components/tutor/TutorLessonCancellationDialog';
import { TimeSelect } from '../../components/ui/TimeSelect';

export function TutorDashboardPage() {
  const { user } = useAuth();
  const [lessonRevision, setLessonRevision] = useState(0);
  const dashboardQuery = useTutorDashboard(lessonRevision);
  const contracts = dashboardQuery.contracts.data ?? [];
  const [selectedLesson, setSelectedLesson] = useState<TutorLesson | null>(null);
  const [editingLesson, setEditingLesson] = useState(false);
  const [lessonBusy, setLessonBusy] = useState(false);
  const [lessonActionError, setLessonActionError] = useState('');
  const [cancellationLesson, setCancellationLesson] = useState<TutorLesson | null>(null);
  const selectedContract = contracts.find((contract) => contract.id === selectedLesson?.contractId);
  const closeLessonModal = () => {
    setSelectedLesson(null);
    setEditingLesson(false);
    setLessonActionError('');
  };
  const markLessonTaught = async () => {
    if (!selectedLesson) return;
    if (!selectedLesson.tuitionPaid) {
      setLessonActionError('Buổi học đang chờ thanh toán, chưa thể đánh dấu đã dạy.');
      return;
    }
    setLessonBusy(true);
    setLessonActionError('');
    try {
      await setTutorLessonStatus(selectedLesson.id, 'PENDING_CONFIRMATION');
      closeLessonModal();
      setLessonRevision((value) => value + 1);
    } catch (error) {
      setLessonActionError(error instanceof Error ? error.message : 'Không thể cập nhật trạng thái buổi học.');
    } finally {
      setLessonBusy(false);
    }
  };
  const cancelLesson = async () => {
    if (!selectedLesson) return;
    setLessonBusy(true);
    setLessonActionError('');
    try {
      await setTutorLessonStatus(selectedLesson.id, 'CANCELLED');
      closeLessonModal();
      setLessonRevision((value) => value + 1);
    } catch (error) {
      setLessonActionError(error instanceof Error ? error.message : 'Không thể hủy buổi học.');
    } finally {
      setLessonBusy(false);
    }
  };
  const saveLessonSchedule = async (form: FormData) => {
    if (!selectedLesson) return;
    setLessonBusy(true);
    setLessonActionError('');
    try {
      await updateTutorLesson(selectedLesson.id, {
        title: String(form.get('title')),
        date: String(form.get('date')),
        startTime: String(form.get('startTime')),
        endTime: String(form.get('endTime')),
        note: String(form.get('note') ?? '')
      });
      closeLessonModal();
      setLessonRevision((value) => value + 1);
    } catch (error) {
      setLessonActionError(error instanceof Error ? error.message : 'Không thể lưu lịch dạy.');
    } finally {
      setLessonBusy(false);
    }
  };
  return (
    <>
      <TutorDashboardOverview
        dashboard={dashboardQuery}
        viewerId={user?.userId}
        name={[user?.profile?.firstName, user?.profile?.lastName]
          .map((part) => part?.trim())
          .filter(Boolean)
          .join(' ')}
        onOpenLesson={setSelectedLesson}
      />
      {selectedLesson && (
        <div className="lc-overlay" role="presentation" onClick={closeLessonModal}>
          <section
            className="lc-lesson-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dashboard-lesson-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <small>BUỔI DẠY · {lessonStatusLabel(selectedLesson.status, selectedLesson.tuitionPaid)}</small>
                <h2 id="dashboard-lesson-title">{selectedLesson.title}</h2>
              </div>
              <button type="button" aria-label="Đóng" onClick={closeLessonModal}>
                ×
              </button>
            </header>
            {editingLesson ? (
              <form
                className="lc-edit-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveLessonSchedule(new FormData(event.currentTarget));
                }}
              >
                <label>
                  Tiêu đề buổi học
                  <input name="title" required defaultValue={selectedLesson.title} />
                </label>
                <label>
                  Ngày học
                  <input name="date" type="date" required defaultValue={selectedLesson.date} />
                </label>
                <div className="lc-time-fields">
                  <label>
                    Bắt đầu
                    <TimeSelect name="startTime" required defaultValue={selectedLesson.startTime.slice(0, 5)} />
                  </label>
                  <label>
                    Kết thúc
                    <TimeSelect name="endTime" required defaultValue={selectedLesson.endTime.slice(0, 5)} />
                  </label>
                </div>
                <label>
                  Ghi chú
                  <input name="note" defaultValue={selectedLesson.note ?? ''} />
                </label>
                {lessonActionError && (
                  <p className="lc-error" role="alert">
                    {lessonActionError}
                  </p>
                )}
                <div className="lc-modal-actions">
                  <button className="lc-primary" type="submit" disabled={lessonBusy}>
                    {lessonBusy ? 'Đang lưu…' : 'Lưu lịch'}
                  </button>
                  <button
                    type="button"
                    disabled={lessonBusy}
                    onClick={() => {
                      setLessonActionError('');
                      setEditingLesson(false);
                    }}
                  >
                    Hủy
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="lc-lesson-facts">
                  <p>
                    <span>Hợp đồng</span>
                    <strong>{selectedContract?.subjectName || 'Hợp đồng'}</strong>
                  </p>
                  <p>
                    <span>Học viên</span>
                    <strong>
                      {[selectedContract?.studentFirstName, selectedContract?.studentLastName]
                        .filter(Boolean)
                        .join(' ') || 'Học viên'}
                    </strong>
                  </p>
                  <p>
                    <span>Ngày học</span>
                    <strong>
                      {new Intl.DateTimeFormat('vi-VN', {
                        weekday: 'long',
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric'
                      }).format(new Date(`${selectedLesson.date}T00:00:00`))}
                    </strong>
                  </p>
                  <p>
                    <span>Thời gian</span>
                    <strong>
                      {selectedLesson.startTime.slice(0, 5)} – {selectedLesson.endTime.slice(0, 5)}
                    </strong>
                  </p>
                  <p>
                    <span>Trạng thái</span>
                    <strong>{lessonStatusLabel(selectedLesson.status, selectedLesson.tuitionPaid)}</strong>
                  </p>
                  {selectedLesson.teachingMode === 'OFFLINE' && selectedContract?.studentDetailAddress && (
                    <p>
                      <span>Địa chỉ</span>
                      <strong>{selectedContract.studentDetailAddress}</strong>
                    </p>
                  )}
                  {selectedLesson.note && (
                    <p>
                      <span>Ghi chú</span>
                      <strong>{selectedLesson.note}</strong>
                    </p>
                  )}
                </div>
                {lessonActionError && (
                  <p className="lc-error" role="alert">
                    {lessonActionError}
                  </p>
                )}
                <div className="lc-modal-actions">
                  <Link className="lc-action-link" to={`/tutor/sections/contracts/${selectedLesson.contractId}`}>
                    Xem hợp đồng
                  </Link>
                  {selectedLesson.status === 'SCHEDULED' && selectedLesson.tuitionPaid && (
                    <>
                      <button
                        className="lc-primary"
                        type="button"
                        disabled={lessonBusy}
                        onClick={() => void markLessonTaught()}
                      >
                        {lessonBusy ? 'Đang xử lý…' : 'Đánh dấu đã dạy'}
                      </button>
                      <button type="button" disabled={lessonBusy} onClick={() => setEditingLesson(true)}>
                        Sửa lịch
                      </button>
                      <button
                        className="lc-danger-button"
                        type="button"
                        disabled={lessonBusy}
                        onClick={() => {
                          setCancellationLesson(selectedLesson);
                          setSelectedLesson(null);
                        }}
                      >
                        Hủy buổi học
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      )}
      {cancellationLesson && (
        <TutorLessonCancellationDialog
          busy={lessonBusy}
          lesson={cancellationLesson}
          onClose={() => {
            setCancellationLesson(null);
            setSelectedLesson(cancellationLesson);
          }}
          onEdit={() => {
            setCancellationLesson(null);
            setSelectedLesson(cancellationLesson);
            setEditingLesson(true);
          }}
          onRefund={() => void cancelLesson().then(() => setCancellationLesson(null))}
        />
      )}
    </>
  );
}

const weekOptions = [4, 8, 12] as const;

function dashboardState(loaded: boolean, failed: boolean): DashboardState {
  return failed ? 'error' : loaded ? 'ready' : 'loading';
}

function tutorContractLabel(contract: Contract) {
  return [contract.subjectName, contract.gradeName].filter(Boolean).join(' · ') || 'Hợp đồng giảng dạy';
}

function studentLabel(contract: Contract) {
  const name = [contract.studentFirstName, contract.studentLastName].filter(Boolean).join(' ');
  return name ? `Học viên ${name}` : 'Chưa có thông tin học viên';
}

function TutorDashboardOverview({
  dashboard,
  viewerId,
  name,
  onOpenLesson
}: {
  dashboard: ReturnType<typeof useTutorDashboard>;
  viewerId?: string;
  name: string;
  onOpenLesson: (lesson: TutorLesson) => void;
}) {
  const [weekCount, setWeekCount] = useState<(typeof weekOptions)[number]>(4);
  const contracts = dashboard.contracts.data ?? [];
  const activeContracts = contracts.filter((contract) => contract.status === 'ACTIVE');
  const waitingToSign = viewerId
    ? contracts.filter(
        (contract) =>
          contract.status === 'PENDING' && !!contract.createdByUserId && contract.createdByUserId !== viewerId
      )
    : [];
  const lessons = dashboard.lessons.data?.entries ?? [];
  const activeLessons = lessons.filter(({ contract }) => contract.status === 'ACTIVE');
  const contractState = dashboardState(dashboard.contracts.data !== null, Boolean(dashboard.contracts.error));
  const lessonError = Boolean(dashboard.contracts.error || dashboard.lessons.error);
  const activeLessonState = dashboardState(
    dashboard.lessons.data !== null,
    lessonError || activeContracts.some((contract) => dashboard.lessons.data?.failedContractIds.has(contract.id))
  );
  const chartState = dashboardState(
    dashboard.lessons.data !== null,
    lessonError || Boolean(dashboard.lessons.data?.failedContractIds.size)
  );

  const now = new Date();
  const { endExclusive } = dashboardWindow(now);
  const startOrder = (left: TutorLesson, right: TutorLesson) =>
    `${left.date}T${left.startTime}`.localeCompare(`${right.date}T${right.startTime}`);
  const upcoming = activeLessons
    .filter(({ item }) => item.status === 'SCHEDULED' && isUpcoming(item, now, endExclusive))
    .sort((left, right) => startOrder(left.item, right.item));
  const awaitingReport = activeLessons
    .filter(
      ({ item }) => item.status === 'SCHEDULED' && item.tuitionPaid && new Date(`${item.date}T${item.endTime}`) <= now
    )
    .sort((left, right) => startOrder(left.item, right.item));
  const tasksState = activeLessonState === 'ready' ? contractState : activeLessonState;
  const weeks = dashboardWeeks(
    lessons.map(({ item }) => item),
    now,
    weekCount
  );

  return (
    <div className="tutor-teaching-dashboard">
      <section className="sld-banner">
        <div>
          <span>GÓC GIẢNG DẠY CỦA BẠN</span>
          <h1>Chào mừng trở lại{name ? `, ${name}` : ''}!</h1>
        </div>
        <DashboardBook />
      </section>

      <section className="sld-panel sld-stats" aria-label="Chỉ số giảng dạy">
        <Stat label="Hợp đồng đang dạy" value={activeContracts.length} state={contractState} icon="contract" />
        <Stat label="Buổi dạy trong 7 ngày tới" value={upcoming.length} state={activeLessonState} icon="calendar" />
        <Stat label="Buổi chờ đánh dấu đã dạy" value={awaitingReport.length} state={activeLessonState} icon="history" />
        <Stat label="Hợp đồng chờ bạn ký" value={waitingToSign.length} state={contractState} icon="edit" />
      </section>

      <section className="sld-panel sld-chart-panel" aria-labelledby="tld-chart-heading">
        <header className="sld-heading">
          <h2 id="tld-chart-heading">Buổi đã dạy theo tuần</h2>
          <div className="sld-week-picker" role="group" aria-label="Khoảng thời gian biểu đồ">
            {weekOptions.map((count) => (
              <button key={count} type="button" aria-pressed={count === weekCount} onClick={() => setWeekCount(count)}>
                {count} tuần
              </button>
            ))}
          </div>
        </header>
        {chartState === 'ready' ? (
          <WeeklyChart weeks={weeks} label="Buổi đã dạy theo tuần" />
        ) : (
          <StateNotice state={chartState} />
        )}
      </section>

      <div className="sld-work">
        <section className="sld-panel" aria-labelledby="tld-tasks-heading">
          <header className="sld-heading">
            <h2 id="tld-tasks-heading">Cần xử lý</h2>
          </header>
          {(awaitingReport.length > 0 || waitingToSign.length > 0) && (
            <ul className="sld-list">
              {awaitingReport.map(({ contract, item }) => (
                <li key={item.id}>
                  <div className="sld-row-text">
                    <strong>{item.title || tutorContractLabel(contract)}</strong>
                    <small>Chờ đánh dấu đã dạy · {item.date.slice(5).split('-').reverse().join('/')}</small>
                  </div>
                  <button className="sld-link" type="button" aria-haspopup="dialog" onClick={() => onOpenLesson(item)}>
                    Xem buổi dạy →
                  </button>
                </li>
              ))}
              {waitingToSign.map((contract) => (
                <li key={contract.id}>
                  <div className="sld-row-text">
                    <strong>{tutorContractLabel(contract)}</strong>
                    <small>Chờ bạn ký · {studentLabel(contract)}</small>
                  </div>
                  <Link className="sld-link" to={`/tutor/sections/contracts/${contract.id}`}>
                    Xem hợp đồng →
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {(tasksState !== 'ready' || (!awaitingReport.length && !waitingToSign.length)) && (
            <StateNotice state={tasksState} empty="Không có việc cần xử lý." />
          )}
        </section>

        <section className="sld-panel" aria-labelledby="tld-upcoming-heading">
          <header className="sld-heading">
            <h2 id="tld-upcoming-heading">Lịch dạy sắp tới</h2>
            <Link className="sld-link" to="/tutor/sections/calendar">
              Xem lịch dạy →
            </Link>
          </header>
          {activeLessonState !== 'ready' || !upcoming.length ? (
            <StateNotice state={activeLessonState} empty="Chưa có buổi dạy sắp tới." />
          ) : (
            <ul className="sld-list sld-upcoming">
              {upcoming.slice(0, 3).map(({ contract, item }, index) => (
                <li key={item.id}>
                  <time className={`sld-date ${index === 0 ? 'is-next' : ''}`} dateTime={item.date}>
                    <strong>{item.date.slice(8, 10)}</strong>
                    <small>THG {item.date.slice(5, 7)}</small>
                  </time>
                  <div className="sld-row-text">
                    <button
                      className="sld-link"
                      type="button"
                      aria-haspopup="dialog"
                      onClick={() => onOpenLesson(item)}
                    >
                      {item.title || tutorContractLabel(contract)}
                    </button>
                    <small>{studentLabel(contract)}</small>
                  </div>
                  <strong className="sld-hours">
                    {item.startTime.slice(0, 5)}–{item.endTime.slice(0, 5)}
                  </strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="sld-panel" aria-labelledby="tld-progress-heading">
        <header className="sld-heading">
          <h2 id="tld-progress-heading">Tiến độ từng hợp đồng</h2>
          <Link className="sld-link" to="/tutor/sections/contracts">
            Xem tất cả hợp đồng →
          </Link>
        </header>
        {contractState !== 'ready' || !activeContracts.length ? (
          <StateNotice state={contractState} empty="Chưa có hợp đồng đang dạy." />
        ) : (
          <ul className="sld-list sld-progress">
            {activeContracts.map((contract) => {
              const state = dashboardState(
                dashboard.lessons.data !== null,
                lessonError || Boolean(dashboard.lessons.data?.failedContractIds.has(contract.id))
              );
              const progress = dashboardProgress(
                lessons.filter((entry) => entry.contract.id === contract.id).map(({ item }) => item),
                contract.totalLessons
              );
              return (
                <li key={contract.id}>
                  <div className="sld-row-text">
                    <Link to={`/tutor/sections/contracts/${contract.id}`}>{tutorContractLabel(contract)}</Link>
                    <small>{studentLabel(contract)}</small>
                  </div>
                  {state !== 'ready' ? (
                    <StateNotice state={state} />
                  ) : (
                    <>
                      {progress.percentage === null ? (
                        <small>Chưa có số buổi dự kiến</small>
                      ) : (
                        <progress
                          max={100}
                          value={progress.percentage}
                          aria-label={`Tiến độ ${tutorContractLabel(contract)}`}
                        />
                      )}
                      <strong>
                        {progress.percentage === null
                          ? `${progress.studied} buổi đã dạy`
                          : `${progress.studied}/${contract.totalLessons} buổi`}
                      </strong>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function lessonStatusLabel(status: TutorLesson['status'], tuitionPaid?: boolean) {
  if (status === 'SCHEDULED' && !tuitionPaid) return 'Chờ thanh toán';
  return (
    {
      SCHEDULED: 'Đã lên lịch',
      PENDING_CONFIRMATION: 'Chờ xác nhận',
      CONFIRMED: 'Đã xác nhận',
      COMPLETED: 'Đã hoàn tất',
      CANCELLED: 'Đã hủy'
    }[status] ?? status
  );
}
