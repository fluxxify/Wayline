import type { ActivityType } from '../types/wayline';

export interface ActivityDefinition {
  id: ActivityType;
  label: string;
  shortLabel: string;
  description: string;
  routeColor: string;
  badgeClass: string;
  minMoveMeters: number;
  maxPlausibleSpeedKmh: number;
  defaultAccuracyLimitMeters: number;
}

export const ACTIVITY_LIST: ActivityDefinition[] = [
  {
    id: 'walking',
    label: 'Walking',
    shortLabel: 'Walk',
    description: 'Foot travel, strolls, and errands',
    routeColor: '#38bdf8',
    badgeClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    minMoveMeters: 3,
    maxPlausibleSpeedKmh: 18,
    defaultAccuracyLimitMeters: 50,
  },
  {
    id: 'running',
    label: 'Running',
    shortLabel: 'Run',
    description: 'Jogging, training, and distance runs',
    routeColor: '#2563eb',
    badgeClass: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    minMoveMeters: 4,
    maxPlausibleSpeedKmh: 38,
    defaultAccuracyLimitMeters: 50,
  },
  {
    id: 'motorcycle',
    label: 'Motorcycle',
    shortLabel: 'Moto',
    description: 'Two-wheel rides and road trips',
    routeColor: '#60a5fa',
    badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    minMoveMeters: 6,
    maxPlausibleSpeedKmh: 220,
    defaultAccuracyLimitMeters: 75,
  },
  {
    id: 'car',
    label: 'Car',
    shortLabel: 'Car',
    description: 'Driving, highway trips, and errands',
    routeColor: '#0ea5e9',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    minMoveMeters: 7,
    maxPlausibleSpeedKmh: 240,
    defaultAccuracyLimitMeters: 80,
  },
  {
    id: 'commuting',
    label: 'Commuting',
    shortLabel: 'Commute',
    description: 'Public transit, rail, bus, and mixed travel',
    routeColor: '#818cf8',
    badgeClass: 'bg-slate-500/20 text-slate-300 border-slate-500/35',
    minMoveMeters: 6,
    maxPlausibleSpeedKmh: 260,
    defaultAccuracyLimitMeters: 85,
  },
  {
    id: 'other',
    label: 'Other',
    shortLabel: 'Other',
    description: 'Cycling, boat, or custom travel activity',
    routeColor: '#94a3b8',
    badgeClass: 'bg-slate-600/20 text-slate-300 border-slate-500/30',
    minMoveMeters: 5,
    maxPlausibleSpeedKmh: 240,
    defaultAccuracyLimitMeters: 75,
  },
];

export const ACTIVITY_MAP: Record<ActivityType, ActivityDefinition> =
  ACTIVITY_LIST.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<ActivityType, ActivityDefinition>
  );

export function isValidActivityType(value: string): value is ActivityType {
  return value in ACTIVITY_MAP;
}
