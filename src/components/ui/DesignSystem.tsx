import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

interface CardProps {
  children: ReactNode;
  className?: string;
}

export function Card({ children, className = '' }: CardProps) {
  return (
    <div
      className={`rounded-2xl border border-[var(--wayline-border)] bg-[var(--wayline-surface)] shadow-sm ${className}`}
    >
      {children}
    </div>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white border border-blue-500/40 shadow-sm shadow-blue-950/30',
  secondary:
    'bg-[var(--wayline-surface-muted)] hover:opacity-90 text-[var(--wayline-text)] border border-[var(--wayline-border)]',
  danger:
    'bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white border border-rose-500/40',
  ghost:
    'bg-transparent hover:bg-[var(--wayline-surface-muted)] text-[var(--wayline-text-muted)] hover:text-[var(--wayline-text)] border border-transparent',
  outline:
    'bg-transparent hover:bg-blue-600/10 text-blue-500 dark:text-blue-400 border border-blue-500/40',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs rounded-xl gap-1.5',
  md: 'px-4 py-2.5 text-sm rounded-xl gap-2',
  lg: 'px-5 py-3.5 text-sm rounded-2xl gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      disabled={disabled}
      className={`inline-flex items-center justify-center font-semibold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        VARIANT_CLASSES[variant]
      } ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    />
  );
}

export function StatusPill({
  tone = 'neutral',
  dot = true,
  pulse = false,
  children,
}: {
  tone?: 'neutral' | 'blue' | 'emerald' | 'amber' | 'rose';
  dot?: boolean;
  pulse?: boolean;
  children: ReactNode;
}) {
  const styles = {
    neutral: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
    blue: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    emerald: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    amber: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    rose: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  }[tone];

  const dotStyles = {
    neutral: 'bg-slate-400',
    blue: 'bg-blue-400',
    emerald: 'bg-emerald-400',
    amber: 'bg-amber-400',
    rose: 'bg-rose-400',
  }[tone];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${styles}`}
    >
      {dot && (
        <span
          className={`w-1.5 h-1.5 rounded-full ${dotStyles} ${pulse ? 'animate-pulse' : ''}`}
        />
      )}
      {children}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 rounded-2xl border border-dashed border-[var(--wayline-border)] bg-[var(--wayline-surface)]/50">
      <div className="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center mb-4">
        {icon}
      </div>
      <h3 className="text-base font-bold text-[var(--wayline-text)]">{title}</h3>
      <p className="mt-1.5 text-sm text-[var(--wayline-text-muted)] max-w-md">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorBanner({
  title,
  message,
  tone = 'rose',
  action,
  onDismiss,
}: {
  title: string;
  message: string;
  tone?: 'rose' | 'amber' | 'blue';
  action?: ReactNode;
  onDismiss?: () => void;
}) {
  const palette = {
    rose: 'bg-[#2a0f1b]/95 border-rose-500/50 text-rose-100 shadow-lg backdrop-blur-xl',
    amber: 'bg-[#271b08]/95 border-amber-500/50 text-amber-100 shadow-lg backdrop-blur-xl',
    blue: 'bg-[#0d1f3c]/95 border-blue-500/50 text-blue-100 shadow-lg backdrop-blur-xl',
  }[tone];

  return (
    <div className={`rounded-2xl border p-3.5 flex items-start gap-3 ${palette}`}>
      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-bold">{title}</p>
        <p className="text-xs opacity-90 mt-0.5 leading-relaxed">{message}</p>
        {action && <div className="mt-2.5">{action}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss alert"
          className="p-1 rounded-lg hover:bg-white/10 transition cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

export function SkeletonCard({ className = '' }: { className?: string }) {
  return (
    <div
      className={`rounded-2xl border border-[var(--wayline-border)] bg-[var(--wayline-surface)] p-5 animate-pulse ${className}`}
    >
      <div className="h-3 w-24 rounded bg-[var(--wayline-surface-muted)]" />
      <div className="h-7 w-32 rounded bg-[var(--wayline-surface-muted)] mt-3" />
      <div className="h-3 w-40 rounded bg-[var(--wayline-surface-muted)] mt-2" />
    </div>
  );
}

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  text: string;
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-20 lg:bottom-5 right-4 z-[90] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none">
      {toasts.map((toast) => {
        const icon =
          toast.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : toast.tone === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-blue-400 shrink-0" />
          );
        return (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-[#0f1b33]/95 backdrop-blur-xl border border-[#1e3358] text-slate-100 text-xs font-medium shadow-xl"
          >
            {icon}
            <span className="flex-1">{toast.text}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Close notification"
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-[var(--wayline-border)] bg-[var(--wayline-surface)] p-6 shadow-2xl">
        <h3 className="text-base font-bold text-[var(--wayline-text)]">{title}</h3>
        <p className="mt-2 text-sm text-[var(--wayline-text-muted)] leading-relaxed">
          {description}
        </p>
        <div className="mt-6 flex items-center justify-end gap-2.5">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} size="sm" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
