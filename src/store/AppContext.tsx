import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { User } from '@supabase/supabase-js';
import { todayString } from '../lib/date';
import { calculateMacroTargets } from '../lib/formula/evaluator';
import {
  LocalRepository,
  SupabaseRepository,
  type AppDataSnapshot,
  type DataRepository,
} from '../services/repository';
import {
  createStarterFoods,
  createStarterFormulas,
  createStarterProfile,
} from '../services/seedData';
import { isSupabaseConfigured, supabase } from '../services/supabaseClient';
import type {
  DietFormula,
  ExportBackupData,
  FoodItem,
  MacroTargets,
  MealLog,
  WorkoutLog,
} from '../types/domain';

export type ActiveTab = 'diet' | 'foods' | 'workout' | 'analytics';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface AppContextValue extends AppDataSnapshot {
  loading: boolean;
  syncMode: 'cloud' | 'local';
  user: User | null;
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  activeFormula: DietFormula | null;
  todayMacroTargets: MacroTargets;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  refreshData: () => Promise<void>;
  updateWeight: (weightKg: number, logDate?: string, notes?: string) => Promise<void>;
  updateTargetWeight: (targetWeightKg: number) => Promise<void>;
  setActiveFormula: (formulaId: string) => Promise<void>;
  saveFormula: (
    input: Omit<DietFormula, 'id' | 'createdAt'>,
    editId?: string
  ) => Promise<DietFormula>;
  deleteFormula: (id: string) => Promise<void>;
  saveFood: (
    input: Omit<FoodItem, 'id' | 'createdAt'>,
    editId?: string
  ) => Promise<FoodItem>;
  deleteFood: (id: string) => Promise<void>;
  togglePlannedFood: (foodId: string) => Promise<void>;
  setPlannedFoods: (foodIds: string[]) => Promise<void>;
  clearPlannedFoods: () => Promise<void>;
  addMealLog: (input: Omit<MealLog, 'id' | 'createdAt'>) => Promise<MealLog>;
  deleteMealLog: (id: string) => Promise<void>;
  addWorkoutLog: (
    input: Omit<WorkoutLog, 'id' | 'createdAt'>
  ) => Promise<WorkoutLog>;
  deleteWorkoutLog: (id: string) => Promise<void>;
  exportBackupJson: () => string;
  importBackupJson: (jsonText: string) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('diet');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [snapshot, setSnapshot] = useState<AppDataSnapshot>(() => ({
    profile: createStarterProfile(),
    formulas: createStarterFormulas(),
    foods: createStarterFoods(),
    mealLogs: [],
    workoutLogs: [],
    weightLogs: [],
  }));

  const showToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'success') => {
      const id = Date.now();
      setToast({ id, text, tone });
      window.setTimeout(() => {
        setToast((cur) => (cur?.id === id ? null : cur));
      }, 3200);
    },
    []
  );

  // 监听 Supabase Auth 会话状态
  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setUser(data.session?.user ?? null);
      setAuthReady(true);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const syncMode: 'cloud' | 'local' = user && supabase ? 'cloud' : 'local';

  const repo: DataRepository = useMemo(() => {
    if (user && supabase) {
      return new SupabaseRepository(user.id);
    }
    return new LocalRepository();
  }, [user]);

  const refreshData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await repo.loadAll();
      setSnapshot(data);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : '数据加载失败，请稍后重试',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [repo, showToast]);

  useEffect(() => {
    if (!authReady) return;
    void refreshData();
  }, [authReady, refreshData]);

  // 云端 Realtime 自动同步
  useEffect(() => {
    if (!authReady || !repo.subscribeChanges) return;
    const unsubscribe = repo.subscribeChanges(() => {
      void repo.loadAll().then(setSnapshot).catch(() => undefined);
    });
    return unsubscribe;
  }, [authReady, repo]);

  const updateWeight = useCallback(
    async (weightKg: number, logDate: string = todayString(), notes = '') => {
      const wLog = await repo.upsertWeightLog({ logDate, weightKg, notes });
      let nextProfile = snapshot.profile;
      if (logDate >= todayString() || snapshot.weightLogs.length === 0) {
        nextProfile = await repo.saveProfile({ currentWeightKg: weightKg });
      }
      setSnapshot((prev) => {
        const exists = prev.weightLogs.some((item) => item.id === wLog.id || item.logDate === wLog.logDate);
        const nextWeights = exists
          ? prev.weightLogs.map((item) =>
              item.logDate === wLog.logDate ? wLog : item
            )
          : [...prev.weightLogs, wLog].sort((a, b) =>
              a.logDate.localeCompare(b.logDate)
            );
        return {
          ...prev,
          profile: nextProfile,
          weightLogs: nextWeights,
        };
      });
      showToast(`已记录体重 ${weightKg} kg`);
    },
    [repo, showToast, snapshot.profile, snapshot.weightLogs.length]
  );

  const updateTargetWeight = useCallback(
    async (targetWeightKg: number) => {
      const nextProfile = await repo.saveProfile({ targetWeightKg });
      setSnapshot((prev) => ({ ...prev, profile: nextProfile }));
      showToast(`已更新目标体重为 ${targetWeightKg} kg`);
    },
    [repo, showToast]
  );

  const setActiveFormula = useCallback(
    async (formulaId: string) => {
      const nextProfile = await repo.saveProfile({ activeFormulaId: formulaId });
      setSnapshot((prev) => ({ ...prev, profile: nextProfile }));
      showToast('已切换当前饮食公式');
    },
    [repo, showToast]
  );

  const saveFormula = useCallback(
    async (
      input: Omit<DietFormula, 'id' | 'createdAt'>,
      editId?: string
    ): Promise<DietFormula> => {
      if (editId) {
        const updated = await repo.updateFormula(editId, input);
        setSnapshot((prev) => ({
          ...prev,
          formulas: prev.formulas.map((f) => (f.id === editId ? updated : f)),
        }));
        showToast('已更新公式');
        return updated;
      }
      const created = await repo.createFormula(input);
      const nextProfile = await repo.saveProfile({ activeFormulaId: created.id });
      setSnapshot((prev) => ({
        ...prev,
        profile: nextProfile,
        formulas: [created, ...prev.formulas],
      }));
      showToast(`已创建并启用公式「${created.name}」`);
      return created;
    },
    [repo, showToast]
  );

  const deleteFormula = useCallback(
    async (id: string) => {
      await repo.deleteFormula(id);
      setSnapshot((prev) => {
        const remaining = prev.formulas.filter((f) => f.id !== id);
        const nextActive =
          prev.profile.activeFormulaId === id
            ? remaining[0]?.id ?? null
            : prev.profile.activeFormulaId;
        return {
          ...prev,
          formulas: remaining,
          profile: { ...prev.profile, activeFormulaId: nextActive },
        };
      });
      showToast('已删除公式', 'info');
    },
    [repo, showToast]
  );

  const saveFood = useCallback(
    async (
      input: Omit<FoodItem, 'id' | 'createdAt'>,
      editId?: string
    ): Promise<FoodItem> => {
      if (editId) {
        const updated = await repo.updateFood(editId, input);
        setSnapshot((prev) => ({
          ...prev,
          foods: prev.foods.map((f) => (f.id === editId ? updated : f)),
        }));
        showToast(`已更新「${updated.name}」`);
        return updated;
      }
      const created = await repo.createFood(input);
      setSnapshot((prev) => ({
        ...prev,
        foods: [created, ...prev.foods],
      }));
      showToast(`已收入食物库：${created.name}`);
      return created;
    },
    [repo, showToast]
  );

  const deleteFood = useCallback(
    async (id: string) => {
      await repo.deleteFood(id);
      const nextPlanned = snapshot.profile.plannedFoodIds.filter(
        (fid) => fid !== id
      );
      if (nextPlanned.length !== snapshot.profile.plannedFoodIds.length) {
        await repo.saveProfile({ plannedFoodIds: nextPlanned }).catch(() => undefined);
      }
      setSnapshot((prev) => ({
        ...prev,
        foods: prev.foods.filter((f) => f.id !== id),
        profile: {
          ...prev.profile,
          plannedFoodIds: prev.profile.plannedFoodIds.filter((fid) => fid !== id),
        },
      }));
      showToast('已从食物库移除', 'info');
    },
    [repo, showToast, snapshot.profile.plannedFoodIds]
  );

  const setPlannedFoods = useCallback(
    async (foodIds: string[]) => {
      const unique = Array.from(new Set(foodIds));
      const nextProfile = await repo.saveProfile({ plannedFoodIds: unique });
      setSnapshot((prev) => ({ ...prev, profile: nextProfile }));
    },
    [repo]
  );

  const togglePlannedFood = useCallback(
    async (foodId: string) => {
      const current = snapshot.profile.plannedFoodIds ?? [];
      const exists = current.includes(foodId);
      const next = exists
        ? current.filter((id) => id !== foodId)
        : [...current, foodId];
      await setPlannedFoods(next);
    },
    [setPlannedFoods, snapshot.profile.plannedFoodIds]
  );

  const clearPlannedFoods = useCallback(async () => {
    await setPlannedFoods([]);
    showToast('已清空今日食材标记', 'info');
  }, [setPlannedFoods, showToast]);

  const addMealLog = useCallback(
    async (input: Omit<MealLog, 'id' | 'createdAt'>): Promise<MealLog> => {
      const created = await repo.createMealLog(input);
      setSnapshot((prev) => ({
        ...prev,
        mealLogs: [created, ...prev.mealLogs],
      }));
      showToast(`已记录：${created.foodNameSnapshot}`);
      return created;
    },
    [repo, showToast]
  );

  const deleteMealLog = useCallback(
    async (id: string) => {
      await repo.deleteMealLog(id);
      setSnapshot((prev) => ({
        ...prev,
        mealLogs: prev.mealLogs.filter((m) => m.id !== id),
      }));
      showToast('已删除饮食记录', 'info');
    },
    [repo, showToast]
  );

  const addWorkoutLog = useCallback(
    async (input: Omit<WorkoutLog, 'id' | 'createdAt'>): Promise<WorkoutLog> => {
      const created = await repo.createWorkoutLog(input);
      setSnapshot((prev) => ({
        ...prev,
        workoutLogs: [created, ...prev.workoutLogs],
      }));
      const mins = Math.max(1, Math.round(created.durationSeconds / 60));
      showToast(`已打卡爬楼梯 ${mins} 分钟`);
      return created;
    },
    [repo, showToast]
  );

  const deleteWorkoutLog = useCallback(
    async (id: string) => {
      await repo.deleteWorkoutLog(id);
      setSnapshot((prev) => ({
        ...prev,
        workoutLogs: prev.workoutLogs.filter((w) => w.id !== id),
      }));
      showToast('已删除运动记录', 'info');
    },
    [repo, showToast]
  );

  const exportBackupJson = useCallback(() => {
    const data: ExportBackupData = {
      version: 1,
      exportedAt: new Date().toISOString(),
      ...snapshot,
    };
    return JSON.stringify(data, null, 2);
  }, [snapshot]);

  const importBackupJson = useCallback(
    async (jsonText: string) => {
      const parsed = JSON.parse(jsonText) as ExportBackupData;
      if (parsed.version !== 1 || !parsed.profile) {
        throw new Error('备份文件格式不正确');
      }
      await repo.importBackup(parsed);
      await refreshData();
      showToast('备份数据导入成功');
    },
    [refreshData, repo, showToast]
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      if (!supabase) throw new Error('尚未配置 Supabase 环境变量');
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      showToast('登录成功，正在同步云端数据');
    },
    [showToast]
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string) => {
      if (!supabase) throw new Error('尚未配置 Supabase 环境变量');
      const { error } = await supabase.auth.signUp({ email, password });
      if (error) throw error;
      showToast('注册成功！若开启了邮箱验证请查收邮件', 'info');
    },
    [showToast]
  );

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    showToast('已退出云端账号，切换回本地模式', 'info');
  }, [showToast]);

  const activeFormula = useMemo(() => {
    return (
      snapshot.formulas.find((f) => f.id === snapshot.profile.activeFormulaId) ??
      snapshot.formulas[0] ??
      null
    );
  }, [snapshot.formulas, snapshot.profile.activeFormulaId]);

  const todayMacroTargets: MacroTargets = useMemo(() => {
    if (!activeFormula) {
      return { carbsG: 130, proteinG: 117, fatG: 46, caloriesKcal: 1402 };
    }
    try {
      return calculateMacroTargets(activeFormula, snapshot.profile.currentWeightKg);
    } catch {
      return { carbsG: 130, proteinG: 117, fatG: 46, caloriesKcal: 1402 };
    }
  }, [activeFormula, snapshot.profile.currentWeightKg]);

  const value: AppContextValue = {
    ...snapshot,
    loading,
    syncMode,
    user,
    activeTab,
    setActiveTab,
    activeFormula,
    todayMacroTargets,
    toast,
    showToast,
    refreshData,
    updateWeight,
    updateTargetWeight,
    setActiveFormula,
    saveFormula,
    deleteFormula,
    saveFood,
    deleteFood,
    togglePlannedFood,
    setPlannedFoods,
    clearPlannedFoods,
    addMealLog,
    deleteMealLog,
    addWorkoutLog,
    deleteWorkoutLog,
    exportBackupJson,
    importBackupJson,
    signInWithEmail,
    signUpWithEmail,
    signOut,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp 必须在 AppProvider 内调用');
  return ctx;
}
