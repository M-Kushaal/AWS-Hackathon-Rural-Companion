// One icon set (Lucide), one size, one stroke. Each tool and task gets one icon.
import {
  Mic, Store, CloudSun, ChartLine, Camera, Hospital, Siren, IdCard, Activity, FileSearch,
  Megaphone, BadgeCheck, ListChecks, Map, Bell, Wallet, Archive, Info, LifeBuoy, FolderOpen,
} from 'lucide-react';

export const FEATURE_ICONS = {
  voice: Mic,
  sell: Store,
  weather: CloudSun,
  'crop-photo': Camera,
  sos: Siren,
  schemes: BadgeCheck,
  complaints: Megaphone,
  land: FileSearch,
  tracker: ListChecks,
  dues: Wallet,
  saved: Archive,
  'price-outlook': ChartLine,
  facilities: Hospital,
  'health-trends': Activity,
  twin: Map,
  alerts: Bell,
  abha: IdCard,
  about: Info,
};

export const TASK_ICONS = {
  ask: Mic,
  sell: Store,
  support: LifeBuoy,
  documents: FileSearch,
  records: FolderOpen,
};

export const ICON_PROPS = { size: 16, strokeWidth: 1.75, 'aria-hidden': true };
