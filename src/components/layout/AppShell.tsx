import type { ReactNode } from 'react';
import {
  BarChart3,
  Clock,
  Cloud,
  CloudOff,
  Download,
  History,
  Home,
  LayoutDashboard,
  Navigation,
  RefreshCw,
  Settings,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import type { NavigationPage } from '../../types/wayline';
import { formatDurationHms } from '../../services/distance';

interface AppShellProps {
  currentPage: NavigationPage;
  onNavigate: (page: NavigationPage) => void;
  trackingStatus: 'idle' | 'recording' | 'paused' | 'interrupted';
  activeDurationSeconds: number;
  isOnline: boolean;
  pendingSyncCount: number;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  onDismissInstall: () => void;
  needSwUpdate: boolean;
  onApplySwUpdate: () => void;
  onDismissSwUpdate: () => void;
  fullBleed?: boolean;
  children: ReactNode;
}

const DESKTOP_NAV: { id: NavigationPage; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'tracking', label: 'Live Tracking', icon: Navigation },
  { id: 'history', label: 'Trip History', icon: History },
  { id: 'statistics', label: 'Statistics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const MOBILE_NAV: { id: NavigationPage; label: string; icon: typeof Home }[] = [
  { id: 'dashboard', label: 'Home', icon: Home },
  { id: 'tracking', label: 'Track', icon: Navigation },
  { id: 'history', label: 'History', icon: History },
  { id: 'statistics', label: 'Statistics', icon: BarChart3 },
  { id: 'settings', label: 'Profile', icon: User },
];

export function AppShell({
  currentPage,
  onNavigate,
  trackingStatus,
  activeDurationSeconds,
  isOnline,
  pendingSyncCount,
  canInstallPwa,
  onInstallPwa,
  onDismissInstall,
  needSwUpdate,
  onApplySwUpdate,
  onDismissSwUpdate,
  fullBleed = false,
  children,
}: AppShellProps) {
  const effectiveTab: NavigationPage = currentPage === 'details' ? 'history' : currentPage;

  return (
    <div className="min-h-screen w-full flex bg-[var(--wayline-bg)] text-[var(--wayline-text)]">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-[var(--wayline-border)] bg-[#081021] text-slate-100 z-30">
        {/* Brand Identity */}
        <div className="px-6 py-6 border-b border-[#162646]">
          <div className="flex items-center gap-3">
            <img
              src={`${import.meta.env.BASE_URL}icons/wayline-mark.svg`}
              alt="WAYLINE logo"
              className="w-10 h-10 rounded-xl shadow-md shadow-blue-950/60"
            />
            <div>
              <div className="text-lg font-black tracking-[0.14em] text-white leading-none">
                WAYLINE
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Every Move. Every Route.
              </p>
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-5 space-y-1.5" aria-label="Primary navigation">
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            const active = effectiveTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-950/40'
                    : 'text-slate-300 hover:bg-[#112240] hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="flex-1 text-left">{item.label}</span>
                {item.id === 'tracking' && trackingStatus !== 'idle' && (
                  <span
                    className={`w-2 h-2 rounded-full ${
                      trackingStatus === 'recording'
                        ? 'bg-emerald-400 animate-pulse'
                        : trackingStatus === 'interrupted'
                          ? 'bg-rose-400 animate-pulse'
                          : 'bg-amber-400'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer: Active Tracking + Connectivity Status */}
        <div className="p-4 border-t border-[#162646] space-y-2.5">
          {trackingStatus !== 'idle' && (
            <button
              type="button"
              onClick={() => onNavigate('tracking')}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-blue-600/20 border border-blue-500/40 text-xs text-blue-200 hover:bg-blue-600/30 transition cursor-pointer"
            >
              <span className="flex items-center gap-2 font-semibold">
                <span
                  className={`w-2 h-2 rounded-full ${
                    trackingStatus === 'recording'
                      ? 'bg-emerald-400 animate-pulse'
                      : trackingStatus === 'interrupted'
                        ? 'bg-rose-400'
                        : 'bg-amber-400'
                  }`}
                />
                {trackingStatus === 'recording'
                  ? 'Recording Live'
                  : trackingStatus === 'interrupted'
                    ? 'Interrupted'
                    : 'Paused'}
              </span>
              <span className="font-mono font-bold tabular-nums">
                {formatDurationHms(activeDurationSeconds)}
              </span>
            </button>
          )}

          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0f1b33] border border-[#1e3358] text-xs">
            <span className="flex items-center gap-2 text-slate-300 font-medium">
              {isOnline ? (
                <Cloud className="w-3.5 h-3.5 text-blue-400" />
              ) : (
                <CloudOff className="w-3.5 h-3.5 text-amber-400" />
              )}
              {isOnline ? 'Online' : 'Offline Mode'}
            </span>
            {pendingSyncCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                {pendingSyncCount} queued
              </span>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Global Banners: Offline, Active Recording shortcut, PWA Install, SW Update */}
        <div className="z-20">
          {!isOnline && (
            <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 text-xs text-amber-300 flex items-center justify-center gap-2">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>
                Offline Mode — GPS tracking and local IndexedDB trip storage continue working.
                Cloud sync resumes automatically when online.
              </span>
            </div>
          )}

          {trackingStatus !== 'idle' && currentPage !== 'tracking' && (
            <div className="bg-blue-600 text-white px-4 py-2 text-xs font-semibold flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 animate-pulse" />
                Journey {trackingStatus === 'recording' ? 'recording in progress' : trackingStatus} ·{' '}
                <span className="font-mono">{formatDurationHms(activeDurationSeconds)}</span>
              </span>
              <button
                type="button"
                onClick={() => onNavigate('tracking')}
                className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 transition cursor-pointer"
              >
                Open Tracker
              </button>
            </div>
          )}

          {needSwUpdate && (
            <div className="bg-[#112240] border-b border-blue-500/30 px-4 py-2 text-xs text-slate-100 flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 text-blue-400" />
                A new version of WAYLINE is ready.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onApplySwUpdate}
                  className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
                >
                  Update Now
                </button>
                <button
                  type="button"
                  onClick={onDismissSwUpdate}
                  aria-label="Dismiss update"
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {canInstallPwa && (
            <div className="bg-[#0f1b33] border-b border-[#1e3358] px-4 py-2 text-xs text-slate-200 flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <Download className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                Install WAYLINE on your device for full-screen tracking and offline access.
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onInstallPwa}
                  className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
                >
                  Install App
                </button>
                <button
                  type="button"
                  onClick={onDismissInstall}
                  aria-label="Dismiss install banner"
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Page Body */}
        <main
          className={
            fullBleed
              ? 'flex-1 relative min-h-0 flex flex-col'
              : 'flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-10'
          }
        >
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#081021]/95 backdrop-blur-xl border-t border-[#1e3358] pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {MOBILE_NAV.map((item) => {
            const Icon = item.icon;
            const active = effectiveTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                  active ? 'text-blue-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {item.id === 'tracking' && trackingStatus !== 'idle' && (
                    <span
                      className={`absolute -top-0.5 -right-1 w-2 h-2 rounded-full ${
                        trackingStatus === 'recording'
                          ? 'bg-emerald-400 animate-pulse'
                          : trackingStatus === 'interrupted'
                            ? 'bg-rose-400'
                            : 'bg-amber-400'
                      }`}
                    />
                  )}
                </div>
                <span className="text-[11px] font-semibold leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
