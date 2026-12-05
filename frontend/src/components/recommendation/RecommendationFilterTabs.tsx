import { useRef } from 'react';

const TABS = [
  { id: 'criteria', label: 'Lọc theo tiêu chí' },
  { id: 'description', label: 'Lọc theo mô tả' }
] as const;

export type RecommendationFilterTab = (typeof TABS)[number]['id'];

interface Props {
  id: string;
  label: string;
  value: RecommendationFilterTab;
  onChange: (value: RecommendationFilterTab) => void;
  hidden: boolean;
}

export function RecommendationFilterTabs({ id, label, value, onChange, hidden }: Props) {
  const buttons = useRef<Partial<Record<RecommendationFilterTab, HTMLButtonElement | null>>>({});

  return (
    <div className="student-filter-tabs rec-filter-tabs" role="tablist" aria-label={label} hidden={hidden}>
      {TABS.map(({ id: tab, label: text }) => (
        <button
          key={tab}
          ref={(button) => {
            buttons.current[tab] = button;
          }}
          id={`${id}-${tab}-tab`}
          type="button"
          role="tab"
          aria-selected={value === tab}
          aria-controls={`${id}-${tab}-panel`}
          tabIndex={value === tab ? 0 : -1}
          onClick={() => onChange(tab)}
          onKeyDown={(event) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const next =
              event.key === 'Home' || (event.key !== 'End' && tab === 'description') ? 'criteria' : 'description';
            onChange(next);
            buttons.current[next]?.focus();
          }}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
