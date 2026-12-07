import crypto from 'crypto';
import express, { type Response } from 'express';
import { z } from 'zod';
import {
  clearSessionCookie,
  hashPassword,
  requireAuth,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
  type AuthRequest,
} from './auth.ts';
import { loadDb, mutateDb } from './db.ts';
import { buildDemoSeedData, createDefaultCategories, createDefaultSettings } from './seed.ts';
import type {
  Activity,
  ActivitySession,
  Category,
  DaySummaryStats,
  LifeFlowDatabase,
  RoutineTemplate,
} from '../src/types/lifeflow.ts';
import { eachDayOfInterval, format, getDay, parseISO } from 'date-fns';

export const apiRouter = express.Router();

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

function sanitizeUser(u: LifeFlowDatabase['users'][number]) {
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    isDemo: u.isDemo,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function computeDayStats(activities: Activity[], date: string): DaySummaryStats {
  let totalPlannedActivities = 0;
  let completedActivities = 0;
  let remainingActivities = 0;
  let missedOrSkippedActivities = 0;
  let totalPlannedStudyMinutes = 0;
  let actualStudySeconds = 0;
  let productiveSeconds = 0;
  let breakSeconds = 0;
  let distractionSeconds = 0;
  let plannedTotalMinutes = 0;
  let actualTotalSeconds = 0;

  for (const act of activities) {
    totalPlannedActivities += 1;
    plannedTotalMinutes += act.plannedMinutes;
    actualTotalSeconds += act.actualSeconds;

    if (act.status === 'completed') {
      completedActivities += 1;
    } else if (act.status === 'missed' || act.status === 'skipped') {
      missedOrSkippedActivities += 1;
    } else {
      remainingActivities += 1;
    }

    const catName = act.categoryNameSnapshot.toLowerCase();
    if (catName.includes('study') || catName.includes('coding') || catName.includes('project')) {
      totalPlannedStudyMinutes += act.plannedMinutes;
      actualStudySeconds += act.actualSeconds;
    }

    if (act.categoryTypeSnapshot === 'productive') {
      productiveSeconds += act.actualSeconds;
    } else if (act.categoryTypeSnapshot === 'rest') {
      breakSeconds += act.actualSeconds;
    } else if (act.categoryTypeSnapshot === 'distraction') {
      distractionSeconds += act.actualSeconds;
    }
  }

  const completionPercentage =
    totalPlannedActivities > 0 ? Math.round((completedActivities / totalPlannedActivities) * 100) : 0;

  return {
    date,
    totalPlannedActivities,
    completedActivities,
    remainingActivities,
    missedOrSkippedActivities,
    totalPlannedStudyMinutes,
    actualStudySeconds,
    productiveSeconds,
    breakSeconds,
    distractionSeconds,
    plannedTotalMinutes,
    actualTotalSeconds,
    completionPercentage,
  };
}

function checkTimeOverlap(
  activities: Activity[],
  date: string,
  startTime: string,
  endTime: string,
  excludeActivityId?: string
): Activity | undefined {
  const newStart = toMinutes(startTime);
  const newEnd = toMinutes(endTime);
  return activities.find((a) => {
    if (a.date !== date || a.isUnscheduled || a.id === excludeActivityId) return false;
    const s = toMinutes(a.startTime);
    const e = toMinutes(a.endTime);
    return newStart < e && newEnd > s;
  });
}

// Health
apiRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// ==================== AUTH ====================
const registerSchema = z.object({
  email: z.string().trim().email().max(120),
  displayName: z.string().trim().min(2).max(80),
  password: z.string().min(6).max(128),
  timezone: z.string().trim().max(80).optional(),
});

apiRouter.post('/auth/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const now = new Date().toISOString();

  try {
    const result = mutateDb((db) => {
      if (db.users.some((u) => u.email.toLowerCase() === email)) {
        throw new Error('EMAIL_EXISTS');
      }
      const userId = crypto.randomUUID();
      const { hash, salt } = hashPassword(parsed.data.password);
      const user = {
        id: userId,
        email,
        displayName: parsed.data.displayName,
        isDemo: false,
        passwordHash: hash,
        salt,
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(user);

      const settings = createDefaultSettings(userId);
      if (parsed.data.timezone) settings.timezone = parsed.data.timezone;
      db.userSettings.push(settings);

      const cats = createDefaultCategories(userId);
      db.categories.push(...cats);

      return { user: sanitizeUser(user), settings };
    });

    const token = signSessionToken(result.user.id);
    setSessionCookie(req, res, token);
    res.status(201).json({ ...result, sessionToken: token });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    res.status(500).json({ error: 'Unable to create account.' });
  }
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

apiRouter.post('/auth/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid email and password.' });
    return;
  }

  const db = loadDb();
  const email = parsed.data.email.toLowerCase();
  const user = db.users.find((u) => u.email.toLowerCase() === email);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash, user.salt)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const settings = db.userSettings.find((s) => s.userId === user.id) || createDefaultSettings(user.id);
  const token = signSessionToken(user.id);
  setSessionCookie(req, res, token);
  res.json({ user: sanitizeUser(user), settings, sessionToken: token });
});

const demoSchema = z.object({
  today: z.string().regex(dateRegex).optional(),
  timezone: z.string().max(80).optional(),
});

apiRouter.post('/auth/demo', (req, res) => {
  const parsed = demoSchema.safeParse(req.body || {});
  const today = parsed.success && parsed.data.today ? parsed.data.today : format(new Date(), 'yyyy-MM-dd');
  const tz = parsed.success && parsed.data.timezone ? parsed.data.timezone : 'UTC';
  const demoEmail = 'demo@lifeflow.app';

  const result = mutateDb((db) => {
    let demoUser = db.users.find((u) => u.email === demoEmail);
    if (!demoUser) {
      const userId = crypto.randomUUID();
      const now = new Date().toISOString();
      const { hash, salt } = hashPassword(crypto.randomBytes(24).toString('hex'));
      demoUser = {
        id: userId,
        email: demoEmail,
        displayName: 'Aarav Sharma',
        isDemo: true,
        passwordHash: hash,
        salt,
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(demoUser);
      const seed = buildDemoSeedData(userId, today);
      seed.settings.timezone = tz;
      db.userSettings.push(seed.settings);
      db.categories.push(...seed.categories);
      db.dailyRoutines.push(...seed.routines);
      db.activities.push(...seed.activities);
      db.routineTemplates.push(...seed.routineTemplates);
      db.reflections.push(...seed.reflections);
      db.goals.push(...seed.goals);
      db.habits.push(...seed.habits);
      db.habitLogs.push(...seed.habitLogs);
    }
    const settings = db.userSettings.find((s) => s.userId === demoUser!.id) || createDefaultSettings(demoUser!.id);
    return { user: sanitizeUser(demoUser), settings };
  });

  const token = signSessionToken(result.user.id);
  setSessionCookie(req, res, token);
  res.json({ ...result, sessionToken: token });
});

apiRouter.post('/auth/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

apiRouter.get('/auth/me', requireAuth, (req: AuthRequest, res: Response) => {
  const db = loadDb();
  const user = db.users.find((u) => u.id === req.userId);
  if (!user) {
    res.status(401).json({ error: 'User not found' });
    return;
  }
  const settings = db.userSettings.find((s) => s.userId === user.id) || createDefaultSettings(user.id);
  res.json({ user: sanitizeUser(user), settings });
});

// ==================== PROFILE & SETTINGS ====================
const profileSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
});

