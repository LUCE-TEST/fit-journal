import { MASTER_FOOD_CATALOG, type MasterFoodEntry } from '../data/masterFoodCatalog';
import { normalizeFoodCategory } from '../lib/diet/foodCategory';
import { DEFAULT_FORMULA_PRESETS } from '../lib/formula/evaluator';
import type {
  DietFormula,
  ExportBackupData,
  FoodItem,
  MealLog,
  UserProfile,
  WaterLog,
  WeightLog,
  WorkoutLog,
} from '../types/domain';
import {
  createStarterFoods,
  createStarterFormulas,
  createStarterProfile,
  createStarterWeightLog,
} from './seedData';
import { supabase } from './supabaseClient';

export interface AppDataSnapshot {
  profile: UserProfile;
  formulas: DietFormula[];
  foods: FoodItem[];
  masterFoods: MasterFoodEntry[];
  mealLogs: MealLog[];
  workoutLogs: WorkoutLog[];
  weightLogs: WeightLog[];
  waterLogs: WaterLog[];
}

export interface DataRepository {
  loadAll(): Promise<AppDataSnapshot>;
  saveProfile(profile: Partial<UserProfile>): Promise<UserProfile>;
  createFormula(
    input: Omit<DietFormula, 'id' | 'createdAt'>
  ): Promise<DietFormula>;
  updateFormula(
    id: string,
    input: Partial<Omit<DietFormula, 'id' | 'createdAt'>>
  ): Promise<DietFormula>;
  deleteFormula(id: string): Promise<void>;
  createFood(input: Omit<FoodItem, 'id' | 'createdAt'>): Promise<FoodItem>;
  updateFood(
    id: string,
    input: Partial<Omit<FoodItem, 'id' | 'createdAt'>>
  ): Promise<FoodItem>;
  deleteFood(id: string): Promise<void>;
  createMasterFood(
    input: Omit<MasterFoodEntry, 'id'>
  ): Promise<MasterFoodEntry>;
  updateMasterFood(
    id: string,
    input: Partial<Omit<MasterFoodEntry, 'id'>>
  ): Promise<MasterFoodEntry>;
  deleteMasterFood(id: string): Promise<void>;
  resetMasterFoods(): Promise<MasterFoodEntry[]>;
  createMealLog(input: Omit<MealLog, 'id' | 'createdAt'>): Promise<MealLog>;
  deleteMealLog(id: string): Promise<void>;
  createWorkoutLog(
    input: Omit<WorkoutLog, 'id' | 'createdAt'>
  ): Promise<WorkoutLog>;
  deleteWorkoutLog(id: string): Promise<void>;
  upsertWeightLog(
    input: Omit<WeightLog, 'id' | 'createdAt'>
  ): Promise<WeightLog>;
  createWaterLog(
    input: Omit<WaterLog, 'id' | 'createdAt'>
  ): Promise<WaterLog>;
  deleteWaterLog(id: string): Promise<void>;
  importBackup(backup: ExportBackupData): Promise<void>;
  subscribeChanges?(onChange: () => void): () => void;
}

