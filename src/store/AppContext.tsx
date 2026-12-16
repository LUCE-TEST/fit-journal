import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { User } from '@supabase/supabase-js';
import { formatDisplayDate, todayString } from '../lib/date';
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
import {
  SelfHostedRepository,
  probeSelfHostedBackend,
  selfHostedGetMe,
  selfHostedLogin,
  selfHostedRegister,
  selfHostedSignOut,
  type SelfHostedUser,
} from '../services/selfHostedClient';
import { isSupabaseConfigured, supabase } from '../services/supabaseClient';
import {
  MASTER_FOOD_CATALOG,
  type MasterFoodEntry,
} from '../data/masterFoodCatalog';
import {
  MEAL_LABELS,
  type DietFormula,
  type ExportBackupData,
  type FoodCategory,
  type FoodItem,
  type MacroTargets,
  type MealLog,
  type MealType,
  type PendingMealDraft,
  type SavedDietPlan,
  type UserProfile,
  type WaterLog,
  type WorkoutLog,
} from '../types/domain';

export type ActiveTab = 'diet' | 'foods' | 'water' | 'workout' | 'analytics';
export type FoodsViewMode = 'mine' | 'master';
export type DietPlanSourceMode = 'smart' | 'marked';

export type BackendProvider = 'selfhosted' | 'supabase' | 'local';
export type AuthUser = User | SelfHostedUser;

export interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
  action?: ToastAction;
}

interface AppContextValue extends AppDataSnapshot {
  authReady: boolean;
  backendProvider: BackendProvider;
  isCloudBackendConfigured: boolean;
  localGuestMode: boolean;
  loading: boolean;
  syncing: boolean;
  lastSyncedAt: string | null;
  hasLocalDraftData: boolean;
  syncMode: 'cloud' | 'local';
  user: AuthUser | null;
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  getTabScrollY: (tab: ActiveTab) => number;
  selectedDietDate: string;
  setSelectedDietDate: (date: string | ((prev: string) => string)) => void;
  dietPlannerOpen: boolean;
  setDietPlannerOpen: (open: boolean) => void;
  pendingMealDraft: PendingMealDraft | null;
  pendingFoodsAction: 'ocr' | 'manual' | null;
  clearPendingFoodsAction: () => void;
  startAddFoodFromMealDraft: (
    draft: { logDate: string; mealType: MealType; searchKeyword: string },
    action: 'ocr' | 'manual'
  ) => void;
  completeMealDraftWithFood: (food: FoodItem) => void;
  returnToMealDraft: () => void;
  clearPendingMealDraft: () => void;
  savedPlans: Record<string, SavedDietPlan>;
  saveDailyPlan: (plan: SavedDietPlan) => void;
  removeDailyPlan: (logDate: string) => void;
  markDailyPlanConfirmed: (logDate: string, mealIds: string[]) => void;
  foodsView: FoodsViewMode;
  setFoodsView: (view: FoodsViewMode) => void;
  foodsCatalogCategory: 'all' | FoodCategory;
  setFoodsCatalogCategory: (cat: 'all' | FoodCategory) => void;
  dietPlanSource: DietPlanSourceMode;
  setDietPlanSource: (source: DietPlanSourceMode) => void;
  openMasterCatalog: (category?: 'all' | FoodCategory) => void;
  openDietPlanner: (source?: DietPlanSourceMode) => void;
  activeFormula: DietFormula | null;
  todayMacroTargets: MacroTargets;
  toast: ToastMessage | null;
  showToast: (
    text: string,
    tone?: ToastMessage['tone'],
    action?: ToastAction
  ) => void;
  dismissToast: () => void;
  refreshData: (silent?: boolean) => Promise<void>;
  syncNow: () => Promise<void>;
  enterLocalGuestMode: () => void;
  exitLocalGuestMode: () => void;
  migrateLocalDataToCloud: () => Promise<void>;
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
  pullFoodsFromCatalog: (
    items: Omit<FoodItem, 'id' | 'createdAt'>[]
  ) => Promise<number>;
  deleteFood: (id: string) => Promise<void>;
  saveMasterFood: (
    input: Omit<MasterFoodEntry, 'id'>,
    editId?: string
  ) => Promise<MasterFoodEntry>;
  deleteMasterFood: (id: string) => Promise<void>;
  resetMasterFoods: () => Promise<void>;
  updateWaterSettings: (patch: Partial<UserProfile>) => Promise<void>;
  addWaterLog: (amountMl: number, logDate?: string, note?: string) => Promise<WaterLog>;
  deleteWaterLog: (id: string) => Promise<void>;
  togglePlannedFood: (foodId: string) => Promise<void>;
  setPlannedFoods: (foodIds: string[]) => Promise<void>;
  clearPlannedFoods: () => Promise<void>;
  addMealLog: (
    input: Omit<MealLog, 'id' | 'createdAt'>,
    options?: { silent?: boolean }
  ) => Promise<MealLog>;
  addMealLogsBatch: (
    items: Omit<MealLog, 'id' | 'createdAt'>[],
    summaryLabel: string
  ) => Promise<MealLog[]>;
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

function formatAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('Invalid login credentials')) {
    return '邮箱或密码不正确，请检查后重试';
  }
  if (msg.includes('Email not confirmed')) {
    return '该邮箱尚未完成验证，请先前往邮箱点击确认链接';
  }
  if (msg.includes('User already registered')) {
    return '该邮箱已注册，请直接切换到「账号登录」';
  }
  if (msg.includes('Password should be at least')) {
    return '密码长度至少需要 6 位';
  }
  return msg || '账号操作失败，请稍后重试';
}