apiRouter.patch('/profile', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile data' });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  try {
    const updated = mutateDb((db) => {
      const duplicate = db.users.find((u) => u.email.toLowerCase() === email && u.id !== req.userId);
      if (duplicate) throw new Error('EMAIL_EXISTS');
      const user = db.users.find((u) => u.id === req.userId);
      if (!user) throw new Error('NOT_FOUND');
      user.displayName = parsed.data.displayName;
      user.email = email;
      user.updatedAt = new Date().toISOString();
      return sanitizeUser(user);
    });
    res.json({ user: updated });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
      res.status(409).json({ error: 'That email is already in use.' });
      return;
    }
    res.status(404).json({ error: 'User not found' });
  }
});

const settingsSchema = z.object({
  timezone: z.string().min(1).max(80),
  dateFormat: z.enum(['MMM d, yyyy', 'yyyy-MM-dd', 'dd/MM/yyyy']),
  timeFormat: z.enum(['12h', '24h']),
  theme: z.enum(['light', 'dark', 'system']),
  defaultStartTime: z.string().regex(timeRegex),
  notificationsEnabled: z.boolean(),
  notifyUpcoming: z.boolean(),
  notifyBreaks: z.boolean(),
  notifyUnfinished: z.boolean(),
  notifyReflection: z.boolean(),
  notifyGoals: z.boolean(),
  reminderLeadMinutes: z.number().int().min(1).max(60),
});

apiRouter.get('/settings', requireAuth, (req: AuthRequest, res: Response) => {
  const db = loadDb();
  const settings = db.userSettings.find((s) => s.userId === req.userId) || createDefaultSettings(req.userId!);
  res.json({ settings });
});

apiRouter.put('/settings', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid settings' });
    return;
  }
  const settings = mutateDb((db) => {
    const existing = db.userSettings.find((s) => s.userId === req.userId);
    const next = {
      ...parsed.data,
      userId: req.userId!,
      updatedAt: new Date().toISOString(),
    };
    if (existing) {
      Object.assign(existing, next);
      return existing;
    }
    db.userSettings.push(next);
    return next;
  });
  res.json({ settings });
});

// ==================== CATEGORIES ====================
const categorySchema = z.object({
  name: z.string().trim().min(1).max(50),
  description: z.string().trim().max(200).default(''),
  icon: z.string().trim().min(1).max(40).default('Tag'),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  dailyTargetMinutes: z.number().int().min(0).max(1440),
  type: z.enum(['productive', 'personal', 'rest', 'distraction', 'neutral']),
});

apiRouter.get('/categories', requireAuth, (req: AuthRequest, res: Response) => {
  const db = loadDb();
  const includeDeleted = req.query.includeDeleted === 'true';
  const categories = db.categories.filter(
    (c) => c.userId === req.userId && (includeDeleted || !c.isDeleted)
  );
  res.json({ categories });
});

apiRouter.post('/categories', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid category' });
    return;
  }
  const now = new Date().toISOString();
  const category: Category = mutateDb((db) => {
    const newCat: Category = {
      id: crypto.randomUUID(),
      userId: req.userId!,
      ...parsed.data,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    };
    db.categories.push(newCat);
    return newCat;
  });
  res.status(201).json({ category });
});

apiRouter.patch('/categories/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = categorySchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid category update' });
    return;
  }
  const category = mutateDb((db) => {
    const cat = db.categories.find((c) => c.id === req.params.id && c.userId === req.userId && !c.isDeleted);
    if (!cat) return null;
    Object.assign(cat, parsed.data, { updatedAt: new Date().toISOString() });
    return cat;
  });
  if (!category) {
    res.status(404).json({ error: 'Category not found' });
    return;
  }
  res.json({ category });
});

apiRouter.delete('/categories/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const deleted = mutateDb((db) => {
    const cat = db.categories.find((c) => c.id === req.params.id && c.userId === req.userId);
    if (!cat) return false;
    // Soft delete preserves historical activity records and category snapshots
    cat.isDeleted = true;
    cat.updatedAt = new Date().toISOString();
    return true;
  });
  if (!deleted) {
    res.status(404).json({ error: 'Category not found' });
    return;
  }
  res.json({ ok: true });
});

// ==================== DAILY ROUTINES & ACTIVITIES ====================
apiRouter.get('/routines', requireAuth, (req: AuthRequest, res: Response) => {
  const date = typeof req.query.date === 'string' && dateRegex.test(req.query.date)
    ? req.query.date
    : format(new Date(), 'yyyy-MM-dd');
  const db = loadDb();
  const routine = db.dailyRoutines.find((r) => r.userId === req.userId && r.date === date) || null;
  const activities = db.activities
    .filter((a) => a.userId === req.userId && a.date === date)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.startTime.localeCompare(b.startTime));
  const stats = computeDayStats(activities, date);
  res.json({ routine, activities, stats });
});

const routineMetaSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(400).default(''),
  dailyGoal: z.string().trim().max(240).default(''),
});

apiRouter.put('/routines/:date', requireAuth, (req: AuthRequest, res: Response) => {
  const { date } = req.params;
  if (!dateRegex.test(date)) {
    res.status(400).json({ error: 'Invalid date format (YYYY-MM-DD)' });
    return;
  }
  const parsed = routineMetaSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid routine details' });
    return;
  }
  const routine = mutateDb((db) => {
    const now = new Date().toISOString();
    let r = db.dailyRoutines.find((x) => x.userId === req.userId && x.date === date);
    if (r) {
      r.title = parsed.data.title;
      r.description = parsed.data.description;
      r.dailyGoal = parsed.data.dailyGoal;
      r.updatedAt = now;
    } else {
      r = {
        id: crypto.randomUUID(),
        userId: req.userId!,
        date,
        title: parsed.data.title,
        description: parsed.data.description,
        dailyGoal: parsed.data.dailyGoal,
        createdAt: now,
        updatedAt: now,
      };
      db.dailyRoutines.push(r);
    }
    return r;
  });
  res.json({ routine });
});

const activityCreateSchema = z.object({
  date: z.string().regex(dateRegex),
  title: z.string().trim().min(1).max(140),
  description: z.string().trim().max(400).default(''),
  categoryId: z.string().min(1),
  startTime: z.string().regex(timeRegex),
  endTime: z.string().regex(timeRegex),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  notes: z.string().trim().max(500).default(''),
  isUnscheduled: z.boolean().default(false),
  allowOverlap: z.boolean().optional(),
});

