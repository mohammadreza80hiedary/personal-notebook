export type Priority = 'high' | 'medium' | 'normal';
export type GoalHorizon = '6m' | '1y' | '1.5y';
export type StickyColor = 'amber' | 'sage' | 'sky' | 'rose' | 'violet' | 'slate';

export type ThemeId =
  | 'desert-slate' // شب کویری / گرافیتی (Dark Slate & Amber)
  | 'warm-parchment' // کاغذی گرم (Warm Daylight / Parchment)
  | 'deep-ocean' // اقیانوسی عمیق (Deep Ocean / Cyan)
  | 'sage-stone'; // مریم‌گلی / مینیمال (Sage & Stone)

export type ClockMode = 'minute' | 'second' | 'eco';

export type CompanionMood = 'idle' | 'celebrate' | 'focus' | 'alert' | 'theme';

export interface Category {
  id: string;
  name: string;
  color: string;
  isDefault: boolean;
  sortOrder: number;
}

export interface GoalSubtask {
  id: string;
  goalId: string;
  title: string;
  done: boolean;
  sortOrder: number;
}

export interface Goal {
  id: string;
  title: string;
  description: string;
  horizon: GoalHorizon;
  deadlineJ: string; // YYYY-MM-DD (Jalali)
  categoryId: string | null;
  createdAt: string;
  subtasks: GoalSubtask[];
}

export interface Task {
  id: string;
  title: string;
  notes: string;
  dueDateJ: string | null;
  dueTime: string | null;
  priority: Priority;
  categoryId: string | null;
  done: boolean;
  completedAtJ: string | null;
  peopleTags: string[];
  isFocus: boolean;
  createdAt: string;
}

export interface DayNote {
  dateJ: string;
  content: string;
  updatedAt: string;
}

export interface Routine {
  id: string;
  title: string;
  timeHint: string;
  categoryId: string | null;
  sortOrder: number;
  completedDates: string[];
}

export interface Meeting {
  id: string;
  title: string;
  dateJ: string;
  timeStr: string;
  location: string;
  peopleTags: string[];
  notes: string;
  done: boolean;
  createdAt: string;
}

export interface TripItem {
  id: string;
  tripId: string;
  title: string;
  done: boolean;
  sortOrder: number;
}

export interface Trip {
  id: string;
  title: string;
  destination: string;
  departureDateJ: string;
  prepDeadlineJ: string;
  templateType: string;
  notes: string;
  createdAt: string;
  items: TripItem[];
}

export interface Workout {
  id: string;
  title: string;
  workoutType: string;
  durationMin: number;
  weekdays: number[];
  preferredTime: string;
  notes: string;
  createdAt: string;
  completedDates: string[];
}

export interface StickyNote {
  id: string;
  content: string;
  color: StickyColor;
  pinned: boolean;
  posX: number;
  posY: number;
  createdAt: string;
}

export interface CanvasImage {
  id: string;
  filename: string;
  mimeType: string;
  caption: string;
  posX: number;
  posY: number;
  width: number;
  height: number;
  pinned: boolean;
  createdAt: string;
}

export interface AppSettings {
  theme: ThemeId;
  clockMode: ClockMode;
  showAnalytics: boolean;
  notificationsEnabled: boolean;
  focusCustomText: string;
}

export interface WorkspaceData {
  settings: AppSettings;
  categories: Category[];
  goals: Goal[];
  tasks: Task[];
  dayNotes: Record<string, DayNote>;
  routines: Routine[];
  meetings: Meeting[];
  trips: Trip[];
  workouts: Workout[];
  stickyNotes: StickyNote[];
  canvasImages: CanvasImage[];
}

export type ActiveTab =
  | 'dashboard'
  | 'goals'
  | 'meetings_trips'
  | 'workouts'
  | 'notes'
  | 'analytics'
  | 'settings';
