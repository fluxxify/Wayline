import {
  Bike,
  Car,
  Compass,
  Footprints,
  PersonStanding,
  TrainFront,
} from 'lucide-react';
import type { ActivityType } from '../../types/wayline';

interface ActivityIconProps {
  activity: ActivityType;
  className?: string;
}

export function ActivityIcon({ activity, className = 'w-4 h-4' }: ActivityIconProps) {
  switch (activity) {
    case 'walking':
      return <Footprints className={className} />;
    case 'running':
      return <PersonStanding className={className} />;
    case 'motorcycle':
      return <Bike className={className} />;
    case 'car':
      return <Car className={className} />;
    case 'commuting':
      return <TrainFront className={className} />;
    case 'other':
    default:
      return <Compass className={className} />;
  }
}
