import React, { useEffect, useRef } from 'react';
import { AuthGate } from './components/AuthGate';
import { Layout } from './components/Layout';
import { AnalyticsPage } from './features/analytics/AnalyticsPage';
import { DietPage } from './features/diet/DietPage';
import { FoodsPage } from './features/foods/FoodsPage';
import { WaterPage } from './features/water/WaterPage';
import { WorkoutPage } from './features/workout/WorkoutPage';
import { AppProvider, useApp, type ActiveTab } from './store/AppContext';

const MainShell: React.FC = () => {
  const {
    authReady,
    isCloudBackendConfigured,
    user,
    localGuestMode,
    activeTab,
    pendingMealDraft,
    loading,
  } = useApp();

  const tabScrollRef = useRef<Record<ActiveTab, number>>({
    diet: 0,
    foods: 0,
    water: 0,
    workout: 0,
    analytics: 0,
  });
  const prevTabRef = useRef<ActiveTab>(activeTab);

  useEffect(() => {
    const prevTab = prevTabRef.current;
    if (prevTab !== activeTab) {
      tabScrollRef.current[prevTab] = window.scrollY;
      prevTabRef.current = activeTab;
      const targetTop =
        activeTab === 'foods' && pendingMealDraft
          ? 0
          : tabScrollRef.current[activeTab] ?? 0;
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: targetTop, behavior: 'auto' });
      });
    }
  }, [activeTab, pendingMealDraft]);

  if (!authReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#F8F5F0] text-sm text-[#655E55]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#E8E0D5] border-t-[#5C7C5E]" />
        <span>正在连接服务器与检查登录状态...</span>
      </div>
    );
  }

  const isAuthenticatedOrGuest =
    user !== null || (!isCloudBackendConfigured && localGuestMode);

  if (!isAuthenticatedOrGuest) {
    return <AuthGate />;
  }

  if (loading) {
    return (
      <Layout>
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-sm text-[#655E55]">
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
      <div className={activeTab === 'water' ? '' : 'hidden'}>
        <WaterPage />
      </div>
      <div className={activeTab === 'workout' ? '' : 'hidden'}>
        <WorkoutPage />
      </div>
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