const LOCAL_STORAGE_KEY = 'fitjournal_local_v1';

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export class LocalRepository implements DataRepository {
  private readStore(): AppDataSnapshot {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AppDataSnapshot>;
        if (parsed && parsed.profile && Array.isArray(parsed.formulas)) {
          return {
            profile: {
              ...createStarterProfile(),
              ...parsed.profile,
              plannedFoodIds: Array.isArray(parsed.profile.plannedFoodIds)
                ? parsed.profile.plannedFoodIds
                : [],
            },
            formulas: parsed.formulas,
            foods: (parsed.foods ?? createStarterFoods()).map((f) => ({
              ...f,
              category: normalizeFoodCategory(f.category, f),
            })),
            masterFoods: Array.isArray(parsed.masterFoods)
              ? parsed.masterFoods
              : [...MASTER_FOOD_CATALOG],
            mealLogs: parsed.mealLogs ?? [],
            workoutLogs: parsed.workoutLogs ?? [],
            weightLogs: parsed.weightLogs ?? [],
            waterLogs: parsed.waterLogs ?? [],
          };
        }
      }
    } catch {
      // 损坏时重置为初始数据
    }

    const initial: AppDataSnapshot = {
      profile: createStarterProfile(),
      formulas: createStarterFormulas(),
      foods: createStarterFoods(),
      masterFoods: [...MASTER_FOOD_CATALOG],
      mealLogs: [],
      workoutLogs: [],
      weightLogs: createStarterWeightLog(),
      waterLogs: [],
    };
    this.writeStore(initial);
    return initial;
  }

  private writeStore(data: AppDataSnapshot): void {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  }

  async loadAll(): Promise<AppDataSnapshot> {
    return this.readStore();
  }

  async saveProfile(patch: Partial<UserProfile>): Promise<UserProfile> {
    const store = this.readStore();
    const updated: UserProfile = {
      ...store.profile,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    store.profile = updated;
    this.writeStore(store);
    return updated;
  }

  async createFormula(
    input: Omit<DietFormula, 'id' | 'createdAt'>
  ): Promise<DietFormula> {
    const store = this.readStore();
    const item: DietFormula = {
      ...input,
      id: makeId('formula'),
      createdAt: new Date().toISOString(),
    };
    store.formulas = [item, ...store.formulas];
    this.writeStore(store);
    return item;
  }

  async updateFormula(
    id: string,
    input: Partial<Omit<DietFormula, 'id' | 'createdAt'>>
  ): Promise<DietFormula> {
    const store = this.readStore();
    let updated: DietFormula | null = null;
    store.formulas = store.formulas.map((f) => {
      if (f.id === id) {
        updated = { ...f, ...input };
        return updated;
      }
      return f;
    });
    if (!updated) throw new Error('未找到对应公式');
    this.writeStore(store);
    return updated;
  }

  async deleteFormula(id: string): Promise<void> {
    const store = this.readStore();
    store.formulas = store.formulas.filter((f) => f.id !== id);
    if (store.profile.activeFormulaId === id) {
      store.profile.activeFormulaId = store.formulas[0]?.id ?? null;
    }
    this.writeStore(store);
  }

  async createFood(input: Omit<FoodItem, 'id' | 'createdAt'>): Promise<FoodItem> {
    const store = this.readStore();
    const item: FoodItem = {
      ...input,
      id: makeId('food'),
      createdAt: new Date().toISOString(),
    };
    store.foods = [item, ...store.foods];
    this.writeStore(store);
    return item;
  }

  async updateFood(
    id: string,
    input: Partial<Omit<FoodItem, 'id' | 'createdAt'>>
  ): Promise<FoodItem> {
    const store = this.readStore();
    let updated: FoodItem | null = null;
    store.foods = store.foods.map((food) => {
      if (food.id === id) {
        updated = { ...food, ...input };
        return updated;
      }
      return food;
    });
    if (!updated) throw new Error('未找到对应食物');
    this.writeStore(store);
    return updated;
  }

  async deleteFood(id: string): Promise<void> {
    const store = this.readStore();
    store.foods = store.foods.filter((f) => f.id !== id);
    if (store.profile.plannedFoodIds?.includes(id)) {
      store.profile.plannedFoodIds = store.profile.plannedFoodIds.filter(
        (fid) => fid !== id
      );
    }
    this.writeStore(store);
  }

  async createMealLog(input: Omit<MealLog, 'id' | 'createdAt'>): Promise<MealLog> {
    const store = this.readStore();
    const item: MealLog = {
      ...input,
      id: makeId('meal'),
      createdAt: new Date().toISOString(),
    };
    store.mealLogs = [item, ...store.mealLogs];
    this.writeStore(store);
    return item;
  }

  async deleteMealLog(id: string): Promise<void> {
    const store = this.readStore();
    store.mealLogs = store.mealLogs.filter((m) => m.id !== id);
    this.writeStore(store);
  }

  async createWorkoutLog(
    input: Omit<WorkoutLog, 'id' | 'createdAt'>
  ): Promise<WorkoutLog> {
    const store = this.readStore();
    const item: WorkoutLog = {
      ...input,
      id: makeId('workout'),
      createdAt: new Date().toISOString(),
    };
    store.workoutLogs = [item, ...store.workoutLogs];
    this.writeStore(store);
    return item;
  }

  async deleteWorkoutLog(id: string): Promise<void> {
    const store = this.readStore();
    store.workoutLogs = store.workoutLogs.filter((w) => w.id !== id);
    this.writeStore(store);
  }

  async upsertWeightLog(
    input: Omit<WeightLog, 'id' | 'createdAt'>
  ): Promise<WeightLog> {
    const store = this.readStore();
    const existing = store.weightLogs.find((w) => w.logDate === input.logDate);
    if (existing) {
      const updated: WeightLog = {
        ...existing,
        weightKg: input.weightKg,
        notes: input.notes,
      };
      store.weightLogs = store.weightLogs.map((w) =>
        w.id === existing.id ? updated : w
      );
      this.writeStore(store);
      return updated;
    }
    const created: WeightLog = {
      ...input,
      id: makeId('weight'),
      createdAt: new Date().toISOString(),
    };
    store.weightLogs = [...store.weightLogs, created].sort((a, b) =>
      a.logDate.localeCompare(b.logDate)
    );
    this.writeStore(store);
    return created;
  }

  async importBackup(backup: ExportBackupData): Promise<void> {
    const existing = this.readStore();
    this.writeStore({
      profile: backup.profile,
      formulas: backup.formulas,
      foods: backup.foods,
      masterFoods: existing.masterFoods,
      mealLogs: backup.mealLogs,
      workoutLogs: backup.workoutLogs,
      weightLogs: backup.weightLogs,
      waterLogs: backup.waterLogs ?? existing.waterLogs,
    });
  }

  async createMasterFood(
    input: Omit<MasterFoodEntry, 'id'>
  ): Promise<MasterFoodEntry> {
    const store = this.readStore();
    const created: MasterFoodEntry = {
      ...input,
      id: makeId('master'),
    };
    store.masterFoods = [created, ...store.masterFoods];
    this.writeStore(store);
    return created;
  }

  async updateMasterFood(
    id: string,
    input: Partial<Omit<MasterFoodEntry, 'id'>>
  ): Promise<MasterFoodEntry> {
    const store = this.readStore();
    const existing = store.masterFoods.find((f) => f.id === id);
    if (!existing) throw new Error('未找到总库食物');
    const updated: MasterFoodEntry = { ...existing, ...input };
    store.masterFoods = store.masterFoods.map((f) => (f.id === id ? updated : f));
    this.writeStore(store);
    return updated;
  }

  async deleteMasterFood(id: string): Promise<void> {
    const store = this.readStore();
    store.masterFoods = store.masterFoods.filter((f) => f.id !== id);
    this.writeStore(store);
  }

  async resetMasterFoods(): Promise<MasterFoodEntry[]> {
    const store = this.readStore();
    store.masterFoods = [...MASTER_FOOD_CATALOG];
    this.writeStore(store);
    return store.masterFoods;
  }

  async createWaterLog(
    input: Omit<WaterLog, 'id' | 'createdAt'>
  ): Promise<WaterLog> {
    const store = this.readStore();
    const item: WaterLog = {
      ...input,
      id: makeId('water'),
      createdAt: new Date().toISOString(),
    };
    store.waterLogs = [item, ...store.waterLogs];
    this.writeStore(store);
    return item;
  }

  async deleteWaterLog(id: string): Promise<void> {
    const store = this.readStore();
    store.waterLogs = store.waterLogs.filter((w) => w.id !== id);
    this.writeStore(store);
  }
}

