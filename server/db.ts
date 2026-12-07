import fs from 'fs';
import path from 'path';
import type { LifeFlowDatabase } from '../src/types/lifeflow.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_DIR, 'lifeflow-store.json');

const EMPTY_DB: LifeFlowDatabase = {
  users: [],
  userSettings: [],
  categories: [],
  dailyRoutines: [],
  activities: [],
  activitySessions: [],
  routineTemplates: [],
  reflections: [],
  goals: [],
  habits: [],
  habitLogs: [],
};

let cache: LifeFlowDatabase | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadDb(): LifeFlowDatabase {
  if (cache) return cache;
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    cache = structuredClone(EMPTY_DB);
    saveDb(cache);
    return cache;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LifeFlowDatabase>;
    cache = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      userSettings: Array.isArray(parsed.userSettings) ? parsed.userSettings : [],
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      dailyRoutines: Array.isArray(parsed.dailyRoutines) ? parsed.dailyRoutines : [],
      activities: Array.isArray(parsed.activities) ? parsed.activities : [],
      activitySessions: Array.isArray(parsed.activitySessions) ? parsed.activitySessions : [],
      routineTemplates: Array.isArray(parsed.routineTemplates) ? parsed.routineTemplates : [],
      reflections: Array.isArray(parsed.reflections) ? parsed.reflections : [],
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
      habits: Array.isArray(parsed.habits) ? parsed.habits : [],
      habitLogs: Array.isArray(parsed.habitLogs) ? parsed.habitLogs : [],
    };
    return cache;
  } catch (err) {
    console.error('Failed to load database file, initializing fresh store:', err);
    cache = structuredClone(EMPTY_DB);
    return cache;
  }
}

export function saveDb(db: LifeFlowDatabase): void {
  ensureDataDir();
  cache = db;
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function mutateDb<T>(fn: (db: LifeFlowDatabase) => T): T {
  const db = loadDb();
  const result = fn(db);
  saveDb(db);
  return result;
}
