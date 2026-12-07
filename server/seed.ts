import crypto from 'crypto';
import type {
  Activity,
  Category,
  CategoryType,
  DailyReflection,
  DailyRoutine,
  Goal,
  Habit,
  HabitLog,
  RoutineTemplate,
  UserSettings,
} from '../src/types/lifeflow.ts';
import { format, subDays } from 'date-fns';

export interface DefaultCategoryDef {
  name: string;
  description: string;
  icon: string;
  color: string;
  dailyTargetMinutes: number;
  type: CategoryType;
}

export const DEFAULT_CATEGORIES: DefaultCategoryDef[] = [
  {
    name: 'Study',
    description: 'Coursework, lectures, textbook review, and exam prep.',
    icon: 'BookOpen',
    color: '#0D904F',
    dailyTargetMinutes: 180,
    type: 'productive',
  },
  {
    name: 'Coding Practice',
    description: 'Algorithms, data structures, and programming drills.',
    icon: 'Code2',
    color: '#0284C7',
    dailyTargetMinutes: 90,
    type: 'productive',
  },
  {
    name: 'Project Work',
    description: 'Building portfolio apps, lab assignments, and research.',
    icon: 'Layers',
    color: '#4F46E5',
    dailyTargetMinutes: 120,
    type: 'productive',
  },
  {
    name: 'Mobile Time',
    description: 'Unstructured smartphone browsing and messaging.',
    icon: 'Smartphone',
    color: '#D97706',
    dailyTargetMinutes: 30,
    type: 'distraction',
  },
  {
    name: 'Social Media',
    description: 'Social feeds, short-form videos, and community scrolling.',
    icon: 'Share2',
    color: '#DC2626',
    dailyTargetMinutes: 20,
    type: 'distraction',
  },
  {
    name: 'Family Time',
    description: 'Meals, calls, and quality time with family.',
    icon: 'Users',
    color: '#0D9488',
    dailyTargetMinutes: 60,
    type: 'personal',
  },
  {
    name: 'Personal Time',
    description: 'Errands, chores, journaling, and personal planning.',
    icon: 'User',
    color: '#64748B',
    dailyTargetMinutes: 60,
    type: 'personal',
  },
  {
    name: 'Break Time',
    description: 'Intentional recovery, stretching, and tea/coffee breaks.',
    icon: 'Coffee',
    color: '#65A30D',
    dailyTargetMinutes: 60,
    type: 'rest',
  },
  {
    name: 'Sleep',
    description: 'Night sleep and restorative power naps.',
    icon: 'Moon',
    color: '#475569',
    dailyTargetMinutes: 480,
    type: 'rest',
  },
  {
    name: 'Exercise',
    description: 'Gym workouts, running, cycling, or mobility.',
    icon: 'Dumbbell',
    color: '#059669',
    dailyTargetMinutes: 45,
    type: 'personal',
  },
  {
    name: 'Reading',
    description: 'Non-fiction, technical books, and articles.',
    icon: 'BookMarked',
    color: '#7C3AED',
    dailyTargetMinutes: 30,
    type: 'productive',
  },
  {
    name: 'Other',
    description: 'Commute, misc admin, and uncategorized blocks.',
    icon: 'MoreHorizontal',
    color: '#78716C',
    dailyTargetMinutes: 30,
    type: 'neutral',
  },
];

export function createDefaultSettings(userId: string): UserSettings {
  return {
    userId,
    timezone: 'UTC',
    dateFormat: 'MMM d, yyyy',
    timeFormat: '12h',
    theme: 'light',
    defaultStartTime: '07:30',
    notificationsEnabled: false,
    notifyUpcoming: true,
    notifyBreaks: true,
    notifyUnfinished: true,
    notifyReflection: true,
    notifyGoals: true,
    reminderLeadMinutes: 10,
    updatedAt: new Date().toISOString(),
  };
}

export function createDefaultCategories(userId: string): Category[] {
  const now = new Date().toISOString();
  return DEFAULT_CATEGORIES.map((def) => ({
    id: crypto.randomUUID(),
    userId,
    name: def.name,
    description: def.description,
    icon: def.icon,
    color: def.color,
    dailyTargetMinutes: def.dailyTargetMinutes,
    type: def.type,
    isDeleted: false,
    createdAt: now,
    updatedAt: now,
  }));
}