export class SupabaseRepository implements DataRepository {
  constructor(private readonly userId: string) {}

  private get client() {
    if (!supabase) throw new Error('Supabase 未配置');
    return supabase;
  }

  async loadAll(): Promise<AppDataSnapshot> {
    const client = this.client;

    const [profileRes, formulasRes, foodsRes, mealsRes, workoutsRes, weightsRes] =
      await Promise.all([
        client.from('profiles').select('*').eq('id', this.userId).maybeSingle(),
        client
          .from('diet_formulas')
          .select('*')
          .eq('user_id', this.userId)
          .order('created_at', { ascending: false }),
        client
          .from('foods')
          .select('*')
          .eq('user_id', this.userId)
          .order('created_at', { ascending: false }),
        client
          .from('meal_logs')
          .select('*')
          .eq('user_id', this.userId)
          .order('created_at', { ascending: false }),
        client
          .from('workout_logs')
          .select('*')
          .eq('user_id', this.userId)
          .order('created_at', { ascending: false }),
        client
          .from('weight_logs')
          .select('*')
          .eq('user_id', this.userId)
          .order('log_date', { ascending: true }),
      ]);

    const firstError =
      profileRes.error ||
      formulasRes.error ||
      foodsRes.error ||
      mealsRes.error ||
      workoutsRes.error ||
      weightsRes.error;
    if (firstError) throw firstError;

    let formulas = (formulasRes.data ?? []).map(mapFormulaFromDb);
    let foods = (foodsRes.data ?? []).map(mapFoodFromDb);
    let profileRow = profileRes.data;

    // 首次登录自动初始化默认公式与基础食物库
    if (formulas.length === 0) {
      const insertFormulas = DEFAULT_FORMULA_PRESETS.map((p) => ({
        user_id: this.userId,
        name: p.name,
        description: p.description,
        mode: p.mode,
        carbs_expr: p.carbsExpr,
        protein_expr: p.proteinExpr,
        fat_expr: p.fatExpr,
        is_preset: p.isPreset,
      }));
      const { data: seededFormulas, error } = await client
        .from('diet_formulas')
        .insert(insertFormulas)
        .select();
      if (error) throw error;
      formulas = (seededFormulas ?? []).map(mapFormulaFromDb);
    }

    if (foods.length === 0) {
      const starterFoods = createStarterFoods().map((f) => ({
        user_id: this.userId,
        name: f.name,
        brand: f.brand,
        category: f.category,
        basis_type: f.basisType,
        serving_size_g: f.servingSizeG,
        calories_kcal: f.caloriesKcal,
        carbs_g: f.carbsG,
        protein_g: f.proteinG,
        fat_g: f.fatG,
        source: f.source,
        raw_ocr_text: f.rawOcrText,
      }));
      const { data: seededFoods, error } = await client
        .from('foods')
        .insert(starterFoods)
        .select();
      if (error) throw error;
      foods = (seededFoods ?? []).map(mapFoodFromDb);
    }

    if (!profileRow) {
      const { data: createdProfile, error } = await client
        .from('profiles')
        .insert({
          id: this.userId,
          current_weight_kg: 65,
          target_weight_kg: 60,
          active_formula_id: formulas[0]?.id ?? null,
          daily_stair_goal_min: 30,
        })
        .select()
        .single();
      if (error) throw error;
      profileRow = createdProfile;
    }

    const localFallback = await new LocalRepository().loadAll();
    return {
      profile: mapProfileFromDb(profileRow),
      formulas,
      foods,
      masterFoods: localFallback.masterFoods,
      mealLogs: (mealsRes.data ?? []).map(mapMealFromDb),
      workoutLogs: (workoutsRes.data ?? []).map(mapWorkoutFromDb),
      weightLogs: (weightsRes.data ?? []).map(mapWeightFromDb),
      waterLogs: localFallback.waterLogs,
    };
  }

