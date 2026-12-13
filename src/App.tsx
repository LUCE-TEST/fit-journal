import React from 'react';
import { AuthGate } from './components/AuthGate';
import { Layout } from './components/Layout';
import { AnalyticsPage } from './features/analytics/AnalyticsPage';
import { DietPage } from './features/diet/DietPage';
import { FoodsPage } from './features/foods/FoodsPage';
import { WorkoutPage } from './features/workout/WorkoutPage';
import { isSupabaseConfigured } from './services/supabaseClient';
import { AppProvider, useApp } from './store/AppContext';

const MainShell: React.FC = () => {
  const { authReady, user, localGuestMode, activeTab, loading } = useApp();

  if (!authReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#F8F5F0] text-sm text-[#7A7066]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#E8E0D5] border-t-[#5C7C5E]" />
        <span>正在检查登录状态...</span>
      </div>
    );
  }

  const isAuthenticatedOrGuest =
    user !== null || (!isSupabaseConfigured && localGuestMode);

  if (!isAuthenticatedOrGuest) {
    return <AuthGate />;
  }

  if (loading) {
    return (
      <Layout>
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-sm text-[#7A7066]">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#E8E0D5] border-t-[#5C7C5E]" />
          <span>正在同步轻步健身云端数据...</span>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      {activeTab === 'diet' && <DietPage />}
      {activeTab === 'foods' && <FoodsPage />}
      {activeTab === 'workout' && <WorkoutPage />}
      {activeTab === 'analytics' && <AnalyticsPage />}
    </Layout>
  );
};

export const App: React.FC = () => {
  return (
    <AppProvider>
      <MainShell />
    </AppProvider>
  );
};

export default App;