export function buildDemoSeedData(userId: string, referenceDateStr: string) {
  const nowIso = new Date().toISOString();
  const categories = createDefaultCategories(userId);
  const byName = new Map(categories.map((c) => [c.name, c]));

  const routines: DailyRoutine[] = [];
  const activities: Activity[] = [];
  const reflections: DailyReflection[] = [];

  const refDate = new Date(`${referenceDateStr}T12:00:00Z`);

  // Seed 10 days of realistic student history + today
  for (let offset = 9; offset >= 0; offset--) {
    const dayDate = format(subDays(refDate, offset), 'yyyy-MM-dd');
    const isToday = offset === 0;
    const routineId = crypto.randomUUID();

    routines.push({
      id: routineId,
      userId,
      date: dayDate,
      title: isToday ? 'Deep Focus Semester Routine' : `Student Study Block (${dayDate})`,
      description: 'Balanced computer science coursework, DSA coding drills, and evening recovery.',
      dailyGoal: isToday
        ? 'Finish Operating Systems lab and solve 3 graph problems without phone distractions.'
        : 'Maintain 4+ hours of focused academic output.',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const blocks: Array<{
      title: string;
      cat: string;
      start: string;
      end: string;
      planned: number;
      actualOffsetMin: number;
      priority: 'high' | 'medium' | 'low';
      notes: string;
      todayStatus?: 'completed' | 'planned' | 'skipped';
    }> = [
      {
        title: 'Morning Algorithms & DSA Drill',
        cat: 'Coding Practice',
        start: '08:00',
        end: '09:30',
        planned: 90,
        actualOffsetMin: offset % 2 === 0 ? 5 : -5,
        priority: 'high',
        notes: 'Focus on shortest path and dynamic programming patterns.',
        todayStatus: 'completed',
      },
      {
        title: 'Coffee & Stretching Reset',
        cat: 'Break Time',
        start: '09:30',
        end: '09:50',
        planned: 20,
        actualOffsetMin: 0,
        priority: 'low',
        notes: 'Step away from desk, hydrate.',
        todayStatus: 'completed',
      },
      {
        title: 'Operating Systems Lecture & Notes',
        cat: 'Study',
        start: '10:00',
        end: '12:00',
        planned: 120,
        actualOffsetMin: offset % 3 === 0 ? -10 : 8,
        priority: 'high',
        notes: 'Virtual memory paging & page replacement policies.',
        todayStatus: 'completed',
      },
      {
        title: 'Capstone Web App Sprint',
        cat: 'Project Work',
        start: '13:30',
        end: '15:30',
        planned: 120,
        actualOffsetMin: 12,
        priority: 'high',
        notes: 'Implement API endpoints and schema validation.',
        todayStatus: 'planned',
      },
      {
        title: 'Phone & Messages Check',
        cat: 'Mobile Time',
        start: '15:30',
        end: '15:55',
        planned: 25,
        actualOffsetMin: offset % 4 === 1 ? 15 : -5,
        priority: 'low',
        notes: 'Keep strictly under 25 minutes.',
        todayStatus: 'planned',
      },
      {
        title: 'Strength & Cardio Run',
        cat: 'Exercise',
        start: '17:00',
        end: '17:45',
        planned: 45,
        actualOffsetMin: 0,
        priority: 'medium',
        notes: '5km steady pace or upper body routine.',
        todayStatus: 'planned',
      },
      {
        title: 'Evening Technical Reading',
        cat: 'Reading',
        start: '20:30',
        end: '21:10',
        planned: 40,
        actualOffsetMin: -5,
        priority: 'medium',
        notes: 'Designing Data-Intensive Applications Ch. 5.',
        todayStatus: 'planned',
      },
    ];

    blocks.forEach((b, idx) => {
      const cat = byName.get(b.cat) || categories[0];
      let status: Activity['status'] = 'completed';
      let actualSeconds = (b.planned + b.actualOffsetMin) * 60;

      if (isToday) {
        status = b.todayStatus || 'planned';
        actualSeconds = status === 'completed' ? (b.planned + b.actualOffsetMin) * 60 : 0;
      } else if (offset === 2 && idx === 5) {
        status = 'missed';
        actualSeconds = 0;
      } else if (offset === 5 && idx === 4) {
        status = 'skipped';
        actualSeconds = 0;
      }

      activities.push({
        id: crypto.randomUUID(),
        userId,
        routineId,
        date: dayDate,
        title: b.title,
        description: b.notes,
        categoryId: cat.id,
        categoryNameSnapshot: cat.name,
        categoryColorSnapshot: cat.color,
        categoryTypeSnapshot: cat.type,
        startTime: b.start,
        endTime: b.end,
        plannedMinutes: b.planned,
        actualSeconds: Math.max(0, actualSeconds),
        status,
        priority: b.priority,
        notes: b.notes,
        isUnscheduled: false,
        sortOrder: idx,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    });

    if (!isToday && offset <= 6) {
      reflections.push({
        id: crypto.randomUUID(),
        userId,
        date: dayDate,
        goodThings: {
          wentWell: 'Completed deep work blocks before noon without opening social feeds.',
          learned: 'Mastered Bellman-Ford relaxation steps and memory paging tables.',
          completedTasks: 'Morning DSA drill, OS lecture review, and project sprint.',
          proudOf: 'Stuck to the timer even when the project bug got frustrating.',
          positiveDecisions: 'Left phone in another room during the 10:00 study session.',
        },
        improvements: {
          mistakes: 'Let afternoon break stretch 10 minutes longer than planned.',
          wastedTime: 'Browsed tech forums right after lunch.',
          avoidedTasks: offset === 2 ? 'Skipped evening workout due to fatigue.' : 'None major.',
          shouldntHaveDone: 'Checked notifications between study segments.',
          distractions: 'YouTube recommended sidebar during afternoon break.',
        },
        tomorrowPlan: {
          doDifferently: 'Start afternoon project block immediately at 13:30 with timer.',
          mistakesToAvoid: 'No browser tabs open outside project documentation.',
          topPriority: 'Finish OS lab submission and 2 medium graph problems.',
          focusArea: 'Consistent transitions between morning and afternoon blocks.',
        },
        ratings: {
          study: offset % 2 === 0 ? 5 : 4,
          timeManagement: 4,
          discipline: offset === 2 ? 3 : 4,
          focus: 4,
          overall: 4,
        },
        isCompleted: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  }

  const studyCat = byName.get('Study')!;
  const codingCat = byName.get('Coding Practice')!;
  const projectCat = byName.get('Project Work')!;
  const readingCat = byName.get('Reading')!;
  const mobileCat = byName.get('Mobile Time')!;

  const routineTemplates: RoutineTemplate[] = [
    {
      id: crypto.randomUUID(),
      userId,
      title: 'Weekday Exam & Coding Blueprint',
      description: 'High-focus morning study + afternoon project build + evening reading.',
      dailyGoal: '4.5 hours of uninterrupted deep academic work.',
      repeatRule: 'weekdays',
      repeatWeekdays: [1, 2, 3, 4, 5],
      repeatDates: [],
      items: [
        {
          id: crypto.randomUUID(),
          title: 'Morning DSA & Coding Practice',
          description: 'Timed problem solving without hints.',
          categoryId: codingCat.id,
          startTime: '08:00',
          endTime: '09:30',
          plannedMinutes: 90,
          priority: 'high',
          notes: '',
          isUnscheduled: false,
          sortOrder: 0,
        },
        {
          id: crypto.randomUUID(),
          title: 'Core Coursework Study',
          description: 'Active recall and practice questions.',
          categoryId: studyCat.id,
          startTime: '10:00',
          endTime: '12:00',
          plannedMinutes: 120,
          priority: 'high',
          notes: '',
          isUnscheduled: false,
          sortOrder: 1,
        },
        {
          id: crypto.randomUUID(),
          title: 'Project Implementation Block',
          description: 'Ship one concrete milestone.',
          categoryId: projectCat.id,
          startTime: '14:00',
          endTime: '16:00',
          plannedMinutes: 120,
          priority: 'medium',
          notes: '',
          isUnscheduled: false,
          sortOrder: 2,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: crypto.randomUUID(),
      userId,
      title: 'Weekend Light Review & Reset',
      description: 'Low-friction revision, reading, and personal recovery.',
      dailyGoal: 'Review weekly mistakes and plan next week.',
      repeatRule: 'weekly',
      repeatWeekdays: [0, 6],
      repeatDates: [],
      items: [
        {
          id: crypto.randomUUID(),
          title: 'Weekly Concept Revision',
          description: 'Summarize tough lecture topics.',
          categoryId: studyCat.id,
          startTime: '09:30',
          endTime: '11:00',
          plannedMinutes: 90,
          priority: 'medium',
          notes: '',
          isUnscheduled: false,
          sortOrder: 0,
        },
        {
          id: crypto.randomUUID(),
          title: 'Non-Fiction Reading',
          description: 'Read 30 pages uninterrupted.',
          categoryId: readingCat.id,
          startTime: '17:00',
          endTime: '17:45',
          plannedMinutes: 45,
          priority: 'low',
          notes: '',
          isUnscheduled: false,
          sortOrder: 1,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const goals: Goal[] = [
    {
      id: crypto.randomUUID(),
      userId,
      title: 'Complete 60 Graph & DP Coding Problems',
      description: 'Solve 2-3 curated problems daily with complexity analysis notes.',
      categoryId: codingCat.id,
      timeframe: 'monthly',
      startDate: format(subDays(refDate, 12), 'yyyy-MM-dd'),
      targetDate: format(subDays(refDate, -18), 'yyyy-MM-dd'),
      progress: 55,
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: crypto.randomUUID(),
      userId,
      title: 'Finish Operating Systems Virtual Memory Lab',
      description: 'Pass all kernel unit tests and write lab report.',
      categoryId: studyCat.id,
      timeframe: 'weekly',
      startDate: format(subDays(refDate, 3), 'yyyy-MM-dd'),
      targetDate: format(subDays(refDate, -4), 'yyyy-MM-dd'),
      progress: 70,
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: crypto.randomUUID(),
      userId,
      title: 'Keep Phone Distractions Under 30m/Day',
      description: 'Avoid mindless scrolling between study sessions.',
      categoryId: mobileCat.id,
      timeframe: 'daily',
      startDate: referenceDateStr,
      targetDate: referenceDateStr,
      progress: 80,
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const habits: Habit[] = [
    {
      id: crypto.randomUUID(),
      userId,
      title: 'Study at least 2 hours',
      description: 'Deep academic focus with timer running.',
      categoryId: studyCat.id,
      targetPerWeek: 6,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: crypto.randomUUID(),
      userId,
      title: 'Practice coding daily',
      description: 'Minimum 1 algorithm or project commit.',
      categoryId: codingCat.id,
      targetPerWeek: 6,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: crypto.randomUUID(),
      userId,
      title: 'Read 20+ pages',
      description: 'Technical or personal growth book before sleep.',
      categoryId: readingCat.id,
      targetPerWeek: 5,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: crypto.randomUUID(),
      userId,
      title: 'Zero phone during morning block',
      description: 'Keep phone in another room until noon.',
      categoryId: mobileCat.id,
      targetPerWeek: 7,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const habitLogs: HabitLog[] = [];
  habits.forEach((h, hIdx) => {
    for (let offset = 13; offset >= 1; offset--) {
      // Realistic streaks (not 100% artificial)
      const done = !((offset + hIdx) % 5 === 0);
      if (done) {
        habitLogs.push({
          id: crypto.randomUUID(),
          userId,
          habitId: h.id,
          date: format(subDays(refDate, offset), 'yyyy-MM-dd'),
          completed: true,
          createdAt: nowIso,
        });
      }
    }
  });

  return {
    settings: createDefaultSettings(userId),
    categories,
    routines,
    activities,
    routineTemplates,
    reflections,
    goals,
    habits,
    habitLogs,
  };
}
