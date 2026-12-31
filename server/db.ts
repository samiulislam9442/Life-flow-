import { PrismaClient } from '@prisma/client';
import type { LifeFlowDatabase } from '../src/types/lifeflow.js';

const g = globalThis as unknown as { prisma?: PrismaClient };
const prisma = g.prisma ?? (g.prisma = new PrismaClient());

// [collection name, prisma model, primary key]
const TABLES = [
  ['users', 'user', 'id'],
  ['userSettings', 'userSettings', 'userId'],
  ['categories', 'category', 'id'],
  ['dailyRoutines', 'dailyRoutine', 'id'],
  ['activities', 'activity', 'id'],
  ['routineTemplates', 'routineTemplate', 'id'],
  ['reflections', 'reflection', 'id'],
  ['goals', 'goal', 'id'],
  ['habits', 'habit', 'id'],
  ['habitLogs', 'habitLog', 'id'],
] as const;

export interface Scope {
  userId?: string;
  email?: string;
}

/** Loads only the rows belonging to the requested user(s). */
export async function loadDb(scope: Scope): Promise<LifeFlowDatabase> {
  const or: object[] = [];
  if (scope.userId) or.push({ id: scope.userId });
  if (scope.email) or.push({ email: scope.email });
  const users = or.length ? await prisma.user.findMany({ where: { OR: or } }) : [];
  const ids = users.map((u) => u.id);
  const data: any = { users };
  await Promise.all(
    TABLES.slice(1).map(async ([name, model]) => {
      data[name] = ids.length ? await (prisma as any)[model].findMany({ where: { userId: { in: ids } } }) : [];
    })
  );
  return data as LifeFlowDatabase;
}

const snapshot = (rows: any[], key: string) => new Map<string, string>(rows.map((r) => [r[key], JSON.stringify(r)]));

/** Runs fn on the loaded rows, then saves only what changed, in one transaction. */
export async function mutateDb<T>(scope: Scope, fn: (db: LifeFlowDatabase) => T): Promise<T> {
  const db = (await loadDb(scope)) as any;
  const before = TABLES.map(([name, , key]) => snapshot(db[name], key));
  const result = fn(db);
  const ops: any[] = [];
  TABLES.forEach(([name, model, key], i) => {
    const table = (prisma as any)[model];
    const old = before[i];
    const now = snapshot(db[name], key);
    const removed = [...old.keys()].filter((id) => !now.has(id));
    if (removed.length) ops.push(table.deleteMany({ where: { [key]: { in: removed } } }));
    const added = db[name].filter((r: any) => !old.has(r[key]));
    if (added.length) ops.push(table.createMany({ data: added }));
    for (const r of db[name]) {
      if (old.has(r[key]) && old.get(r[key]) !== now.get(r[key])) {
        ops.push(table.update({ where: { [key]: r[key] }, data: r }));
      }
    }
  });
  if (ops.length) await prisma.$transaction(ops);
  return result;
}