  async saveProfile(patch: Partial<UserProfile>): Promise<UserProfile> {
    const dbPatch: Record<string, unknown> = { id: this.userId };
    if (patch.currentWeightKg !== undefined)
      dbPatch.current_weight_kg = patch.currentWeightKg;
    if (patch.targetWeightKg !== undefined)
      dbPatch.target_weight_kg = patch.targetWeightKg;
    if (patch.activeFormulaId !== undefined)
      dbPatch.active_formula_id = patch.activeFormulaId;
    if (patch.dailyStairGoalMin !== undefined)
      dbPatch.daily_stair_goal_min = patch.dailyStairGoalMin;
    if (patch.plannedFoodIds !== undefined)
      dbPatch.planned_food_ids = patch.plannedFoodIds;

    const { data, error } = await this.client
      .from('profiles')
      .upsert(dbPatch, { onConflict: 'id' })
      .select()
      .single();
    if (error) throw error;
    return mapProfileFromDb(data);
  }

  async createFormula(
    input: Omit<DietFormula, 'id' | 'createdAt'>
  ): Promise<DietFormula> {
    const { data, error } = await this.client
      .from('diet_formulas')
      .insert({
        user_id: this.userId,
        name: input.name,
        description: input.description,
        mode: input.mode,
        carbs_expr: input.carbsExpr,
        protein_expr: input.proteinExpr,
        fat_expr: input.fatExpr,
        is_preset: input.isPreset,
      })
      .select()
      .single();
    if (error) throw error;
    return mapFormulaFromDb(data);
  }

