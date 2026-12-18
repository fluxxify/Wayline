import { useState, type FormEvent } from 'react';
import { Flag, MapPin, Save, Trash2 } from 'lucide-react';
import { ACTIVITY_MAP } from '../../config/activities';
import type { FinishedJourneyDraft } from '../../hooks/useTracking';
import {
  formatCoordinates,
  formatDistance,
  formatDurationHms,
} from '../../services/distance';
import type { DistanceUnit } from '../../types/wayline';
import { Button } from '../ui/DesignSystem';

interface SaveJourneyModalProps {
  draft: FinishedJourneyDraft;
  unit: DistanceUnit;
  onSave: (meta: {
    startLocationName: string;
    endLocationName: string;
    notes: string;
  }) => Promise<void>;
  onDiscard: () => void;
  onCancelModal: () => void;
}

export function SaveJourneyModal({
  draft,
  unit,
  onSave,
  onDiscard,
  onCancelModal,
}: SaveJourneyModalProps) {
  const activity = ACTIVITY_MAP[draft.activity];
  const firstPt = draft.points[0] ?? null;
  const lastPt = draft.points[draft.points.length - 1] ?? null;

  const [startLocationName, setStartLocationName] = useState(
    firstPt ? formatCoordinates(firstPt.latitude, firstPt.longitude) : 'Starting Point'
  );
  const [endLocationName, setEndLocationName] = useState(
    lastPt ? formatCoordinates(lastPt.latitude, lastPt.longitude) : 'Destination'
  );
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        startLocationName,
        endLocationName,
        notes,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-[var(--wayline-border)] bg-[var(--wayline-surface)] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-blue-400">
              Finish Journey · {activity.label}
            </span>
            <h2 className="text-lg font-bold text-[var(--wayline-text)] mt-0.5">
              Save Recorded Route
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancelModal}
            className="text-xs text-[var(--wayline-text-muted)] hover:text-[var(--wayline-text)] cursor-pointer"
          >
            Back
          </button>
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-3 gap-2.5 mt-4">
          <div className="rounded-xl bg-[var(--wayline-surface-muted)] p-3 border border-[var(--wayline-border)]">
            <div className="text-[11px] text-[var(--wayline-text-muted)]">Distance</div>
            <div className="text-base font-extrabold text-[var(--wayline-text)] tabular-nums mt-0.5">
              {formatDistance(draft.distanceMeters, unit)}
            </div>
          </div>
          <div className="rounded-xl bg-[var(--wayline-surface-muted)] p-3 border border-[var(--wayline-border)]">
            <div className="text-[11px] text-[var(--wayline-text-muted)]">Active Time</div>
            <div className="text-base font-extrabold text-[var(--wayline-text)] font-mono tabular-nums mt-0.5">
              {formatDurationHms(draft.activeDurationSeconds)}
            </div>
          </div>
          <div className="rounded-xl bg-[var(--wayline-surface-muted)] p-3 border border-[var(--wayline-border)]">
            <div className="text-[11px] text-[var(--wayline-text-muted)]">GPS Points</div>
            <div className="text-base font-extrabold text-[var(--wayline-text)] tabular-nums mt-0.5">
              {draft.points.length}
            </div>
          </div>
        </div>

        {draft.points.length === 0 && (
          <p className="mt-3 text-xs text-amber-400 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2">
            No valid GPS points were accepted during this session. You can still save the duration
            log or discard this session.
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--wayline-text-muted)] mb-1">
              <MapPin className="w-3.5 h-3.5 text-emerald-400" />
              Starting Location Name
            </label>
            <input
              type="text"
              value={startLocationName}
              onChange={(e) => setStartLocationName(e.target.value)}
              placeholder="e.g., Home, Makati CBD"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--wayline-surface-muted)] border border-[var(--wayline-border)] text-sm text-[var(--wayline-text)] focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--wayline-text-muted)] mb-1">
              <Flag className="w-3.5 h-3.5 text-blue-400" />
              Destination Name
            </label>
            <input
              type="text"
              value={endLocationName}
              onChange={(e) => setEndLocationName(e.target.value)}
              placeholder="e.g., Office, Tagaytay"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--wayline-surface-muted)] border border-[var(--wayline-border)] text-sm text-[var(--wayline-text)] focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--wayline-text-muted)] mb-1">
              Journey Notes (optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Road conditions, stops, or trip remarks..."
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--wayline-surface-muted)] border border-[var(--wayline-border)] text-sm text-[var(--wayline-text)] focus:outline-none focus:border-blue-500 resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-between gap-3">
            <Button type="button" variant="ghost" size="sm" onClick={onDiscard}>
              <Trash2 className="w-3.5 h-3.5 text-rose-400" />
              <span className="text-rose-400">Discard</span>
            </Button>

            <Button type="submit" variant="primary" disabled={saving}>
              <Save className="w-4 h-4" />
              {saving ? 'Saving…' : 'Save Journey'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
