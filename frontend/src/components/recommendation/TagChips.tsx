import { useEffect, useRef } from 'react';
import type { RecommendationTag } from '../../services/recommendationApi';

interface TagChipsProps {
  tags: RecommendationTag[];
  /** Codes of the chosen tags. */
  value: string[];
  onChange: (value: string[]) => void;
  emptyControlLabel?: string;
}

/** Keep multi-selection while showing the choices only when the field is opened. */
export function TagChips({ tags, value, onChange, emptyControlLabel }: TagChipsProps) {
  const dropdownRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const closeWhenClickedOutside = (event: PointerEvent) => {
      const dropdown = dropdownRef.current;
      if (dropdown?.open && !dropdown.contains(event.target as Node)) dropdown.open = false;
    };
    document.addEventListener('pointerdown', closeWhenClickedOutside);
    return () => document.removeEventListener('pointerdown', closeWhenClickedOutside);
  }, []);

  const placeholder = 'Chọn lựa chọn';
  if (!tags.length) {
    return emptyControlLabel ? (
      <select className="rec-tag-disabled" aria-label={emptyControlLabel} disabled>
        <option>{placeholder}</option>
      </select>
    ) : (
      <small className="rec-hint">Chưa có lựa chọn</small>
    );
  }
  const chosenNames = tags.filter((tag) => value.includes(tag.code)).map((tag) => tag.name);
  return (
    <details className="rec-tag-dropdown" ref={dropdownRef}>
      <summary>{chosenNames.length ? chosenNames.join(', ') : placeholder}</summary>
      <div className="rec-tag-options">
        {tags.map((tag) => (
          <label key={tag.code} title={tag.description ?? undefined}>
            <input
              type="checkbox"
              checked={value.includes(tag.code)}
              onChange={() =>
                onChange(value.includes(tag.code) ? value.filter((code) => code !== tag.code) : [...value, tag.code])
              }
            />
            {tag.name}
          </label>
        ))}
      </div>
    </details>
  );
}