  async updateFormula(
    id: string,
    input: Partial<Omit<DietFormula, 'id' | 'createdAt'>>
  ): Promise<DietFormula> {
    const dbPatch: Record<string, unknown> = {};
    if (input.name !== undefined) dbPatch.name = input.name;
    if (input.description !== undefined) dbPatch.description = input.description;
    if (input.mode !== undefined) dbPatch.mode = input.mode;
    if (input.carbsExpr !== undefined) dbPatch.carbs_expr = input.carbsExpr;
    if (input.proteinExpr !== undefined) dbPatch.protein_expr = input.proteinExpr;
    if (input.fatExpr !== undefined) dbPatch.fat_expr = input.fatExpr;
    if (input.isPreset !== undefined) dbPatch.is_preset = input.isPreset;

    const { data, error } = await this.client
      .from('diet_formulas')
      .update(dbPatch)
      .eq('id', id)
      .eq('user_id', this.userId)
      .select()
      .single();
    if (error) throw error;
    return mapFormulaFromDb(data);
  }

  async deleteFormula(id: string): Promise<void> {
    const { error } = await this.client
      .from('diet_formulas')
      .delete()
      .eq('id', id)
      .eq('user_id', this.userId);
    if (error) throw error;
  }

  async createFood(input: Omit<FoodItem, 'id' | 'createdAt'>): Promise<FoodItem> {
    const { data, error } = await this.client
      .from('foods')
      .insert({
        user_id: this.userId,
        name: input.name,
        brand: input.brand,
        category: input.category,
        basis_type: input.basisType,
        serving_size_g: input.servingSizeG,
        calories_kcal: input.caloriesKcal,
        carbs_g: input.carbsG,
        protein_g: input.proteinG,
        fat_g: input.fatG,
        source: input.source,
        raw_ocr_text: input.rawOcrText,
      })
      .select()
      .single();
    if (error) throw error;
    return mapFoodFromDb(data);
  }

  async updateFood(
    id: string,
    input: Partial<Omit<FoodItem, 'id' | 'createdAt'>>
  ): Promise<FoodItem> {
    const dbPatch: Record<string, unknown> = {};
    if (input.name !== undefined) dbPatch.name = input.name;
    if (input.brand !== undefined) dbPatch.brand = input.brand;
    if (input.category !== undefined) dbPatch.category = input.category;
    if (input.basisType !== undefined) dbPatch.basis_type = input.basisType;
    if (input.servingSizeG !== undefined) dbPatch.serving_size_g = input.servingSizeG;
    if (input.caloriesKcal !== undefined) dbPatch.calories_kcal = input.caloriesKcal;
    if (input.carbsG !== undefined) dbPatch.carbs_g = input.carbsG;
    if (input.proteinG !== undefined) dbPatch.protein_g = input.proteinG;
    if (input.fatG !== undefined) dbPatch.fat_g = input.fatG;
    if (input.source !== undefined) dbPatch.source = input.source;
    if (input.rawOcrText !== undefined) dbPatch.raw_ocr_text = input.rawOcrText;

    const { data, error } = await this.client
      .from('foods')
      .update(dbPatch)
      .eq('id', id)
      .eq('user_id', this.userId)
      .select()
      .single();
    if (error) throw error;
    return mapFoodFromDb(data);
  }

  async deleteFood(id: string): Promise<void> {
    const { error } = await this.client
      .from('foods')
      .delete()
      .eq('id', id)
      .eq('user_id', this.userId);
    if (error) throw error;
  }