apiRouter.post('/activities', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = activityCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid activity fields' });
    return;
  }

  const d = parsed.data;
  const startMin = toMinutes(d.startTime);
  const endMin = toMinutes(d.endTime);
  if (!d.isUnscheduled && endMin <= startMin) {
    res.status(400).json({ error: 'End time must be after start time.' });
    return;
  }
  const plannedMinutes = d.isUnscheduled ? Math.max(15, endMin > startMin ? endMin - startMin : 30) : endMin - startMin;

  try {
    const activity = mutateDb((db) => {
      const cat = db.categories.find((c) => c.id === d.categoryId && c.userId === req.userId);
      if (!cat) throw new Error('CATEGORY_NOT_FOUND');

      const userActivities = db.activities.filter((a) => a.userId === req.userId);
      if (!d.isUnscheduled && !d.allowOverlap) {
        const conflict = checkTimeOverlap(userActivities, d.date, d.startTime, d.endTime);
        if (conflict) {
          throw new Error(`OVERLAP:${conflict.title} (${conflict.startTime}–${conflict.endTime})`);
        }
      }

      const now = new Date().toISOString();
      let routine = db.dailyRoutines.find((r) => r.userId === req.userId && r.date === d.date);
      if (!routine) {
        routine = {
          id: crypto.randomUUID(),
          userId: req.userId!,
          date: d.date,
          title: `Daily Plan — ${d.date}`,
          description: '',
          dailyGoal: '',
          createdAt: now,
          updatedAt: now,
        };
        db.dailyRoutines.push(routine);
      }

      const dayActs = userActivities.filter((a) => a.date === d.date);
      const maxOrder = dayActs.reduce((m, a) => Math.max(m, a.sortOrder), -1);

      const created: Activity = {
        id: crypto.randomUUID(),
        userId: req.userId!,
        routineId: routine.id,
        date: d.date,
        title: d.title,
        description: d.description,
        categoryId: cat.id,
        categoryNameSnapshot: cat.name,
        categoryColorSnapshot: cat.color,
        categoryTypeSnapshot: cat.type,
        startTime: d.startTime,
        endTime: d.endTime,
        plannedMinutes,
        actualSeconds: 0,
        status: 'planned',
        priority: d.priority,
        notes: d.notes,
        isUnscheduled: d.isUnscheduled,
        sortOrder: maxOrder + 1,
        createdAt: now,
        updatedAt: now,
      };
      db.activities.push(created);
      return created;
    });

    res.status(201).json({ activity });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'CATEGORY_NOT_FOUND') {
      res.status(400).json({ error: 'Selected category was not found.' });
      return;
    }
    if (err instanceof Error && err.message.startsWith('OVERLAP:')) {
      res.status(409).json({ error: `Time range overlaps with ${err.message.slice(8)}` });
      return;
    }
    res.status(500).json({ error: 'Failed to create activity.' });
  }
});

const activityUpdateSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  description: z.string().trim().max(400).optional(),
  categoryId: z.string().min(1).optional(),
  startTime: z.string().regex(timeRegex).optional(),
  endTime: z.string().regex(timeRegex).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  notes: z.string().trim().max(500).optional(),
  isUnscheduled: z.boolean().optional(),
  status: z.enum(['planned', 'completed', 'skipped', 'missed']).optional(),
  allowOverlap: z.boolean().optional(),
});

apiRouter.patch('/activities/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = activityUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update fields' });
    return;
  }

  try {
    const updated = mutateDb((db) => {
      const act = db.activities.find((a) => a.id === req.params.id && a.userId === req.userId);
      if (!act) throw new Error('NOT_FOUND');

      const nextStart = parsed.data.startTime ?? act.startTime;
      const nextEnd = parsed.data.endTime ?? act.endTime;
      const nextUnscheduled = parsed.data.isUnscheduled ?? act.isUnscheduled;

      if (!nextUnscheduled && toMinutes(nextEnd) <= toMinutes(nextStart)) {
        throw new Error('INVALID_RANGE');
      }

      if (!nextUnscheduled && !parsed.data.allowOverlap && (parsed.data.startTime || parsed.data.endTime)) {
        const userActs = db.activities.filter((a) => a.userId === req.userId);
        const conflict = checkTimeOverlap(userActs, act.date, nextStart, nextEnd, act.id);
        if (conflict) {
          throw new Error(`OVERLAP:${conflict.title} (${conflict.startTime}–${conflict.endTime})`);
        }
      }

      if (parsed.data.categoryId) {
        const cat = db.categories.find((c) => c.id === parsed.data.categoryId && c.userId === req.userId);
        if (!cat) throw new Error('CATEGORY_NOT_FOUND');
        act.categoryId = cat.id;
        act.categoryNameSnapshot = cat.name;
        act.categoryColorSnapshot = cat.color;
        act.categoryTypeSnapshot = cat.type;
      }

      if (parsed.data.title !== undefined) act.title = parsed.data.title;
      if (parsed.data.description !== undefined) act.description = parsed.data.description;
      if (parsed.data.priority !== undefined) act.priority = parsed.data.priority;
      if (parsed.data.notes !== undefined) act.notes = parsed.data.notes;
      if (parsed.data.isUnscheduled !== undefined) act.isUnscheduled = parsed.data.isUnscheduled;

      if (parsed.data.startTime !== undefined || parsed.data.endTime !== undefined) {
        act.startTime = nextStart;
        act.endTime = nextEnd;
        if (!act.isUnscheduled) {
          act.plannedMinutes = toMinutes(nextEnd) - toMinutes(nextStart);
        }
      }

      if (parsed.data.status !== undefined) {
        act.status = parsed.data.status;
        // Close any active session for this activity if manually completed/skipped
        const activeSess = db.activitySessions.find(
          (s) => s.activityId === act.id && s.userId === req.userId && (s.state === 'running' || s.state === 'paused')
        );
        if (activeSess) {
          const nowMs = Date.now();
          let totalSec = activeSess.accumulatedSeconds;
          if (activeSess.state === 'running') {
            totalSec += Math.max(0, Math.floor((nowMs - Date.parse(activeSess.startedAt)) / 1000));
          }
          activeSess.accumulatedSeconds = totalSec;
          activeSess.endedAt = new Date(nowMs).toISOString();
          activeSess.state = parsed.data.status === 'skipped' ? 'skipped' : 'completed';
          activeSess.updatedAt = new Date(nowMs).toISOString();
          act.actualSeconds = totalSec;
        }
      }

      act.updatedAt = new Date().toISOString();
      return act;
    });

    res.json({ activity: updated });
  } catch (err: unknown) {
    if (err instanceof Error) {
      if (err.message === 'NOT_FOUND') return void res.status(404).json({ error: 'Activity not found' });
      if (err.message === 'INVALID_RANGE') return void res.status(400).json({ error: 'End time must be after start time.' });
      if (err.message === 'CATEGORY_NOT_FOUND') return void res.status(400).json({ error: 'Category not found.' });
      if (err.message.startsWith('OVERLAP:')) {
        return void res.status(409).json({ error: `Time range overlaps with ${err.message.slice(8)}` });
      }
    }
    res.status(500).json({ error: 'Failed to update activity.' });
  }
});

apiRouter.delete('/activities/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const ok = mutateDb((db) => {
    const idx = db.activities.findIndex((a) => a.id === req.params.id && a.userId === req.userId);
    if (idx === -1) return false;
    db.activities.splice(idx, 1);
    db.activitySessions = db.activitySessions.filter(
      (s) => !(s.activityId === req.params.id && s.userId === req.userId)
    );
    return true;
  });
  if (!ok) {
    res.status(404).json({ error: 'Activity not found' });
    return;
  }
  res.json({ ok: true });
});

