import { useId, useRef, useState } from 'react';
import type { EvidenceInput } from '../../services/refundApi';
import { uploadTutorRefundEvidence } from '../../services/refundApi';
import { evidenceName, guessFileType, refundErrorMessage } from './refundFormat';

interface Props {
  value: EvidenceInput[];
  onChange: (value: EvidenceInput[]) => void;
  max?: number;
  label?: string;
  addLabel?: string;
  studentStyle?: boolean;
}

export function RefundEvidenceField({
  value,
  onChange,
  max = 5,
  label = 'Minh chứng',
  addLabel = 'Thêm',
  studentStyle = false
}: Props) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const selected = Array.from(files).slice(0, Math.max(0, max - value.length));
    if (selected.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      const uploaded: EvidenceInput[] = [];
      for (const file of selected) {
        const result = await uploadTutorRefundEvidence(file);
        uploaded.push({ fileUrl: result.fileUrl, fileType: result.fileType });
      }
      onChange([...value, ...uploaded]);
    } catch (caught) {
      setError(refundErrorMessage(caught));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const add = () => {
    const trimmed = url.trim();
    if (!/^https?:\/\/\S+$/i.test(trimmed)) {
      setError('Nhập đường dẫn bắt đầu bằng http:// hoặc https://');
      return;
    }
    onChange([...value, { fileUrl: trimmed, fileType: guessFileType(trimmed) }]);
    setUrl('');
    setError(null);
  };

  return (
    <div className={`rf-field${studentStyle ? ' student-refund-upload-field' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {value.length > 0 && (
        <ul className="rf-files">
          {value.map((item, index) => (
            <li key={`${item.fileUrl}-${index}`}>
              <a href={item.fileUrl} target="_blank" rel="noreferrer">
                {evidenceName(item)}
              </a>
              <button
                type="button"
                aria-label={`Xoá ${evidenceName(item)}`}
                onClick={() => onChange(value.filter((_, position) => position !== index))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {value.length < max && (
        <div className="rf-inline student-refund-file-picker">
          <input
            ref={inputRef}
            className="student-refund-file-input"
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp,.mp4,.webm,.txt,.doc,.docx"
            multiple
            disabled={uploading}
            onChange={(event) => void upload(event.target.files)}
          />
          <button
            className="rf-button secondary"
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
          >
            {studentStyle ? '＋ ' : ''}
            {uploading ? 'Đang tải lên…' : studentStyle ? 'Thêm minh chứng' : 'Thêm tệp minh chứng'}
          </button>
          {!studentStyle && (
            <>
              <input
                id={id}
                type="url"
                value={url}
                placeholder="Đường dẫn ảnh, video hoặc tài liệu"
                aria-invalid={Boolean(error)}
                onChange={(event) => setUrl(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    add();
                  }
                }}
              />
              <button className="rf-button secondary" type="button" disabled={uploading} onClick={add}>
                {addLabel}
              </button>
            </>
          )}
        </div>
      )}
      {error && <span className="rf-error">{error}</span>}
    </div>
  );
}

export function RefundEvidenceList({ items }: { items: { id: string; fileUrl: string; fileType: string }[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="rf-files">
      {items.map((item) => (
        <li key={item.id}>
          <a href={item.fileUrl} target="_blank" rel="noreferrer">
            {evidenceName(item)}
          </a>
        </li>
      ))}
    </ul>
  );
}
