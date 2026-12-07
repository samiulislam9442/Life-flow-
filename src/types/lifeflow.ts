export type CategoryType = 'productive' | 'personal' | 'rest' | 'distraction' | 'neutral';

export type ActivityStatus = 'planned' | 'running' | 'paused' | 'completed' | 'skipped' | 'missed';

export type ActivityPriority = 'low' | 'medium' | 'high';

export type RepeatRule = 'none' | 'daily' | 'weekdays' | 'weekly' | 'custom';

export type GoalTimeframe = 'daily' | 'weekly' | 'monthly' | 'long_term';

export type GoalStatus = 'active' | 'completed' | 'archived';

export type TimeFormat = '12h' | '24h';

export type ThemePreference = 'light' | 'dark' | 'system';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserSettings {
  userId: string;
  timezone: string;
  dateFormat: 'MMM d, yyyy' | 'yyyy-MM-dd' | 'dd/MM/yyyy';
  timeFormat: TimeFormat;
  theme: ThemePreference;
  defaultStartTime: string;
  notificationsEnabled: boolean;
  notifyUpcoming: boolean;
  notifyBreaks: boolean;
  notifyUnfinished: boolean;
  notifyReflection: boolean;
  notifyGoals: boolean;
  reminderLeadMinutes: number;
  updatedAt: string;
}

export interface Category {
  id: string;
  userId: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  dailyTargetMinutes: number;
  type: CategoryType;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DailyRoutine {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  title: string;
  description: string;
  dailyGoal: string;
  createdAt: string;
  updatedAt: string;
}

export interface Activity {
  id: string;
  userId: string;
  routineId: string | null;
  date: string; // YYYY-MM-DD
  title: string;
  description: string;
  categoryId: string;
  categoryNameSnapshot: string;
  categoryColorSnapshot: string;
  categoryTypeSnapshot: CategoryType;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  plannedMinutes: number;
  actualSeconds: number;
  status: ActivityStatus;
  priority: ActivityPriority;
  notes: string;
  isUnscheduled: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ActivitySession {
  id: string;
  userId: string;
  activityId: string;
  date: string; // YYYY-MM-DD
  startedAt: string; // ISO
  pausedAt: string | null;
  endedAt: string | null;
  accumulatedSeconds: number;
  state: 'running' | 'paused' | 'completed' | 'skipped';
  createdAt: string;
  updatedAt: string;
}

export interface TemplateActivityItem {
  id: string;
  title: string;
  description: string;
  categoryId: string;
  startTime: string;
  endTime: string;
  plannedMinutes: number;
  priority: ActivityPriority;
  notes: string;
  isUnscheduled: boolean;
  sortOrder: number;
}

export interface RoutineTemplate {
  id: string;
  userId: string;
  title: string;
  description: string;
  dailyGoal: string;
  repeatRule: RepeatRule;
  repeatWeekdays: number[]; // 0=Sun..6=Sat
  repeatDates: string[]; // YYYY-MM-DD
  items: TemplateActivityItem[];
  createdAt: string;
  updatedAt: string;
}

export interface DailyReflection {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  goodThings: {
    wentWell: string;
    learned: string;
    completedTasks: string;
    proudOf: string;
    positiveDecisions: string;
  };
  improvements: {
    mistakes: string;
    wastedTime: string;
    avoidedTasks: string;
    shouldntHaveDone: string;
    distractions: string;
  };
  tomorrowPlan: {
    doDifferently: string;
    mistakesToAvoid: string;
    topPriority: string;
    focusArea: string;
  };
  ratings: {
    study: number; // 1-5
    timeManagement: number; // 1-5
    discipline: number; // 1-5
    focus: number; // 1-5
    overall: number; // 1-5
  };
  isCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Goal {
  id: string;
  userId: string;
  title: string;
  description: string;
  categoryId: string | null;
  timeframe: GoalTimeframe;
  startDate: string;
  targetDate: string;
  progress: number; // 0-100
  status: GoalStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Habit {
  id: string;
  userId: string;
  title: string;
  description: string;
  categoryId: string | null;
  targetPerWeek: number;
  createdAt: string;
  updatedAt: string;
}

export interface HabitLog {
  id: string;
  userId: string;
  habitId: string;
  date: string; // YYYY-MM-DD
  completed: boolean;
  createdAt: string;
}

export interface LifeFlowDatabase {
  users: Array<UserProfile & { passwordHash: string; salt: string }>;
  userSettings: UserSettings[];
  categories: Category[];
  dailyRoutines: DailyRoutine[];
  activities: Activity[];
  activitySessions: ActivitySession[];
  routineTemplates: RoutineTemplate[];
  reflections: DailyReflection[];
  goals: Goal[];
  habits: Habit[];
  habitLogs: HabitLog[];
}

export interface DaySummaryStats {
  date: string;
  totalPlannedActivities: number;
  completedActivities: number;
  remainingActivities: number;
  missedOrSkippedActivities: number;
  totalPlannedStudyMinutes: number;
  actualStudySeconds: number;
  productiveSeconds: number;
  breakSeconds: number;
  distractionSeconds: number;
  plannedTotalMinutes: number;
  actualTotalSeconds: number;
  completionPercentage: number;
}