apiRouter.post('/activities/reorder', requireAuth, (req: AuthRequest, res: Response) => {
  const schema = z.object({ orderedIds: z.array(z.string().min(1)).min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid order list' });
    return;
  }
  mutateDb((db) => {
    parsed.data.orderedIds.forEach((id, idx) => {
      const act = db.activities.find((a) => a.id === id && a.userId === req.userId);
      if (act) {
        act.sortOrder = idx;
        act.updatedAt = new Date().toISOString();
      }
    });
  });
  res.json({ ok: true });
});

// Copy routine from sourceDate to targetDate (creates independent records!)
apiRouter.post('/routines/copy', requireAuth, (req: AuthRequest, res: Response) => {
  const schema = z.object({
    sourceDate: z.string().regex(dateRegex),
    targetDate: z.string().regex(dateRegex),
    activityIds: z.array(z.string()).optional(),
    replaceExisting: z.boolean().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid copy parameters' });
    return;
  }
  const { sourceDate, targetDate, activityIds, replaceExisting } = parsed.data;
  if (sourceDate === targetDate) {
    res.status(400).json({ error: 'Source and target dates must be different.' });
    return;
  }

  try {
    const result = mutateDb((db) => {
      const srcRoutine = db.dailyRoutines.find((r) => r.userId === req.userId && r.date === sourceDate);
      let srcActs = db.activities
        .filter((a) => a.userId === req.userId && a.date === sourceDate)
        .sort((a, b) => a.sortOrder - b.sortOrder);

      if (activityIds && activityIds.length > 0) {
        srcActs = srcActs.filter((a) => activityIds.includes(a.id));
      }
      if (srcActs.length === 0) throw new Error('NO_ACTIVITIES');

      const now = new Date().toISOString();
      if (replaceExisting) {
        db.activities = db.activities.filter((a) => !(a.userId === req.userId && a.date === targetDate));
      }

      let targetRoutine = db.dailyRoutines.find((r) => r.userId === req.userId && r.date === targetDate);
      if (!targetRoutine) {
        targetRoutine = {
          id: crypto.randomUUID(),
          userId: req.userId!,
          date: targetDate,
          title: srcRoutine ? `${srcRoutine.title}` : `Routine for ${targetDate}`,
          description: srcRoutine?.description || '',
          dailyGoal: srcRoutine?.dailyGoal || '',
          createdAt: now,
          updatedAt: now,
        };
        db.dailyRoutines.push(targetRoutine);
      }

      const existingCount = db.activities.filter((a) => a.userId === req.userId && a.date === targetDate).length;
      const copied: Activity[] = srcActs.map((src, idx) => ({
        id: crypto.randomUUID(),
        userId: req.userId!,
        routineId: targetRoutine!.id,
        date: targetDate,
        title: src.title,
        description: src.description,
        categoryId: src.categoryId,
        categoryNameSnapshot: src.categoryNameSnapshot,
        categoryColorSnapshot: src.categoryColorSnapshot,
        categoryTypeSnapshot: src.categoryTypeSnapshot,
        startTime: src.startTime,
        endTime: src.endTime,
        plannedMinutes: src.plannedMinutes,
        actualSeconds: 0,
        status: 'planned',
        priority: src.priority,
        notes: src.notes,
        isUnscheduled: src.isUnscheduled,
        sortOrder: existingCount + idx,
        createdAt: now,
        updatedAt: now,
      }));
      db.activities.push(...copied);
      return { routine: targetRoutine, activities: copied };
    });
    res.status(201).json(result);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'NO_ACTIVITIES') {
      res.status(400).json({ error: 'No activities found on the selected source date.' });
      return;
    }
    res.status(500).json({ error: 'Failed to copy routine.' });
  }
});

// ==================== LIVE ACTIVITY TIMER SESSIONS ====================
apiRouter.get('/sessions/active', requireAuth, (req: AuthRequest, res: Response) => {
  const db = loadDb();
  const session = db.activitySessions.find(
    (s) => s.userId === req.userId && (s.state === 'running' || s.state === 'paused')
  ) || null;
  const activity = session
    ? db.activities.find((a) => a.id === session.activityId && a.userId === req.userId) || null
    : null;
  res.json({ session, activity, serverTime: new Date().toISOString() });
});

apiRouter.get('/sessions', requireAuth, (req: AuthRequest, res: Response) => {
  const date = typeof req.query.date === 'string' && dateRegex.test(req.query.date) ? req.query.date : null;
  const db = loadDb();
  const sessions = db.activitySessions.filter(
    (s) => s.userId === req.userId && (!date || s.date === date)
  );
  res.json({ sessions });
});

apiRouter.post('/sessions/start', requireAuth, (req: AuthRequest, res: Response) => {
  const schema = z.object({ activityId: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'activityId is required' });
    return;
  }

  try {
    const result = mutateDb((db) => {
      const active = db.activitySessions.find(
        (s) => s.userId === req.userId && (s.state === 'running' || s.state === 'paused')
      );
      if (active) {
        throw new Error('ACTIVE_EXISTS');
      }

      const act = db.activities.find((a) => a.id === parsed.data.activityId && a.userId === req.userId);
      if (!act) throw new Error('NOT_FOUND');

      const nowIso = new Date().toISOString();
      const session: ActivitySession = {
        id: crypto.randomUUID(),
        userId: req.userId!,
        activityId: act.id,
        date: act.date,
        startedAt: nowIso,
        pausedAt: null,
        endedAt: null,
        accumulatedSeconds: act.actualSeconds || 0,
        state: 'running',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.activitySessions.push(session);
      act.status = 'running';
      act.updatedAt = nowIso;
      return { session, activity: act };
    });

    res.status(201).json({ ...result, serverTime: new Date().toISOString() });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'ACTIVE_EXISTS') {
      res.status(409).json({ error: 'Another activity timer is already active. Pause or complete it first.' });
      return;
    }
    if (err instanceof Error && err.message === 'NOT_FOUND') {
      res.status(404).json({ error: 'Activity not found' });
      return;
    }
    res.status(500).json({ error: 'Failed to start timer' });
  }
});

apiRouter.post('/sessions/pause', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const result = mutateDb((db) => {
      const session = db.activitySessions.find(
        (s) => s.userId === req.userId && s.state === 'running'
      );
      if (!session) throw new Error('NO_RUNNING');
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const delta = Math.max(0, Math.floor((nowMs - Date.parse(session.startedAt)) / 1000));
      session.accumulatedSeconds += delta;
      session.pausedAt = nowIso;
      session.state = 'paused';
      session.updatedAt = nowIso;

      const act = db.activities.find((a) => a.id === session.activityId && a.userId === req.userId);
      if (act) {
        act.status = 'paused';
        act.actualSeconds = session.accumulatedSeconds;
        act.updatedAt = nowIso;
      }
      return { session, activity: act || null };
    });
    res.json({ ...result, serverTime: new Date().toISOString() });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'NO_RUNNING') {
      res.status(400).json({ error: 'No running timer to pause.' });
      return;
    }
    res.status(500).json({ error: 'Failed to pause timer' });
  }
});

