import type { Notification } from '../../../services/studentApi';

interface NotificationListProps {
  notifications?: Notification[];
  isLoading: boolean;
  error: string | null;
  onRead: (notification: Notification) => void;
}

export function NotificationList({ notifications, isLoading, error, onRead }: NotificationListProps) {
  if (isLoading) {
    return (
      <div className="student-empty">
        <h3>Đang tải thông báo…</h3>
      </div>
    );
  }

  if (error)
    return (
      <div className="student-error" role="alert">
        {error}
      </div>
    );

  if (!notifications?.length) {
    return (
      <div className="student-empty">
        <h3>Chưa có thông báo</h3>
        <p>Bạn đã xem hết thông báo.</p>
      </div>
    );
  }

  return (
    <div className="student-list">
      {notifications.map((item) => {
        const legacySupportAnswer = item.eventType === 'SUPPORT_REQUEST_ANSWERED' && item.title === 'Support request answered';
        const requestCode = item.content.match(/HT-[A-Z0-9-]+/)?.[0];
        const title = legacySupportAnswer ? 'Yêu cầu hỗ trợ đã được trả lời' : item.title;
        const content = legacySupportAnswer
          ? `Nhân viên đã trả lời yêu cầu${requestCode ? ` ${requestCode}` : ''}.`
          : item.content;
        return (
          <button
            className={`student-list-row ${item.isRead ? 'is-read' : 'is-unread'}`}
            style={{
              textAlign: 'left',
              border: item.isRead ? undefined : '1px solid #c7b4ff',
              cursor: 'pointer'
            }}
            key={item.id}
            type="button"
            onClick={() => onRead(item)}
          >
            <div>
              <h3>{title}</h3>
              <p>
                {content}
                <br />
                <span className="student-muted">{new Date(item.createdAt).toLocaleString('vi-VN')}</span>
              </p>
            </div>
            <span className={`student-status ${item.isRead ? 'completed' : 'unread'}`}>
              {item.isRead ? 'Đã đọc' : 'Chưa đọc'}
            </span>
          </button>
        );
      })}
    </div>
  );
}
