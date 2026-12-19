import type { Availability } from '../../services/studentApi';
import { findOverlappingAvailabilityPair } from '../../utils/availability';
import { TimeSelect } from '../ui/TimeSelect';

interface Props {
  values: Availability[];
  onChange: (values: Availability[]) => void;
  title?: string;
}

export function StudentAvailabilityEditor({ values, onChange, title = 'Thời gian rảnh (không bắt buộc)' }: Props) {
  const slots = values.length ? values : [{ dayOfWeek: 0, startTime: '', endTime: '' }];
  const overlappingPair = findOverlappingAvailabilityPair(slots);
  const invalidTimeSlot = slots.findIndex((slot) =>
    Boolean(slot.startTime && slot.endTime && slot.endTime <= slot.startTime)
  );
  const update = (index: number, key: keyof Availability, value: string) => {
    const next = slots.map((slot) => ({ ...slot }));
    next[index] = { ...next[index], [key]: key === 'dayOfWeek' ? Number(value) : value };
    onChange(next);
  };
  const remove = (index: number) => onChange(slots.filter((_, currentIndex) => currentIndex !== index));

  return (
    <div className="student-field-full student-availability-editor">
      <span>{title}</span>
      <p className="student-muted">Thêm một hoặc nhiều khung giờ phù hợp, hoặc để trống mục này.</p>
      {slots.map((slot, index) => (
        <div className="student-availability-row" key={index}>
          <select
            aria-label={`Thứ trong tuần ${index + 1}`}
            value={slot.dayOfWeek || ''}
            onChange={(event) => update(index, 'dayOfWeek', event.target.value)}
          >
            <option value="">Chọn thứ</option>
            {['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'].map((day, dayIndex) => (
              <option key={day} value={dayIndex + 1}>
                {day}
              </option>
            ))}
          </select>
          <TimeSelect
            aria-label={`Giờ bắt đầu ${index + 1}`}
            value={slot.startTime}
            onChange={(event) => update(index, 'startTime', event.target.value)}
          />
          <TimeSelect
            aria-label={`Giờ kết thúc ${index + 1}`}
            value={slot.endTime}
            onChange={(event) => update(index, 'endTime', event.target.value)}
          />
          <button className="student-button secondary" type="button" onClick={() => remove(index)}>
            Xóa
          </button>
        </div>
      ))}
      {overlappingPair && (
        <p className="contract-schedule-time-warning" role="alert">
          Khung giờ {overlappingPair[0] + 1} và {overlappingPair[1] + 1} bị chồng lấn trong cùng một ngày. Vui lòng điều
          chỉnh trước khi lưu.
        </p>
      )}
      {invalidTimeSlot >= 0 && (
        <p className="contract-schedule-time-warning" role="alert">
          Khung giờ {invalidTimeSlot + 1}: giờ kết thúc phải sau giờ bắt đầu.
        </p>
      )}
      <button
        className="student-button availability-add-button"
        type="button"
        onClick={() => onChange([...slots, { dayOfWeek: 0, startTime: '', endTime: '' }])}
      >
        Thêm khung giờ
      </button>
    </div>
  );
}