apiRouter.post('/sessions/resume', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const result = mutateDb((db) => {
      const session = db.activitySessions.find(
        (s) => s.userId === req.userId && s.state === 'paused'
      );
      if (!session) throw new Error('NO_PAUSED');
      const nowIso = new Date().toISOString();
      session.startedAt = nowIso;
      session.pausedAt = null;
      session.state = 'running';
      session.updatedAt = nowIso;

      const act = db.activities.find((a) => a.id === session.activityId && a.userId === req.userId);
      if (act) {
        act.status = 'running';
        act.updatedAt = nowIso;
      }
      return { session, activity: act || null };
    });
    res.json({ ...result, serverTime: new Date().toISOString() });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'NO_PAUSED') {
      res.status(400).json({ error: 'No paused timer to resume.' });
      return;
    }
    res.status(500).json({ error: 'Failed to resume timer' });
  }
});

apiRouter.post('/sessions/complete', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const result = mutateDb((db) => {
      const session = db.activitySessions.find(
        (s) => s.userId === req.userId && (s.state === 'running' || s.state === 'paused')
      );
      if (!session) throw new Error('NO_ACTIVE');
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      let total = session.accumulatedSeconds;
      if (session.state === 'running') {
        total += Math.max(0, Math.floor((nowMs - Date.parse(session.startedAt)) / 1000));
      }
      session.accumulatedSeconds = total;
      session.endedAt = nowIso;
      session.state = 'completed';
      session.updatedAt = nowIso;

      const act = db.activities.find((a) => a.id === session.activityId && a.userId === req.userId);
      if (act) {
        act.status = 'completed';
        act.actualSeconds = total;
        act.updatedAt = nowIso;
      }
      return { session, activity: act || null };
    });
    res.json(result);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'NO_ACTIVE') {
      res.status(400).json({ error: 'No active timer to complete.' });
      return;
    }
    res.status(500).json({ error: 'Failed to complete activity' });
  }
});

apiRouter.post('/sessions/skip', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const result = mutateDb((db) => {
      const session = db.activitySessions.find(
        (s) => s.userId === req.userId && (s.state === 'running' || s.state === 'paused')
      );
      if (!session) throw new Error('NO_ACTIVE');
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      let total = session.accumulatedSeconds;
      if (session.state === 'running') {
        total += Math.max(0, Math.floor((nowMs - Date.parse(session.startedAt)) / 1000));
      }
      session.accumulatedSeconds = total;
      session.endedAt = nowIso;
      session.state = 'skipped';
      session.updatedAt = nowIso;

      const act = db.activities.find((a) => a.id === session.activityId && a.userId === req.userId);
      if (act) {
        act.status = 'skipped';
        act.actualSeconds = total;
        act.updatedAt = nowIso;
      }
      return { session, activity: act || null };
    });
    res.json(result);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'NO_ACTIVE') {
      res.status(400).json({ error: 'No active timer to skip.' });
      return;
    }
    res.status(500).json({ error: 'Failed to skip activity' });
  }
});

// ==================== ROUTINE TEMPLATES ====================
const templateItemSchema = z.object({
  title: z.string().trim().min(1).max(140),
  description: z.string().trim().max(400).default(''),
  categoryId: z.string().min(1),
  startTime: z.string().regex(timeRegex),
  endTime: z.string().regex(timeRegex),
  plannedMinutes: z.number().int().min(1).max(1440),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  notes: z.string().trim().max(500).default(''),
  isUnscheduled: z.boolean().default(false),
  sortOrder: z.number().int().min(0).default(0),
});

const templateSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(400).default(''),
  dailyGoal: z.string().trim().max(240).default(''),
  repeatRule: z.enum(['none', 'daily', 'weekdays', 'weekly', 'custom']).default('none'),
  repeatWeekdays: z.array(z.number().int().min(0).max(6)).default([]),
  repeatDates: z.array(z.string().regex(dateRegex)).default([]),
  items: z.array(templateItemSchema).min(1),
});

apiRouter.get('/templates', requireAuth, (req: AuthRequest, res: Response) => {
  const db = loadDb();
  const templates = db.routineTemplates.filter((t) => t.userId === req.userId);
  res.json({ templates });
});

apiRouter.post('/templates', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = templateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid template data' });
    return;
  }
  const now = new Date().toISOString();
  const template: RoutineTemplate = mutateDb((db) => {
    const created: RoutineTemplate = {
      id: crypto.randomUUID(),
      userId: req.userId!,
      title: parsed.data.title,
      description: parsed.data.description,
      dailyGoal: parsed.data.dailyGoal,
      repeatRule: parsed.data.repeatRule,
      repeatWeekdays: parsed.data.repeatWeekdays,
      repeatDates: parsed.data.repeatDates,
      items: parsed.data.items.map((it, idx) => ({
        ...it,
        id: crypto.randomUUID(),
        sortOrder: idx,
      })),
      createdAt: now,
      updatedAt: now,
    };
    db.routineTemplates.push(created);
    return created;
  });
  res.status(201).json({ template });
});

apiRouter.patch('/templates/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = templateSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid template update' });
    return;
  }
  const updated = mutateDb((db) => {
    const tpl = db.routineTemplates.find((t) => t.id === req.params.id && t.userId === req.userId);
    if (!tpl) return null;
    Object.assign(tpl, parsed.data, { updatedAt: new Date().toISOString() });
    return tpl;
  });
  if (!updated) {
    res.status(404).json({ error: 'Template not found' });
    return;
  }
  res.json({ template: updated });
});

apiRouter.delete('/templates/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const ok = mutateDb((db) => {
    const idx = db.routineTemplates.findIndex((t) => t.id === req.params.id && t.userId === req.userId);
    if (idx === -1) return false;
    db.routineTemplates.splice(idx, 1);
    return true;
  });
  if (!ok) {
    res.status(404).json({ error: 'Template not found' });
    return;
  }
  res.json({ ok: true });
});

function instantiateTemplateForDate(
  db: LifeFlowDatabase,
  userId: string,
  tpl: RoutineTemplate,
  targetDate: string,
  replaceExisting: boolean
) {
  const now = new Date().toISOString();
  if (replaceExisting) {
    db.activities = db.activities.filter((a) => !(a.userId === userId && a.date === targetDate));
  }
  let routine = db.dailyRoutines.find((r) => r.userId === userId && r.date === targetDate);
  if (!routine) {
    routine = {
      id: crypto.randomUUID(),
      userId,
      date: targetDate,
      title: tpl.title,
      description: tpl.description,
      dailyGoal: tpl.dailyGoal,
      createdAt: now,
      updatedAt: now,
    };
    db.dailyRoutines.push(routine);
  }
  const existingCount = db.activities.filter((a) => a.userId === userId && a.date === targetDate).length;
  const fallbackCat = db.categories.find((c) => c.userId === userId && !c.isDeleted);

  const createdActivities: Activity[] = tpl.items.map((item, idx) => {
    const cat = db.categories.find((c) => c.id === item.categoryId && c.userId === userId) || fallbackCat;
    return {
      id: crypto.randomUUID(),
      userId,
      routineId: routine!.id,
      date: targetDate,
      title: item.title,
      description: item.description,
      categoryId: cat ? cat.id : item.categoryId,
      categoryNameSnapshot: cat ? cat.name : 'Other',
      categoryColorSnapshot: cat ? cat.color : '#64748B',
      categoryTypeSnapshot: cat ? cat.type : 'neutral',
      startTime: item.startTime,
      endTime: item.endTime,
      plannedMinutes: item.plannedMinutes,
      actualSeconds: 0,
      status: 'planned',
      priority: item.priority,
      notes: item.notes,
      isUnscheduled: item.isUnscheduled,
      sortOrder: existingCount + idx,
      createdAt: now,
      updatedAt: now,
    };
  });
  db.activities.push(...createdActivities);
  return { routine, activities: createdActivities };
}

