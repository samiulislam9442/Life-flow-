/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useState } from 'react';
import { ToastProvider } from './context/ToastContext.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { AuthScreen } from './components/AuthScreen.tsx';
import { AppShell, type NavSection } from './components/AppShell.tsx';
import { ActivityModal } from './components/ActivityModal.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { DailyRoutinePage } from './pages/DailyRoutinePage.tsx';
import { RunningActivityPage } from './pages/RunningActivityPage.tsx';
import { CategoriesPage } from './pages/CategoriesPage.tsx';
import { GoalsHabitsPage } from './pages/GoalsHabitsPage.tsx';
import { ReflectionPage } from './pages/ReflectionPage.tsx';
import { AnalyticsPage } from './pages/AnalyticsPage.tsx';
import { HistoryPage } from './pages/HistoryPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import type { Activity } from './types/lifeflow.ts';

function AppContent() {
  const { user, loading, todayStr, bumpRevision } = useAuth();
  const [section, setSection] = useState<NavSection>('dashboard');
  const [quickModalOpen, setQuickModalOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="space-y-3 text-center">
          <div className="w-8 h-8 rounded-lg bg-[#0D904F] mx-auto animate-pulse" />
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading LifeFlow workspace...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const openQuickAdd = () => {
    setEditingActivity(null);
    setQuickModalOpen(true);
  };

  const openEditActivity = (act: Activity) => {
    setEditingActivity(act);
    setQuickModalOpen(true);
  };

  return (
    <>
      <AppShell activeSection={section} onNavigate={setSection} onQuickAdd={openQuickAdd}>
        {section === 'dashboard' && (
          <DashboardPage
            onQuickAdd={openQuickAdd}
            onEditActivity={openEditActivity}
            onNavigate={setSection}
          />
        )}
        {section === 'routine' && <DailyRoutinePage />}
        {section === 'running' && <RunningActivityPage />}
        {section === 'categories' && <CategoriesPage />}
        {section === 'goals' && <GoalsHabitsPage />}
        {section === 'reflection' && <ReflectionPage />}
        {section === 'analytics' && <AnalyticsPage />}
        {section === 'history' && <HistoryPage />}
        {section === 'settings' && <SettingsPage />}
      </AppShell>

      <ActivityModal
        open={quickModalOpen}
        date={editingActivity?.date || todayStr}
        initialActivity={editingActivity}
        onClose={() => setQuickModalOpen(false)}
        onSaved={bumpRevision}
      />
    </>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ToastProvider>
  );
}
