export type FormulaMode = 'multiplier' | 'expression';

export type FoodBasisType = 'per_100g' | 'per_100ml' | 'per_serving';

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type FoodSource = 'ocr' | 'manual';

export type FoodCategory = 'staple' | 'meat_egg' | 'vegetable';

export interface UserProfile {
  id: string;
  currentWeightKg: number;
  targetWeightKg: number;
  activeFormulaId: string | null;
  dailyStairGoalMin: number;
  plannedFoodIds: string[];
  dailyWaterGoalMl?: number;
  dailyWaterCount?: number;
  waterReminderEnabled?: boolean;
  waterStartTime?: string;
  waterEndTime?: string;
  waterScheduleTimes?: string[];
  updatedAt: string;
}

export interface DietFormula {
  id: string;
  name: string;
  description: string;
  mode: FormulaMode;
  carbsExpr: string;
  proteinExpr: string;
  fatExpr: string;
  riceWaterRatio?: number;
  isPreset: boolean;
  createdAt: string;
}

export interface MacroTargets {
  carbsG: number;
  proteinG: number;
  fatG: number;
  caloriesKcal: number;
}

export interface FoodItem {
  id: string;
  name: string;
  brand: string;
  category: FoodCategory;
  basisType: FoodBasisType;
  servingSizeG: number | null;
  caloriesKcal: number;
  carbsG: number;
  proteinG: number;
  fatG: number;
  source: FoodSource;
  rawOcrText: string | null;
  createdAt: string;
}

export interface MealLog {
  id: string;
  logDate: string;
  mealType: MealType;
  foodId: string | null;
  foodNameSnapshot: string;
  amountG: number;
  servings: number | null;
  caloriesKcal: number;
  carbsG: number;
  proteinG: number;
  fatG: number;
  createdAt: string;
}

export interface WorkoutLog {
  id: string;
  logDate: string;
  exerciseType: 'stair_climbing' | string;
  durationSeconds: number;
  startedAt: string | null;
  endedAt: string | null;
  estimatedKcal: number;
  avgHeartRate?: number | null;
  maxHeartRate?: number | null;
  createdAt: string;
}

export interface WeightLog {
  id: string;
  logDate: string;
  weightKg: number;
  notes: string;
  createdAt: string;
}

export interface WaterLog {
  id: string;
  logDate: string;
  amountMl: number;
  note: string;
  createdAt: string;
}

export interface RecipeDish {
  name: string;
  ingredients: string[];
  prepMinutes: number;
  steps: string[];
  tips?: string;
}

export interface MealRecipePlan {
  mealType: 'breakfast' | 'lunch' | 'dinner';
  mealName: string;
  riceNote?: string;
  dishes: RecipeDish[];
}

export interface DailyRecipePlan {
  summary: string;
  source: 'ai' | 'builtin';
  model?: string;
  fallbackReason?: string;
  meals: MealRecipePlan[];
}

export interface SavedDietPlanAllocation {
  foodId: string;
  foodName: string;
  category: FoodCategory;
  basisType: FoodBasisType;
  amountG: number;
  servings: number | null;
  caloriesKcal: number;
  carbsG: number;
  proteinG: number;
  fatG: number;
}

export interface SavedDietPlan {
  id: string;
  logDate: string;
  savedAt: string;
  source: 'smart' | 'marked';
  basis: 'total' | 'remaining';
  allocations: SavedDietPlanAllocation[];
  totals: MacroTargets;
  confirmedMealIds?: string[];
  confirmedAt?: string | null;
}

export interface PendingMealDraft {
  logDate: string;
  mealType: MealType;
  searchKeyword: string;
  openModalAfterReturn: boolean;
  preselectedFoodId?: string | null;
}

export interface ExportBackupData {
  version: 1;
  exportedAt: string;
  profile: UserProfile;
  formulas: DietFormula[];
  foods: FoodItem[];
  mealLogs: MealLog[];
  workoutLogs: WorkoutLog[];
  weightLogs: WeightLog[];
  waterLogs?: WaterLog[];
}

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: '早餐',
  lunch: '午餐',
  dinner: '晚餐',
  snack: '加餐',
};

export const BASIS_LABELS: Record<FoodBasisType, string> = {
  per_100g: '每 100 克 (g)',
  per_100ml: '每 100 毫升 (mL)',
  per_serving: '每份',
};

export const FOOD_CATEGORY_LABELS: Record<FoodCategory, string> = {
  staple: '主食类',
  meat_egg: '肉蛋类',
  vegetable: '蔬菜类',
};