apiRouter.post('/routines/apply-template', requireAuth, (req: AuthRequest, res: Response) => {
  const schema = z.object({
    templateId: z.string().min(1),
    targetDate: z.string().regex(dateRegex),
    replaceExisting: z.boolean().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid template application payload' });
    return;
  }
  const result = mutateDb((db) => {
    const tpl = db.routineTemplates.find((t) => t.id === parsed.data.templateId && t.userId === req.userId);
    if (!tpl) return null;
    return instantiateTemplateForDate(db, req.userId!, tpl, parsed.data.targetDate, parsed.data.replaceExisting);
  });
  if (!result) {
    res.status(404).json({ error: 'Template not found' });
    return;
  }
  res.status(201).json(result);
});

apiRouter.post('/templates/:id/schedule', requireAuth, (req: AuthRequest, res: Response) => {
  const schema = z.object({
    startDate: z.string().regex(dateRegex),
    endDate: z.string().regex(dateRegex),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid schedule range' });
    return;
  }
  const { startDate, endDate } = parsed.data;
  const start = parseISO(startDate);
  const end = parseISO(endDate);
  if (end < start) {
    res.status(400).json({ error: 'End date must be on or after start date.' });
    return;
  }

  const days = eachDayOfInterval({ start, end }).slice(0, 31);
  const createdDates = mutateDb((db) => {
    const tpl = db.routineTemplates.find((t) => t.id === req.params.id && t.userId === req.userId);
    if (!tpl) return null;
    const applied: string[] = [];

    for (const d of days) {
      const dateStr = format(d, 'yyyy-MM-dd');
      const dow = getDay(d);
      const matches =
        tpl.repeatRule === 'daily' ||
        (tpl.repeatRule === 'weekdays' && dow >= 1 && dow <= 5) ||
        (tpl.repeatRule === 'weekly' && tpl.repeatWeekdays.includes(dow)) ||
        (tpl.repeatRule === 'custom' && tpl.repeatDates.includes(dateStr));

      if (!matches) continue;
      const alreadyHasActs = db.activities.some((a) => a.userId === req.userId && a.date === dateStr);
      if (alreadyHasActs) continue;
      instantiateTemplateForDate(db, req.userId!, tpl, dateStr, false);
      applied.push(dateStr);
    }
    return applied;
  });

  if (!createdDates) {
    res.status(404).json({ error: 'Template not found' });
    return;
  }
  res.json({ createdDates });
});

// ==================== DAILY REFLECTION ====================
const reflectionSchema = z.object({
  goodThings: z.object({
    wentWell: z.string().max(2000),
    learned: z.string().max(2000),
    completedTasks: z.string().max(2000),
    proudOf: z.string().max(2000),
    positiveDecisions: z.string().max(2000),
  }),
  improvements: z.object({
    mistakes: z.string().max(2000),
    wastedTime: z.string().max(2000),
    avoidedTasks: z.string().max(2000),
    shouldntHaveDone: z.string().max(2000),
    distractions: z.string().max(2000),
  }),
  tomorrowPlan: z.object({
    doDifferently: z.string().max(2000),
    mistakesToAvoid: z.string().max(2000),
    topPriority: z.string().max(2000),
    focusArea: z.string().max(2000),
  }),
  ratings: z.object({
    study: z.number().int().min(1).max(5),
    timeManagement: z.number().int().min(1).max(5),
    discipline: z.number().int().min(1).max(5),
    focus: z.number().int().min(1).max(5),
    overall: z.number().int().min(1).max(5),
  }),
  isCompleted: z.boolean().default(true),
});

apiRouter.get('/reflections', requireAuth, (req: AuthRequest, res: Response) => {
  const date = typeof req.query.date === 'string' && dateRegex.test(req.query.date)
    ? req.query.date
    : format(new Date(), 'yyyy-MM-dd');
  const db = loadDb();
  const reflection = db.reflections.find((r) => r.userId === req.userId && r.date === date) || null;
  const activities = db.activities.filter((a) => a.userId === req.userId && a.date === date);
  const stats = computeDayStats(activities, date);
  res.json({ reflection, stats, activities });
});

// apiRouter.put('/reflections/:date', requireAuth, (req: AuthRequest, res: Response) => {
//   const { date } = req.params;
//   if (!dateRegex.test(date)) {
//     res.status(400).json({ error: 'Invalid date format' });
//     return;
//   }
//   const parsed = reflectionSchema.safeParse(req.body);
//   if (!parsed.success) {
//     res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reflection input' });
//     return;
//   }
//   const reflection = mutateDb((db) => {
//     const now = new Date().toISOString();
//     let existing = db.reflections.find((r) => r.userId === req.userId && r.date === date);
//     if (existing) {
//       Object.assign(existing, parsed.data, { updatedAt: now });
//       return existing;
//     }
//     existing = {
//       id: crypto.randomUUID(),
//       userId: req.userId!,
//       date,
//       ...parsed.data,
//       createdAt: now,
//       updatedAt: now,
//     };
//     db.reflections.push(existing);
//     return existing;
//   });
//   res.json({ reflection });
// });

// ==================== GOALS & HABITS ====================


apiRouter.put('/reflections/:date', requireAuth, (req: AuthRequest, res: Response) => {
  const { date } = req.params;

  if (!dateRegex.test(date)) {
    res.status(400).json({ error: 'Invalid date format' });
    return;
  }

  const parsed = reflectionSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid reflection input',
    });
    return;
  }

  const reflection = mutateDb((db) => {
    const now = new Date().toISOString();

    // Find all reflections for this user and date
    const existingRecords = db.reflections
      .filter(
        (r) => r.userId === req.userId && r.date === date
      )
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() -
          new Date(a.updatedAt).getTime()
      );

    // Update the latest existing reflection
    if (existingRecords.length > 0) {
      const existing = existingRecords[0];

      Object.assign(existing, parsed.data, {
        updatedAt: now,
      });

      // Remove duplicate records for the same date
      db.reflections = db.reflections.filter(
        (r) =>
          r.userId !== req.userId ||
          r.date !== date ||
          r.id === existing.id
      );

      return existing;
    }

    // Create a new reflection if none exists
    const newReflection = {
      id: crypto.randomUUID(),
      userId: req.userId!,
      date,
      ...parsed.data,
      createdAt: now,
      updatedAt: now,
    };

    db.reflections.push(newReflection);

    return newReflection;
  });

  res.json({ reflection });
});