  async createMealLog(input: Omit<MealLog, 'id' | 'createdAt'>): Promise<MealLog> {
    const { data, error } = await this.client
      .from('meal_logs')
      .insert({
        user_id: this.userId,
        log_date: input.logDate,
        meal_type: input.mealType,
        food_id: input.foodId,
        food_name_snapshot: input.foodNameSnapshot,
        amount_g: input.amountG,
        servings: input.servings,
        calories_kcal: input.caloriesKcal,
        carbs_g: input.carbsG,
        protein_g: input.proteinG,
        fat_g: input.fatG,
      })
      .select()
      .single();
    if (error) throw error;
    return mapMealFromDb(data);
  }

  async deleteMealLog(id: string): Promise<void> {
    const { error } = await this.client
      .from('meal_logs')
      .delete()
      .eq('id', id)
      .eq('user_id', this.userId);
    if (error) throw error;
  }

  async createWorkoutLog(
    input: Omit<WorkoutLog, 'id' | 'createdAt'>
  ): Promise<WorkoutLog> {
    const { data, error } = await this.client
      .from('workout_logs')
      .insert({
        user_id: this.userId,
        log_date: input.logDate,
        exercise_type: input.exerciseType,
        duration_seconds: input.durationSeconds,
        started_at: input.startedAt,
        ended_at: input.endedAt,
        estimated_kcal: input.estimatedKcal,
      })
      .select()
      .single();
    if (error) throw error;
    return mapWorkoutFromDb(data);
  }

  async deleteWorkoutLog(id: string): Promise<void> {
    const { error } = await this.client
      .from('workout_logs')
      .delete()
      .eq('id', id)
      .eq('user_id', this.userId);
    if (error) throw error;
  }

  async upsertWeightLog(
    input: Omit<WeightLog, 'id' | 'createdAt'>
  ): Promise<WeightLog> {
    const { data, error } = await this.client
      .from('weight_logs')
      .upsert(
        {
          user_id: this.userId,
          log_date: input.logDate,
          weight_kg: input.weightKg,
          notes: input.notes,
        },
        { onConflict: 'user_id,log_date' }
      )
      .select()
      .single();
    if (error) throw error;
    return mapWeightFromDb(data);
  }

  async importBackup(backup: ExportBackupData): Promise<void> {
    await this.saveProfile({
      currentWeightKg: backup.profile.currentWeightKg,
      targetWeightKg: backup.profile.targetWeightKg,
      dailyStairGoalMin: backup.profile.dailyStairGoalMin,
    });
    for (const w of backup.weightLogs) {
      await this.upsertWeightLog({
        logDate: w.logDate,
        weightKg: w.weightKg,
        notes: w.notes,
      });
    }
    for (const f of backup.foods) {
      await this.createFood({
        name: f.name,
        brand: f.brand,
        category: normalizeFoodCategory(f.category, f),
        basisType: f.basisType,
        servingSizeG: f.servingSizeG,
        caloriesKcal: f.caloriesKcal,
        carbsG: f.carbsG,
        proteinG: f.proteinG,
        fatG: f.fatG,
        source: f.source,
        rawOcrText: f.rawOcrText,
      });
    }
    for (const m of backup.mealLogs) {
      await this.createMealLog({
        logDate: m.logDate,
        mealType: m.mealType,
        foodId: null,
        foodNameSnapshot: m.foodNameSnapshot,
        amountG: m.amountG,
        servings: m.servings,
        caloriesKcal: m.caloriesKcal,
        carbsG: m.carbsG,
        proteinG: m.proteinG,
        fatG: m.fatG,
      });
    }
    for (const wk of backup.workoutLogs) {
      await this.createWorkoutLog({
        logDate: wk.logDate,
        exerciseType: wk.exerciseType,
        durationSeconds: wk.durationSeconds,
        startedAt: wk.startedAt,
        endedAt: wk.endedAt,
        estimatedKcal: wk.estimatedKcal,
      });
    }
  }

  async createMasterFood(input: Omit<MasterFoodEntry, 'id'>): Promise<MasterFoodEntry> {
    return new LocalRepository().createMasterFood(input);
  }

