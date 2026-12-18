import { ACTIVITY_LIST } from '../../config/activities';
import type { ActivityType } from '../../types/wayline';
import { ActivityIcon } from '../ui/ActivityIcon';

interface ActivitySelectorProps {
  selected: ActivityType;
  disabled?: boolean;
  onSelect: (activity: ActivityType) => void;
}

export function ActivitySelector({
  selected,
  disabled = false,
  onSelect,
}: ActivitySelectorProps) {
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
      {ACTIVITY_LIST.map((item) => {
        const isSelected = item.id === selected;
        return (
          <button
            key={item.id}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(item.id)}
            className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              isSelected
                ? 'bg-blue-600 text-white border-blue-500 shadow-sm shadow-blue-950/30'
                : 'bg-[var(--wayline-surface-muted)] text-[var(--wayline-text-muted)] border-[var(--wayline-border)] hover:text-[var(--wayline-text)]'
            }`}
          >
            <ActivityIcon activity={item.id} className="w-3.5 h-3.5" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