const goalSchema = z.object({
  title: z.string().trim().min(1).max(140),
  description: z.string().trim().max(400).default(''),
  categoryId: z.string().nullable().default(null),
  timeframe: z.enum(['daily', 'weekly', 'monthly', 'long_term']),
  startDate: z.string().regex(dateRegex),
  targetDate: z.string().regex(dateRegex),
  progress: z.number().int().min(0).max(100).default(0),
  status: z.enum(['active', 'completed', 'archived']).default('active'),
});

apiRouter.get('/goals', requireAuth, (req: AuthRequest, res: Response) => {
  const db = loadDb();
  const goals = db.goals.filter((g) => g.userId === req.userId);
  res.json({ goals });
});

apiRouter.post('/goals', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = goalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid goal' });
    return;
  }
  const now = new Date().toISOString();
  const goal = mutateDb((db) => {
    const created = {
      id: crypto.randomUUID(),
      userId: req.userId!,
      ...parsed.data,
      status: parsed.data.progress === 100 ? ('completed' as const) : parsed.data.status,
      createdAt: now,
      updatedAt: now,
    };
    db.goals.push(created);
    return created;
  });
  res.status(201).json({ goal });
});

apiRouter.patch('/goals/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = goalSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid goal update' });
    return;
  }
  const goal = mutateDb((db) => {
    const g = db.goals.find((x) => x.id === req.params.id && x.userId === req.userId);
    if (!g) return null;
    Object.assign(g, parsed.data, { updatedAt: new Date().toISOString() });
    if (parsed.data.progress === 100 && parsed.data.status === undefined) {
      g.status = 'completed';
    } else if (parsed.data.status === 'completed' && parsed.data.progress === undefined) {
      g.progress = 100;
    }
    return g;
  });
  if (!goal) {
    res.status(404).json({ error: 'Goal not found' });
    return;
  }
  res.json({ goal });
});

apiRouter.delete('/goals/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const ok = mutateDb((db) => {
    const idx = db.goals.findIndex((g) => g.id === req.params.id && g.userId === req.userId);
    if (idx === -1) return false;
    db.goals.splice(idx, 1);
    return true;
  });
  if (!ok) return void res.status(404).json({ error: 'Goal not found' });
  res.json({ ok: true });
});

const habitSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(300).default(''),
  categoryId: z.string().nullable().default(null),
  targetPerWeek: z.number().int().min(1).max(7).default(5),
});

apiRouter.get('/habits', requireAuth, (req: AuthRequest, res: Response) => {
  const db = loadDb();
  const habits = db.habits.filter((h) => h.userId === req.userId);
  const logs = db.habitLogs.filter((l) => l.userId === req.userId);
  res.json({ habits, logs });
});

apiRouter.post('/habits', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = habitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid habit' });
    return;
  }
  const now = new Date().toISOString();
  const habit = mutateDb((db) => {
    const created = {
      id: crypto.randomUUID(),
      userId: req.userId!,
      ...parsed.data,
      createdAt: now,
      updatedAt: now,
    };
    db.habits.push(created);
    return created;
  });
  res.status(201).json({ habit });
});

apiRouter.patch('/habits/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const parsed = habitSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid habit update' });
    return;
  }
  const habit = mutateDb((db) => {
    const h = db.habits.find((x) => x.id === req.params.id && x.userId === req.userId);
    if (!h) return null;
    Object.assign(h, parsed.data, { updatedAt: new Date().toISOString() });
    return h;
  });
  if (!habit) return void res.status(404).json({ error: 'Habit not found' });
  res.json({ habit });
});

apiRouter.delete('/habits/:id', requireAuth, (req: AuthRequest, res: Response) => {
  const ok = mutateDb((db) => {
    const idx = db.habits.findIndex((h) => h.id === req.params.id && h.userId === req.userId);
    if (idx === -1) return false;
    db.habits.splice(idx, 1);
    db.habitLogs = db.habitLogs.filter((l) => !(l.habitId === req.params.id && l.userId === req.userId));
    return true;
  });
  if (!ok) return void res.status(404).json({ error: 'Habit not found' });
  res.json({ ok: true });
});