const SAVED_PLANS_STORAGE_KEY = 'fitjournal_saved_plans_v1';

function readSavedPlansFromStorage(): Record<string, SavedDietPlan> {
  try {
    const raw = localStorage.getItem(SAVED_PLANS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [backendProvider, setBackendProvider] = useState<BackendProvider>(
    isSupabaseConfigured ? 'supabase' : 'local'
  );
  const [authReady, setAuthReady] = useState(false);
  const [localGuestMode, setLocalGuestMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [hasLocalDraftData, setHasLocalDraftData] = useState(() => {
    try {
      return localStorage.getItem('fitjournal_local_v1') !== null;
    } catch {
      return false;
    }
  });
  const [activeTab, setActiveTabState] = useState<ActiveTab>('diet');
  const tabScrollRef = useRef<Record<ActiveTab, number>>({
    diet: 0,
    foods: 0,
    water: 0,
    workout: 0,
    analytics: 0,
  });
  const [selectedDietDate, setSelectedDietDate] = useState<string>(() =>
    todayString()
  );
  const [dietPlannerOpen, setDietPlannerOpen] = useState(false);
  const [pendingMealDraft, setPendingMealDraft] =
    useState<PendingMealDraft | null>(null);
  const [pendingFoodsAction, setPendingFoodsAction] = useState<
    'ocr' | 'manual' | null
  >(null);
  const [savedPlans, setSavedPlans] = useState<Record<string, SavedDietPlan>>(
    () => readSavedPlansFromStorage()
  );
  const [foodsView, setFoodsView] = useState<FoodsViewMode>('mine');
  const [foodsCatalogCategory, setFoodsCatalogCategory] = useState<
    'all' | FoodCategory
  >('all');
  const [dietPlanSource, setDietPlanSource] =
    useState<DietPlanSourceMode>('smart');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const setActiveTab = useCallback(
    (nextTab: ActiveTab) => {
      if (typeof window !== 'undefined') {
        tabScrollRef.current[activeTab] = window.scrollY;
      }
      setActiveTabState(nextTab);
    },
    [activeTab]
  );

  const getTabScrollY = useCallback((tab: ActiveTab) => {
    return tabScrollRef.current[tab] ?? 0;
  }, []);

  const persistSavedPlans = useCallback(
    (updater: (prev: Record<string, SavedDietPlan>) => Record<string, SavedDietPlan>) => {
      setSavedPlans((prev) => {
        const next = updater(prev);
        try {
          localStorage.setItem(SAVED_PLANS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // 忽略存储配额异常
        }
        return next;
      });
    },
    []
  );

  const openMasterCatalog = useCallback(
    (category: 'all' | FoodCategory = 'all') => {
      setFoodsCatalogCategory(category);
      setFoodsView('master');
      setActiveTab('foods');
    },
    [setActiveTab]
  );

  const openDietPlanner = useCallback(
    (source?: DietPlanSourceMode) => {
      if (source) {
        setDietPlanSource(source);
      }
      setDietPlannerOpen(true);
      setActiveTab('diet');
    },
    [setActiveTab]
  );

  const clearPendingFoodsAction = useCallback(() => {
    setPendingFoodsAction(null);
  }, []);

  const startAddFoodFromMealDraft = useCallback(
    (
      draft: { logDate: string; mealType: MealType; searchKeyword: string },
      action: 'ocr' | 'manual'
    ) => {
      setSelectedDietDate(draft.logDate);
      setPendingMealDraft({
        logDate: draft.logDate,
        mealType: draft.mealType,
        searchKeyword: draft.searchKeyword,
        openModalAfterReturn: false,
        preselectedFoodId: null,
      });
      setFoodsView('mine');
      setPendingFoodsAction(action);
      setActiveTab('foods');
    },
    [setActiveTab]
  );

  const completeMealDraftWithFood = useCallback(
    (food: FoodItem) => {
      setPendingFoodsAction(null);
      setPendingMealDraft((prev) => {
        const targetDate = prev?.logDate ?? selectedDietDate;
        setSelectedDietDate(targetDate);
        return {
          logDate: targetDate,
          mealType: prev?.mealType ?? 'lunch',
          searchKeyword: prev?.searchKeyword ?? '',
          openModalAfterReturn: true,
          preselectedFoodId: food.id,
        };
      });
      setActiveTab('diet');
    },
    [selectedDietDate, setActiveTab]
  );

  const returnToMealDraft = useCallback(() => {
    setPendingFoodsAction(null);
    setPendingMealDraft((prev) => {
      if (!prev) return null;
      setSelectedDietDate(prev.logDate);
      return { ...prev, openModalAfterReturn: true };
    });
    setActiveTab('diet');
  }, [setActiveTab]);

  const clearPendingMealDraft = useCallback(() => {
    setPendingMealDraft(null);
  }, []);

  const [snapshot, setSnapshot] = useState<AppDataSnapshot>(() => ({
    profile: createStarterProfile(),
    formulas: createStarterFormulas(),
    foods: createStarterFoods(),
    masterFoods: [...MASTER_FOOD_CATALOG],
    mealLogs: [],
    workoutLogs: [],
    weightLogs: [],
    waterLogs: [],
  }));

  const showToast = useCallback(
    (
      text: string,
      tone: ToastMessage['tone'] = 'success',
      action?: ToastAction
    ) => {
      const id = Date.now();
      setToast({ id, text, tone, action });
      window.setTimeout(
        () => {
          setToast((cur) => (cur?.id === id ? null : cur));
        },
        action ? 6000 : 3200
      );
    },
    []
  );

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  // 探测后端类型（优先同域自建阿里云后端，其次 Supabase，最后本机模式）
  useEffect(() => {
    let mounted = true;
    let supabaseUnsub: (() => void) | undefined;

    async function initBackend() {
      const hasSelfHosted = await probeSelfHostedBackend();
      if (!mounted) return;

      if (hasSelfHosted) {
        setBackendProvider('selfhosted');
        const me = await selfHostedGetMe();
        if (!mounted) return;
        setUser(me);
        setAuthReady(true);
        return;
      }

      if (supabase) {
        setBackendProvider('supabase');
        const { data } = await supabase.auth.getSession();
        if (!mounted) return;
        setUser(data.session?.user ?? null);
        setAuthReady(true);
        const {
          data: { subscription },
        } = supabase.auth.onAuthStateChange((_event, session) => {
          setUser(session?.user ?? null);
        });
        supabaseUnsub = () => subscription.unsubscribe();
        return;
      }

      setBackendProvider('local');
      setAuthReady(true);
    }

    void initBackend();
    return () => {
      mounted = false;
      if (supabaseUnsub) supabaseUnsub();
    };
  }, []);

  const isCloudBackendConfigured =
    backendProvider === 'selfhosted' || backendProvider === 'supabase';
  const syncMode: 'cloud' | 'local' =
    user && isCloudBackendConfigured ? 'cloud' : 'local';

  const repo: DataRepository = useMemo(() => {
    if (backendProvider === 'selfhosted' && user) {
      return new SelfHostedRepository();
    }
    if (backendProvider === 'supabase' && user && supabase) {
      return new SupabaseRepository(user.id);
    }
    return new LocalRepository();
  }, [backendProvider, user]);

  const canAccessData = Boolean(
    authReady && (user !== null || (!isCloudBackendConfigured && localGuestMode))
  );

  const refreshData = useCallback(
    async (silent = false) => {
      if (!canAccessData) return;
      if (!silent) setLoading(true);
      setSyncing(true);
      try {
        const data = await repo.loadAll();
        setSnapshot(data);
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        if (!silent) {
          showToast(
            err instanceof Error ? err.message : '数据加载失败，请稍后重试',
            'error'
          );
        }
      } finally {
        if (!silent) setLoading(false);
        setSyncing(false);
      }
    },
    [canAccessData, repo, showToast]
  );

  useEffect(() => {
    if (!canAccessData) return;
    void refreshData(false);
  }, [canAccessData, refreshData]);

  // 云端 Realtime 自动同步 + 切回前台/重连网络时静默拉取最新数据（适配手机流量切换）
  useEffect(() => {
    if (!canAccessData || syncMode !== 'cloud') return;

    const unsubscribe = repo.subscribeChanges
      ? repo.subscribeChanges(() => {
          void repo
            .loadAll()
            .then((data) => {
              setSnapshot(data);
              setLastSyncedAt(new Date().toISOString());
            })
            .catch(() => undefined);
        })
      : undefined;

    const handleVisibleOrOnline = () => {
      if (document.visibilityState === 'visible') {
        void refreshData(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibleOrOnline);
    window.addEventListener('online', handleVisibleOrOnline);

    // 自建阿里云后端采用 25 秒轻量轮询，保证多端变更自动同步
    const pollTimer =
      backendProvider === 'selfhosted'
        ? window.setInterval(() => {
            if (document.visibilityState === 'visible') {
              void refreshData(true);
            }
          }, 25000)
        : undefined;

    return () => {
      if (unsubscribe) unsubscribe();
      if (pollTimer !== undefined) window.clearInterval(pollTimer);
      document.removeEventListener('visibilitychange', handleVisibleOrOnline);
      window.removeEventListener('online', handleVisibleOrOnline);
    };
  }, [backendProvider, canAccessData, refreshData, repo, syncMode]);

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

  const pullFoodsFromCatalog = useCallback(
    async (items: Omit<FoodItem, 'id' | 'createdAt'>[]): Promise<number> => {
      const existingNames = new Set(
        snapshot.foods.map((f) => f.name.trim().toLowerCase())
      );
      const uniqueNew: Omit<FoodItem, 'id' | 'createdAt'>[] = [];

      for (const item of items) {
        const key = item.name.trim().toLowerCase();
        if (!key || existingNames.has(key)) continue;
        existingNames.add(key);
        uniqueNew.push(item);
      }

      if (uniqueNew.length === 0) {
        showToast('所选食物均已在「我的饮食库」中', 'info');
        return 0;
      }

      const createdList: FoodItem[] = [];
      for (const input of uniqueNew) {
        const created = await repo.createFood(input);
        createdList.push(created);
      }

      setSnapshot((prev) => ({
        ...prev,
        foods: [...[...createdList].reverse(), ...prev.foods],
      }));
      showToast(`已从总库拉取 ${createdList.length} 种食物到「我的饮食库」`);
      return createdList.length;
    },
    [repo, showToast, snapshot.foods]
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

  const saveMasterFood = useCallback(
    async (
      input: Omit<MasterFoodEntry, 'id'>,
      editId?: string
    ): Promise<MasterFoodEntry> => {
      if (editId) {
        const updated = await repo.updateMasterFood(editId, input);
        setSnapshot((prev) => ({
          ...prev,
          masterFoods: prev.masterFoods.map((f) =>
            f.id === editId ? updated : f
          ),
        }));
        showToast(`已更新总库食物「${updated.name}」`);
        return updated;
      }
      const created = await repo.createMasterFood(input);
      setSnapshot((prev) => ({
        ...prev,
        masterFoods: [created, ...prev.masterFoods],
      }));
      showToast(`已添加到总库：${created.name}`);
      return created;
    },
    [repo, showToast]
  );

  const deleteMasterFood = useCallback(
    async (id: string) => {
      await repo.deleteMasterFood(id);
      setSnapshot((prev) => ({
        ...prev,
        masterFoods: prev.masterFoods.filter((f) => f.id !== id),
      }));
      showToast('已从热量总库删除', 'info');
    },
    [repo, showToast]
  );

  const resetMasterFoods = useCallback(async () => {
    const list = await repo.resetMasterFoods();
    setSnapshot((prev) => ({
      ...prev,
      masterFoods: list,
    }));
    showToast(`已恢复默认标准热量总库（${list.length} 项）`);
  }, [repo, showToast]);

  const updateWaterSettings = useCallback(
    async (patch: Partial<UserProfile>) => {
      const nextProfile = await repo.saveProfile(patch);
      setSnapshot((prev) => ({ ...prev, profile: nextProfile }));
      showToast('已保存喝水目标与提醒设置');
    },
    [repo, showToast]
  );

  const addWaterLog = useCallback(
    async (
      amountMl: number,
      logDate: string = todayString(),
      note = ''
    ): Promise<WaterLog> => {
      const created = await repo.createWaterLog({
        logDate,
        amountMl: Math.max(10, Math.round(amountMl)),
        note,
      });
      setSnapshot((prev) => ({
        ...prev,
        waterLogs: [created, ...prev.waterLogs],
      }));
      showToast(`💧 已喝水 +${created.amountMl} mL`);
      return created;
    },
    [repo, showToast]
  );

  const deleteWaterLog = useCallback(
    async (id: string) => {
      const target = snapshot.waterLogs.find((w) => w.id === id);
      await repo.deleteWaterLog(id);
      setSnapshot((prev) => ({
        ...prev,
        waterLogs: prev.waterLogs.filter((w) => w.id !== id),
      }));
      if (target) {
        showToast(`已删除饮水记录 (${target.amountMl} mL)`, 'info', {
          label: '撤销',
          onClick: () => {
            void repo
              .createWaterLog({
                logDate: target.logDate,
                amountMl: target.amountMl,
                note: target.note,
              })
              .then((restored) => {
                setSnapshot((prev) => ({
                  ...prev,
                  waterLogs: [restored, ...prev.waterLogs],
                }));
                showToast(`已恢复饮水记录 +${restored.amountMl} mL`);
              });
          },
        });
      } else {
        showToast('已删除饮水记录', 'info');
      }
    },
    [repo, showToast, snapshot.waterLogs]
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

  const saveDailyPlan = useCallback(
    (plan: SavedDietPlan) => {
      persistSavedPlans((prev) => ({
        ...prev,
        [plan.logDate]: plan,
      }));
      showToast(`已保存 ${formatDisplayDate(plan.logDate)} 配餐计划`);
    },
    [persistSavedPlans, showToast]
  );

  const removeDailyPlan = useCallback(
    (logDate: string) => {
      persistSavedPlans((prev) => {
        const next = { ...prev };
        delete next[logDate];
        return next;
      });
      showToast('已移除保存的配餐计划', 'info');
    },
    [persistSavedPlans, showToast]
  );

  const markDailyPlanConfirmed = useCallback(
    (logDate: string, mealIds: string[]) => {
      persistSavedPlans((prev) => {
        const existing = prev[logDate];
        if (!existing) return prev;
        return {
          ...prev,
          [logDate]: {
            ...existing,
            confirmedMealIds: mealIds,
            confirmedAt: new Date().toISOString(),
          },
        };
      });
    },
    [persistSavedPlans]
  );

  const addMealLog = useCallback(
    async (
      input: Omit<MealLog, 'id' | 'createdAt'>,
      options?: { silent?: boolean }
    ): Promise<MealLog> => {
      const created = await repo.createMealLog(input);
      setSnapshot((prev) => ({
        ...prev,
        mealLogs: [created, ...prev.mealLogs],
      }));
      if (!options?.silent) {
        showToast(
          `已记入 ${formatDisplayDate(created.logDate)} ${MEAL_LABELS[created.mealType]} · ${created.foodNameSnapshot}`
        );
      }
      return created;
    },
    [repo, showToast]
  );

  const addMealLogsBatch = useCallback(
    async (
      items: Omit<MealLog, 'id' | 'createdAt'>[],
      summaryLabel: string
    ): Promise<MealLog[]> => {
      const createdList: MealLog[] = [];
      for (const item of items) {
        const created = await repo.createMealLog(item);
        createdList.push(created);
      }
      if (createdList.length > 0) {
        setSnapshot((prev) => ({
          ...prev,
          mealLogs: [...[...createdList].reverse(), ...prev.mealLogs],
        }));
        const createdIds = new Set(createdList.map((m) => m.id));
        const affectedDate = createdList[0].logDate;
        showToast(summaryLabel, 'success', {
          label: '撤销本次记入',
          onClick: () => {
            void (async () => {
              for (const m of createdList) {
                await repo.deleteMealLog(m.id).catch(() => undefined);
              }
              setSnapshot((prev) => ({
                ...prev,
                mealLogs: prev.mealLogs.filter((m) => !createdIds.has(m.id)),
              }));
              persistSavedPlans((prev) => {
                const cur = prev[affectedDate];
                if (!cur) return prev;
                return {
                  ...prev,
                  [affectedDate]: {
                    ...cur,
                    confirmedMealIds: [],
                    confirmedAt: null,
                  },
                };
              });
              showToast(`已撤销 ${createdList.length} 项饮食记入`, 'info');
            })();
          },
        });
      }
      return createdList;
    },
    [persistSavedPlans, repo, showToast]
  );

  const deleteMealLog = useCallback(
    async (id: string) => {
      const target = snapshot.mealLogs.find((m) => m.id === id);
      await repo.deleteMealLog(id);
      setSnapshot((prev) => ({
        ...prev,
        mealLogs: prev.mealLogs.filter((m) => m.id !== id),
      }));
      if (target) {
        showToast(
          `已删除 ${formatDisplayDate(target.logDate)} ${MEAL_LABELS[target.mealType]}「${target.foodNameSnapshot}」`,
          'info',
          {
            label: '撤销',
            onClick: () => {
              void repo
                .createMealLog({
                  logDate: target.logDate,
                  mealType: target.mealType,
                  foodId: target.foodId,
                  foodNameSnapshot: target.foodNameSnapshot,
                  amountG: target.amountG,
                  servings: target.servings,
                  caloriesKcal: target.caloriesKcal,
                  carbsG: target.carbsG,
                  proteinG: target.proteinG,
                  fatG: target.fatG,
                })
                .then((restored) => {
                  setSnapshot((prev) => ({
                    ...prev,
                    mealLogs: [restored, ...prev.mealLogs],
                  }));
                  showToast(`已恢复「${restored.foodNameSnapshot}」`);
                });
            },
          }
        );
      } else {
        showToast('已删除饮食记录', 'info');
      }
    },
    [repo, showToast, snapshot.mealLogs]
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
      const target = snapshot.workoutLogs.find((w) => w.id === id);
      await repo.deleteWorkoutLog(id);
      setSnapshot((prev) => ({
        ...prev,
        workoutLogs: prev.workoutLogs.filter((w) => w.id !== id),
      }));
      if (target) {
        const mins = Math.max(1, Math.round(target.durationSeconds / 60));
        showToast(`已删除 ${mins} 分钟爬楼记录`, 'info', {
          label: '撤销',
          onClick: () => {
            void repo
              .createWorkoutLog({
                logDate: target.logDate,
                exerciseType: target.exerciseType,
                durationSeconds: target.durationSeconds,
                startedAt: target.startedAt,
                endedAt: target.endedAt,
                estimatedKcal: target.estimatedKcal,
                avgHeartRate: target.avgHeartRate ?? null,
                maxHeartRate: target.maxHeartRate ?? null,
              })
              .then((restored) => {
                setSnapshot((prev) => ({
                  ...prev,
                  workoutLogs: [restored, ...prev.workoutLogs],
                }));
                showToast('已恢复爬楼梯记录');
              });
          },
        });
      } else {
        showToast('已删除运动记录', 'info');
      }
    },
    [repo, showToast, snapshot.workoutLogs]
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

  const syncNow = useCallback(async () => {
    await refreshData(true);
    showToast('已同步最新云端数据');
  }, [refreshData, showToast]);

  const enterLocalGuestMode = useCallback(() => {
    setLocalGuestMode(true);
    setHasLocalDraftData(true);
  }, []);

  const exitLocalGuestMode = useCallback(() => {
    setLocalGuestMode(false);
  }, []);

  const migrateLocalDataToCloud = useCallback(async () => {
    if (syncMode !== 'cloud' || !user) return;
    const localRepo = new LocalRepository();
    const localData = await localRepo.loadAll();
    setSyncing(true);
    try {
      await repo.importBackup({
        version: 1,
        exportedAt: new Date().toISOString(),
        ...localData,
      });
      await refreshData(true);
      showToast('已将本机旧数据合并上传到当前云端账号');
    } finally {
      setSyncing(false);
    }
  }, [refreshData, repo, showToast, syncMode, user]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      if (backendProvider === 'selfhosted') {
        const loggedIn = await selfHostedLogin(email, password);
        setUser(loggedIn);
        showToast('登录成功，正在同步阿里云端数据');
        return;
      }
      if (!supabase) throw new Error('尚未配置云端服务器或 Supabase 环境变量');
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw new Error(formatAuthError(error));
      showToast('登录成功，正在同步云端数据');
    },
    [backendProvider, showToast]
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string) => {
      if (backendProvider === 'selfhosted') {
        const created = await selfHostedRegister(email, password);
        setUser(created);
        showToast('注册成功，已为你初始化个人云端空间');
        return;
      }
      if (!supabase) throw new Error('尚未配置云端服务器或 Supabase 环境变量');
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw new Error(formatAuthError(error));
      if (data.session) {
        showToast('注册成功，已自动登录并初始化云端数据');
      } else {
        showToast('注册成功！请先前往邮箱点击验证链接后再登录', 'info');
      }
    },
    [backendProvider, showToast]
  );

  const signOut = useCallback(async () => {
    setLocalGuestMode(false);
    if (backendProvider === 'selfhosted') {
      selfHostedSignOut();
      setUser(null);
      showToast('已退出账号，请重新登录', 'info');
      return;
    }
    if (!supabase) return;
    await supabase.auth.signOut();
    showToast('已退出账号，请重新登录', 'info');
  }, [backendProvider, showToast]);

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
    authReady,
    backendProvider,
    isCloudBackendConfigured,
    localGuestMode,
    loading,
    syncing,
    lastSyncedAt,
    hasLocalDraftData,
    syncMode,
    user,
    activeTab,
    setActiveTab,
    getTabScrollY,
    selectedDietDate,
    setSelectedDietDate,
    dietPlannerOpen,
    setDietPlannerOpen,
    pendingMealDraft,
    pendingFoodsAction,
    clearPendingFoodsAction,
    startAddFoodFromMealDraft,
    completeMealDraftWithFood,
    returnToMealDraft,
    clearPendingMealDraft,
    savedPlans,
    saveDailyPlan,
    removeDailyPlan,
    markDailyPlanConfirmed,
    foodsView,
    setFoodsView,
    foodsCatalogCategory,
    setFoodsCatalogCategory,
    dietPlanSource,
    setDietPlanSource,
    openMasterCatalog,
    openDietPlanner,
    activeFormula,
    todayMacroTargets,
    toast,
    showToast,
    dismissToast,
    refreshData,
    syncNow,
    enterLocalGuestMode,
    exitLocalGuestMode,
    migrateLocalDataToCloud,
    updateWeight,
    updateTargetWeight,
    setActiveFormula,
    saveFormula,
    deleteFormula,
    saveFood,
    pullFoodsFromCatalog,
    deleteFood,
    saveMasterFood,
    deleteMasterFood,
    resetMasterFoods,
    updateWaterSettings,
    addWaterLog,
    deleteWaterLog,
    togglePlannedFood,
    setPlannedFoods,
    clearPlannedFoods,
    addMealLog,
    addMealLogsBatch,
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