  async updateMasterFood(id: string, input: Partial<Omit<MasterFoodEntry, 'id'>>): Promise<MasterFoodEntry> {
    return new LocalRepository().updateMasterFood(id, input);
  }

  async deleteMasterFood(id: string): Promise<void> {
    return new LocalRepository().deleteMasterFood(id);
  }

  async resetMasterFoods(): Promise<MasterFoodEntry[]> {
    return new LocalRepository().resetMasterFoods();
  }

  async createWaterLog(input: Omit<WaterLog, 'id' | 'createdAt'>): Promise<WaterLog> {
    return new LocalRepository().createWaterLog(input);
  }

  async deleteWaterLog(id: string): Promise<void> {
    return new LocalRepository().deleteWaterLog(id);
  }

  subscribeChanges(onChange: () => void): () => void {
    const channel = this.client
      .channel(`fitjournal-${this.userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        onChange
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'diet_formulas' },
        onChange
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'foods' },
        onChange
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'meal_logs' },
        onChange
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'workout_logs' },
        onChange
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'weight_logs' },
        onChange
      )
      .subscribe();

    return () => {
      void this.client.removeChannel(channel);
    };
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function mapProfileFromDb(row: any): UserProfile {
  return {
    id: row.id,
    currentWeightKg: Number(row.current_weight_kg),
    targetWeightKg: Number(row.target_weight_kg),
    activeFormulaId: row.active_formula_id ?? null,
    dailyStairGoalMin: Number(row.daily_stair_goal_min ?? 30),
    plannedFoodIds: Array.isArray(row.planned_food_ids)
      ? row.planned_food_ids.filter((x: unknown): x is string => typeof x === 'string')
      : [],
    updatedAt: row.updated_at,
  };
}

function mapFormulaFromDb(row: any): DietFormula {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    mode: row.mode,
    carbsExpr: row.carbs_expr,
    proteinExpr: row.protein_expr,
    fatExpr: row.fat_expr,
    isPreset: Boolean(row.is_preset),
    createdAt: row.created_at,
  };
}

function mapFoodFromDb(row: any): FoodItem {
  const carbsG = Number(row.carbs_g);
  const proteinG = Number(row.protein_g);
  const fatG = Number(row.fat_g);
  const caloriesKcal = Number(row.calories_kcal);
  return {
    id: row.id,
    name: row.name,
    brand: row.brand ?? '',
    category: normalizeFoodCategory(row.category, {
      name: row.name ?? '',
      carbsG,
      proteinG,
      fatG,
      caloriesKcal,
    }),
    basisType: row.basis_type,
    servingSizeG: row.serving_size_g !== null ? Number(row.serving_size_g) : null,
    caloriesKcal,
    carbsG,
    proteinG,
    fatG,
    source: row.source,
    rawOcrText: row.raw_ocr_text ?? null,
    createdAt: row.created_at,
  };
}

function mapMealFromDb(row: any): MealLog {
  return {
    id: row.id,
    logDate: row.log_date,
    mealType: row.meal_type,
    foodId: row.food_id ?? null,
    foodNameSnapshot: row.food_name_snapshot,
    amountG: Number(row.amount_g),
    servings: row.servings !== null ? Number(row.servings) : null,
    caloriesKcal: Number(row.calories_kcal),
    carbsG: Number(row.carbs_g),
    proteinG: Number(row.protein_g),
    fatG: Number(row.fat_g),
    createdAt: row.created_at,
  };
}

function mapWorkoutFromDb(row: any): WorkoutLog {
  return {
    id: row.id,
    logDate: row.log_date,
    exerciseType: row.exercise_type,
    durationSeconds: Number(row.duration_seconds),
    startedAt: row.started_at ?? null,
    endedAt: row.ended_at ?? null,
    estimatedKcal: Number(row.estimated_kcal),
    createdAt: row.created_at,
  };
}

function mapWeightFromDb(row: any): WeightLog {
  return {
    id: row.id,
    logDate: row.log_date,
    weightKg: Number(row.weight_kg),
    notes: row.notes ?? '',
    createdAt: row.created_at,
  };
}
