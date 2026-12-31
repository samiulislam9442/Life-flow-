import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiFetch, setInMemoryToken } from '../lib/api.ts';
import { getLocalTodayStr } from '../lib/time.ts';
import type {
  Activity,
  Category,
  ThemePreference,
  UserProfile,
  UserSettings,
} from '../types/lifeflow.ts';
import { useToast } from './ToastContext.tsx';

interface AuthContextValue {
  user: UserProfile | null;
  settings: UserSettings | null;
  categories: Category[];
  loading: boolean;
  isDark: boolean;
  todayStr: string;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, displayName: string, password: string) => Promise<void>;
  loginDemo: () => Promise<void>;
  logout: () => Promise<void>;
  refreshCategories: () => Promise<void>;
  updateSettingsState: (next: UserSettings) => void;
  updateUserState: (next: UserProfile) => void;
  toggleTheme: () => Promise<void>;
  dataRevision: number;
  bumpRevision: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function resolveDark(pref: ThemePreference): boolean {
  if (pref === 'dark') return true;
  if (pref === 'light') return false;
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { showToast } = useToast();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [guestTheme, setGuestTheme] = useState<ThemePreference>('light');
  const [dataRevision, setDataRevision] = useState(0);

  const notifiedRemindersRef = useRef<Set<string>>(new Set());

  const bumpRevision = useCallback(() => {
    setDataRevision((r) => r + 1);
  }, []);

  const themePref: ThemePreference = settings?.theme ?? guestTheme;
  const isDark = resolveDark(themePref);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const refreshCategories = useCallback(async () => {
    try {
      const res = await apiFetch<{ categories: Category[] }>('/api/categories');
      setCategories(res.categories);
    } catch {
      // Ignore if unauthenticated
    }
  }, []);

  // Initial session restore on mount / browser refresh
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await apiFetch<{ user: UserProfile; settings: UserSettings }>('/api/auth/me');
        if (!mounted) return;
        setUser(res.user);
        setSettings(res.settings);
        await refreshCategories();
      } catch {
        // Not signed in yet
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [refreshCategories]);

  // Optional browser reminders when enabled and permitted
  useEffect(() => {
    if (!user || !settings?.notificationsEnabled) return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;

    const checkReminders = async () => {
      try {
        const today = getLocalTodayStr(settings.timezone);
        const data = await apiFetch<{ activities: Activity[] }>(`/api/routines?date=${today}`);
        const now = new Date();
        const nowMins = now.getHours() * 60 + now.getMinutes();

        if (settings.notifyUpcoming) {
          for (const act of data.activities) {
            if (act.status !== 'planned' || act.isUnscheduled) continue;
            const [h, m] = act.startTime.split(':').map(Number);
            const startMins = h * 60 + m;
            const diff = startMins - nowMins;
            const key = `${today}-upcoming-${act.id}`;
            if (diff > 0 && diff <= settings.reminderLeadMinutes && !notifiedRemindersRef.current.has(key)) {
              notifiedRemindersRef.current.add(key);
              new Notification('Upcoming Activity — LifeFlow', {
                body: `${act.title} starts in ${diff} min (${act.startTime})`,
              });
            }
          }
        }

        if (settings.notifyReflection && now.getHours() >= 21) {
          const refKey = `${today}-reflection`;
          if (!notifiedRemindersRef.current.has(refKey)) {
            notifiedRemindersRef.current.add(refKey);
            new Notification('Daily Reflection — LifeFlow', {
              body: 'Take 5 minutes to review your wins, mistakes, and plan tomorrow.',
            });
          }
        }
      } catch {
        // Silent background check
      }
    };

    const interval = setInterval(checkReminders, 60000);
    return () => clearInterval(interval);
  }, [user, settings]);

  const login = async (email: string, password: string) => {
    const res = await apiFetch<{ user: UserProfile; settings: UserSettings; sessionToken: string }>(
      '/api/auth/login',
      { method: 'POST', body: JSON.stringify({ email, password }) }
    );
    setInMemoryToken(res.sessionToken);
    setUser(res.user);
    setSettings(res.settings);
    await refreshCategories();
    bumpRevision();
  };

  const register = async (email: string, displayName: string, password: string) => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const res = await apiFetch<{ user: UserProfile; settings: UserSettings; sessionToken: string }>(
      '/api/auth/register',
      { method: 'POST', body: JSON.stringify({ email, displayName, password, timezone: tz }) }
    );
    setInMemoryToken(res.sessionToken);
    setUser(res.user);
    setSettings(res.settings);
    await refreshCategories();
    bumpRevision();
  };

  const loginDemo = async () => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const today = getLocalTodayStr(tz);
    const res = await apiFetch<{ user: UserProfile; settings: UserSettings; sessionToken: string }>(
      '/api/auth/demo',
      { method: 'POST', body: JSON.stringify({ today, timezone: tz }) }
    );
    setInMemoryToken(res.sessionToken);
    setUser(res.user);
    setSettings(res.settings);
    await refreshCategories();
    bumpRevision();
  };

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setInMemoryToken(null);
    setUser(null);
    setSettings(null);
    setCategories([]);
  };

  const toggleTheme = async () => {
    const nextTheme: ThemePreference = isDark ? 'light' : 'dark';
    if (!settings) {
      setGuestTheme(nextTheme);
      return;
    }
    const optimistic = { ...settings, theme: nextTheme };
    setSettings(optimistic);
    try {
      const res = await apiFetch<{ settings: UserSettings }>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(optimistic),
      });
      setSettings(res.settings);
    } catch {
      // Keep UI responsive
    }
  };

  const todayStr = getLocalTodayStr(settings?.timezone);

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        categories,
        loading,
        isDark,
        todayStr,
        login,
        register,
        loginDemo,
        logout,
        refreshCategories,
        updateSettingsState: setSettings,
        updateUserState: setUser,
        toggleTheme,
        dataRevision,
        bumpRevision,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