apiRouter.post('/habits/:id/toggle', requireAuth, (req: AuthRequest, res: Response) => {
  const schema = z.object({ date: z.string().regex(dateRegex) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid date required' });
    return;
  }
  const result = mutateDb((db) => {
    const habit = db.habits.find((h) => h.id === req.params.id && h.userId === req.userId);
    if (!habit) return null;
    const existingIdx = db.habitLogs.findIndex(
      (l) => l.userId === req.userId && l.habitId === habit.id && l.date === parsed.data.date
    );
    if (existingIdx !== -1) {
      db.habitLogs.splice(existingIdx, 1);
      return { completed: false };
    }
    db.habitLogs.push({
      id: crypto.randomUUID(),
      userId: req.userId!,
      habitId: habit.id,
      date: parsed.data.date,
      completed: true,
      createdAt: new Date().toISOString(),
    });
    return { completed: true };
  });
  if (!result) return void res.status(404).json({ error: 'Habit not found' });
  res.json(result);
});

// ==================== ANALYTICS & REPORTS ====================
apiRouter.get('/analytics', requireAuth, (req: AuthRequest, res: Response) => {
  const startDate = typeof req.query.startDate === 'string' && dateRegex.test(req.query.startDate)
    ? req.query.startDate
    : format(new Date(), 'yyyy-MM-dd');
  const endDate = typeof req.query.endDate === 'string' && dateRegex.test(req.query.endDate)
    ? req.query.endDate
    : startDate;
  const prevStartDate = typeof req.query.prevStartDate === 'string' && dateRegex.test(req.query.prevStartDate)
    ? req.query.prevStartDate
    : null;
  const prevEndDate = typeof req.query.prevEndDate === 'string' && dateRegex.test(req.query.prevEndDate)
    ? req.query.prevEndDate
    : null;

  const db = loadDb();
  const userActs = db.activities.filter(
    (a) => a.userId === req.userId && a.date >= startDate && a.date <= endDate
  );

  const days = eachDayOfInterval({ start: parseISO(startDate), end: parseISO(endDate) }).slice(0, 90);
  const dailySeries = days.map((d) => {
    const dateStr = format(d, 'yyyy-MM-dd');
    const dayActs = userActs.filter((a) => a.date === dateStr);
    const stats = computeDayStats(dayActs, dateStr);
    return {
      date: dateStr,
      label: format(d, 'MMM d'),
      plannedMinutes: stats.plannedTotalMinutes,
      actualMinutes: Math.round(stats.actualTotalSeconds / 60),
      productiveMinutes: Math.round(stats.productiveSeconds / 60),
      studyMinutes: Math.round(stats.actualStudySeconds / 60),
      breakMinutes: Math.round(stats.breakSeconds / 60),
      distractionMinutes: Math.round(stats.distractionSeconds / 60),
      completionRate: stats.completionPercentage,
      completedCount: stats.completedActivities,
      missedCount: stats.missedOrSkippedActivities,
      totalCount: stats.totalPlannedActivities,
    };
  });

  // Category distribution from actual saved records
  const categoryMap = new Map<
    string,
    { name: string; color: string; type: string; actualMinutes: number; plannedMinutes: number; targetMinutes: number }
  >();
  const userCats = db.categories.filter((c) => c.userId === req.userId);
  const catLookup = new Map(userCats.map((c) => [c.id, c]));

  for (const act of userActs) {
    const key = act.categoryNameSnapshot;
    const catObj = catLookup.get(act.categoryId);
    const existing = categoryMap.get(key) || {
      name: act.categoryNameSnapshot,
      color: act.categoryColorSnapshot,
      type: act.categoryTypeSnapshot,
      actualMinutes: 0,
      plannedMinutes: 0,
      targetMinutes: catObj ? catObj.dailyTargetMinutes : 0,
    };
    existing.actualMinutes += Math.round(act.actualSeconds / 60);
    existing.plannedMinutes += act.plannedMinutes;
    categoryMap.set(key, existing);
  }

  const categoryBreakdown = Array.from(categoryMap.values()).sort((a, b) => b.actualMinutes - a.actualMinutes);

  const totalStats = computeDayStats(userActs, startDate);

  // Previous period comparison if requested
  let previousComparison = null;
  if (prevStartDate && prevEndDate) {
    const prevActs = db.activities.filter(
      (a) => a.userId === req.userId && a.date >= prevStartDate && a.date <= prevEndDate
    );
    const prevStats = computeDayStats(prevActs, prevStartDate);
    previousComparison = {
      productiveMinutes: Math.round(prevStats.productiveSeconds / 60),
      studyMinutes: Math.round(prevStats.actualStudySeconds / 60),
      completionPercentage: prevStats.completionPercentage,
      completedActivities: prevStats.completedActivities,
    };
  }

  // Habits & Goals summary
  const habits = db.habits.filter((h) => h.userId === req.userId);
  const habitLogsInRange = db.habitLogs.filter(
    (l) => l.userId === req.userId && l.date >= startDate && l.date <= endDate && l.completed
  );
  const goals = db.goals.filter((g) => g.userId === req.userId);
  const completedGoals = goals.filter((g) => g.status === 'completed').length;

  // Most & least productive day (among days that have records)
  const activeDays = dailySeries.filter((d) => d.totalCount > 0);
  const mostProductiveDay =
    activeDays.length > 0
      ? activeDays.reduce((best, cur) => (cur.productiveMinutes > best.productiveMinutes ? cur : best))
      : null;
  const leastProductiveDay =
    activeDays.length > 0
      ? activeDays.reduce((worst, cur) => (cur.productiveMinutes < worst.productiveMinutes ? cur : worst))
      : null;

  res.json({
    summary: {
      totalActivities: totalStats.totalPlannedActivities,
      completedActivities: totalStats.completedActivities,
      missedOrSkippedActivities: totalStats.missedOrSkippedActivities,
      plannedTotalMinutes: totalStats.plannedTotalMinutes,
      actualTotalMinutes: Math.round(totalStats.actualTotalSeconds / 60),
      studyMinutes: Math.round(totalStats.actualStudySeconds / 60),
      productiveMinutes: Math.round(totalStats.productiveSeconds / 60),
      breakMinutes: Math.round(totalStats.breakSeconds / 60),
      distractionMinutes: Math.round(totalStats.distractionSeconds / 60),
      completionPercentage: totalStats.completionPercentage,
      habitCheckIns: habitLogsInRange.length,
      habitPossible: habits.length * days.length,
      goalsTotal: goals.length,
      goalsCompleted: completedGoals,
    },
    dailySeries,
    categoryBreakdown,
    mostProductiveDay,
    leastProductiveDay,
    previousComparison,
  });
});

// ==================== HISTORY & SEARCH ====================
apiRouter.get('/history', requireAuth, (req: AuthRequest, res: Response) => {
  const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
    ? req.query.month
    : format(new Date(), 'yyyy-MM');
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId : '';
  const status = typeof req.query.status === 'string' ? req.query.status : '';

  const db = loadDb();
  const userActs = db.activities.filter((a) => a.userId === req.userId);
  const userReflections = db.reflections.filter((r) => r.userId === req.userId);

  // Calendar summaries for requested month
  const monthActs = userActs.filter((a) => a.date.startsWith(month));
  const dayMap = new Map<string, DaySummaryStats & { hasReflection: boolean }>();

  for (const act of monthActs) {
    if (!dayMap.has(act.date)) {
      const dayActs = monthActs.filter((x) => x.date === act.date);
      const stats = computeDayStats(dayActs, act.date);
      const hasReflection = userReflections.some((r) => r.date === act.date);
      dayMap.set(act.date, { ...stats, hasReflection });
    }
  }
  for (const ref of userReflections) {
    if (ref.date.startsWith(month) && !dayMap.has(ref.date)) {
      dayMap.set(ref.date, { ...computeDayStats([], ref.date), hasReflection: true });
    }
  }

  // Filtered activity records across all history
  let matchingActivities = userActs;
  if (q) {
    matchingActivities = matchingActivities.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.notes.toLowerCase().includes(q) ||
        a.categoryNameSnapshot.toLowerCase().includes(q)
    );
  }
  if (categoryId) {
    matchingActivities = matchingActivities.filter((a) => a.categoryId === categoryId);
  }
  if (status) {
    matchingActivities = matchingActivities.filter((a) => a.status === status);
  }

  matchingActivities = matchingActivities
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || a.startTime.localeCompare(b.startTime))
    .slice(0, 100);

  res.json({
    calendarDays: Array.from(dayMap.values()),
    matchingActivities,
  });
});

apiRouter.get('/history/day/:date', requireAuth, (req: AuthRequest, res: Response) => {
  const { date } = req.params;
  if (!dateRegex.test(date)) {
    res.status(400).json({ error: 'Invalid date format' });
    return;
  }
  const db = loadDb();
  const routine = db.dailyRoutines.find((r) => r.userId === req.userId && r.date === date) || null;
  const activities = db.activities
    .filter((a) => a.userId === req.userId && a.date === date)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.startTime.localeCompare(b.startTime));
  const sessions = db.activitySessions.filter((s) => s.userId === req.userId && s.date === date);
  const reflection = db.reflections.find((r) => r.userId === req.userId && r.date === date) || null;
  const stats = computeDayStats(activities, date);

  res.json({ routine, activities, sessions, reflection, stats });
});

// ==================== DATA EXPORT ====================
apiRouter.get('/export', requireAuth, (req: AuthRequest, res: Response) => {
  const db = loadDb();
  const user = db.users.find((u) => u.id === req.userId);
  if (!user) return void res.status(404).json({ error: 'User not found' });

  const payload = {
    exportedAt: new Date().toISOString(),
    profile: sanitizeUser(user),
    settings: db.userSettings.find((s) => s.userId === req.userId) || null,
    categories: db.categories.filter((c) => c.userId === req.userId),
    dailyRoutines: db.dailyRoutines.filter((r) => r.userId === req.userId),
    activities: db.activities.filter((a) => a.userId === req.userId),
    activitySessions: db.activitySessions.filter((s) => s.userId === req.userId),
    routineTemplates: db.routineTemplates.filter((t) => t.userId === req.userId),
    reflections: db.reflections.filter((r) => r.userId === req.userId),
    goals: db.goals.filter((g) => g.userId === req.userId),
    habits: db.habits.filter((h) => h.userId === req.userId),
    habitLogs: db.habitLogs.filter((l) => l.userId === req.userId),
  };
  res.json(payload);
});
