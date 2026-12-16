import React, { useLayoutEffect } from 'react';
import { AuthGate } from './components/AuthGate';
import { Layout } from './components/Layout';
import { AnalyticsPage } from './features/analytics/AnalyticsPage';
import { DietPage } from './features/diet/DietPage';
import { FoodsPage } from './features/foods/FoodsPage';
import { WaterPage } from './features/water/WaterPage';
import { WorkoutPage } from './features/workout/WorkoutPage';
import { AppProvider, useApp } from './store/AppContext';

const MainShell: React.FC = () => {
  const {
    authReady,
    isCloudBackendConfigured,
    user,
    localGuestMode,
    activeTab,
    getTabScrollY,
    loading,
  } = useApp();

  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    const targetY = getTabScrollY(activeTab);
    window.scrollTo({ top: targetY, behavior: 'auto' });
  }, [activeTab, getTabScrollY]);

  if (!authReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-canvas text-sm text-muted">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" />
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
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-sm text-muted">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" />
          <span>正在同步轻步健身云端数据...</span>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      {activeTab === 'diet' && (
        <div className="page-enter">
          <DietPage />
        </div>
      )}
      {activeTab === 'foods' && (
        <div className="page-enter">
          <FoodsPage />
        </div>
      )}
      {/* 喝水与爬楼保持挂载，切页时计时与提醒不中断；display 切换会重放入场动画 */}
      <div className={activeTab === 'water' ? 'page-enter' : 'hidden'}>
        <WaterPage />
      </div>
      <div className={activeTab === 'workout' ? 'page-enter' : 'hidden'}>
        <WorkoutPage />
      </div>
      {activeTab === 'analytics' && (
        <div className="page-enter">
          <AnalyticsPage />
        </div>
      )}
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
