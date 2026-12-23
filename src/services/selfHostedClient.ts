import type { MasterFoodEntry } from '../data/masterFoodCatalog';
import type { RadioStation } from '../data/radioStations';
import type {
  DailyRecipePlan,
  DietFormula,
  ExportBackupData,
  FoodCategory,
  FoodItem,
  MacroTargets,
  MealLog,
  UserProfile,
  WaterLog,
  WeightLog,
  WorkoutLog,
} from '../types/domain';
import type { AppDataSnapshot, DataRepository } from './repository';

const API_BASE = (
  (import.meta.env.VITE_API_BASE as string | undefined) || ''
).replace(/\/$/, '');

const TOKEN_STORAGE_KEY = 'fitjournal_selfhosted_token_v1';

export interface SelfHostedUser {
  id: string;
  email: string;
}

export type VisionProviderId = 'dashscope' | 'zhipu' | 'custom';

export interface VisionConfigStatus {
  configured: boolean;
  source: 'user' | 'env' | 'none';
  provider: VisionProviderId;
  baseUrl: string;
  model: string;
  keyMask: string;
}

export interface VisionOcrResult {
  name: string;
  brand: string;
  category?: FoodCategory;
  basisType: 'per_100g' | 'per_100ml' | 'per_serving';
  servingSizeG: number | null;
  energyKj: number | null;
  caloriesKcal: number;
  carbsG: number;
  proteinG: number;
  fatG: number;
  warnings: string[];
  model: string;
  rawText: string;
}

export interface WatchHeartRateSample {
  bpm: number;
  ts: number;
}

export interface WatchTimerSyncPayload {
  status: 'idle' | 'running' | 'paused';
  mode: 'countdown' | 'stopwatch';
  accumulatedMs: number;
  startedAt: number | null;
  goalSeconds: number;
  updatedAt?: number;
}

export interface WatchLinkSnapshot {
  pairCode: string;
  watchModel: string;
  connected: boolean;
  watchConnectedAt: string | null;
  lastHeartbeatAt: string | null;
  timerState: WatchTimerSyncPayload;
  heartRate: {
    latestBpm: number | null;
    avgBpm: number | null;
    maxBpm: number | null;
    minBpm: number | null;
    samples: WatchHeartRateSample[];
  };
  serverNowMs?: number;
}

export function getSelfHostedToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setSelfHostedToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // 忽略存储限制
  }
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  withAuth = true
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (withAuth) {
    const token = getSelfHostedToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    // 非 JSON 响应
  }

  if (!res.ok) {
    if (res.status === 401 && withAuth) {
      setSelfHostedToken(null);
    }
    const errMsg =
      typeof json.error === 'string'
        ? json.error
        : `请求失败 (${res.status})`;
    throw new Error(errMsg);
  }

  return json as T;
}

export async function probeSelfHostedBackend(): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 2200);
  try {
    const res = await fetch(`${API_BASE}/api/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { ok?: boolean; mode?: string };
    return Boolean(data?.ok && data?.mode === 'selfhosted');
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function selfHostedRegister(
  email: string,
  password: string
): Promise<SelfHostedUser> {
  const data = await apiRequest<{ token: string; user: SelfHostedUser }>(
    '/api/auth/register',
    {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    },
    false
  );
  setSelfHostedToken(data.token);
  return data.user;
}

export async function selfHostedLogin(
  email: string,
  password: string
): Promise<SelfHostedUser> {
  const data = await apiRequest<{ token: string; user: SelfHostedUser }>(
    '/api/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    },
    false
  );
  setSelfHostedToken(data.token);
  return data.user;
}

export async function selfHostedGetMe(): Promise<SelfHostedUser | null> {
  const token = getSelfHostedToken();
  if (!token) return null;
  try {
    const data = await apiRequest<{ user: SelfHostedUser }>('/api/auth/me');
    return data.user;
  } catch {
    setSelfHostedToken(null);
    return null;
  }
}

export function selfHostedSignOut(): void {
  setSelfHostedToken(null);
}

export async function getVisionConfig(): Promise<VisionConfigStatus> {
  return apiRequest<VisionConfigStatus>('/api/ocr/config');
}

export async function saveVisionConfig(payload: {
  provider?: VisionProviderId;
  baseUrl?: string;
  model?: string;
  apiKey?: string;
  clear?: boolean;
}): Promise<VisionConfigStatus> {
  return apiRequest<VisionConfigStatus>('/api/ocr/config', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function recognizeNutritionViaVision(
  imageDataUrl: string
): Promise<VisionOcrResult> {
  return apiRequest<VisionOcrResult>('/api/ocr/nutrition', {
    method: 'POST',
    body: JSON.stringify({ imageDataUrl }),
  });
}

export async function getWatchLink(): Promise<WatchLinkSnapshot> {
  return apiRequest<WatchLinkSnapshot>('/api/watch/link');
}

export async function regenerateWatchPairCode(): Promise<WatchLinkSnapshot> {
  return apiRequest<WatchLinkSnapshot>('/api/watch/link/regenerate', {
    method: 'POST',
  });
}

export async function pushWatchTimerState(
  payload: WatchTimerSyncPayload
): Promise<{ ok: boolean; timerState: WatchTimerSyncPayload; serverNowMs: number }> {
  return apiRequest('/api/watch/timer', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function resetWatchHeartRate(): Promise<{ ok: boolean }> {
  return apiRequest('/api/watch/reset-hr', {
    method: 'POST',
  });
}

export async function requestDailyRecipePlan(payload: {
  staples: Array<{ name: string; amountG: number }>;
  meatEggs: Array<{ name: string; amountG: number }>;
  vegetables: Array<{ name: string; amountG: number }>;
  targets: MacroTargets;
  riceWaterRatio: number;
}): Promise<DailyRecipePlan> {
  return apiRequest<DailyRecipePlan>('/api/diet/plan-recipes', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchRadioStations(params?: {
  category?: string;
  q?: string;
}): Promise<{
  stations: RadioStation[];
  source: 'live' | 'preset_fallback';
  updatedAt?: string;
}> {
  const qs = new URLSearchParams();
  if (params?.category) qs.set('category', params.category);
  if (params?.q) qs.set('q', params.q);
  const query = qs.toString();
  return apiRequest(
    `/api/radio/stations${query ? `?${query}` : ''}`,
    { method: 'GET' },
    false
  );
}

export class SelfHostedRepository implements DataRepository {
  async loadAll(): Promise<AppDataSnapshot> {
    return apiRequest<AppDataSnapshot>('/api/snapshot');
  }

  async saveProfile(patch: Partial<UserProfile>): Promise<UserProfile> {
    return apiRequest<UserProfile>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  }

  async createFormula(
    input: Omit<DietFormula, 'id' | 'createdAt'>
  ): Promise<DietFormula> {
    return apiRequest<DietFormula>('/api/formulas', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async updateFormula(
    id: string,
    input: Partial<Omit<DietFormula, 'id' | 'createdAt'>>
  ): Promise<DietFormula> {
    return apiRequest<DietFormula>(`/api/formulas/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  }

  async deleteFormula(id: string): Promise<void> {
    await apiRequest(`/api/formulas/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  async createFood(input: Omit<FoodItem, 'id' | 'createdAt'>): Promise<FoodItem> {
    return apiRequest<FoodItem>('/api/foods', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async updateFood(
    id: string,
    input: Partial<Omit<FoodItem, 'id' | 'createdAt'>>
  ): Promise<FoodItem> {
    return apiRequest<FoodItem>(`/api/foods/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  }

  async deleteFood(id: string): Promise<void> {
    await apiRequest(`/api/foods/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  async createMealLog(input: Omit<MealLog, 'id' | 'createdAt'>): Promise<MealLog> {
    return apiRequest<MealLog>('/api/meals', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async deleteMealLog(id: string): Promise<void> {
    await apiRequest(`/api/meals/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  async createWorkoutLog(
    input: Omit<WorkoutLog, 'id' | 'createdAt'>
  ): Promise<WorkoutLog> {
    return apiRequest<WorkoutLog>('/api/workouts', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async deleteWorkoutLog(id: string): Promise<void> {
    await apiRequest(`/api/workouts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  async upsertWeightLog(
    input: Omit<WeightLog, 'id' | 'createdAt'>
  ): Promise<WeightLog> {
    return apiRequest<WeightLog>('/api/weights', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  }

  async importBackup(backup: ExportBackupData): Promise<void> {
    await apiRequest('/api/import', {
      method: 'POST',
      body: JSON.stringify(backup),
    });
  }

  async createMasterFood(
    input: Omit<MasterFoodEntry, 'id'>
  ): Promise<MasterFoodEntry> {
    return apiRequest<MasterFoodEntry>('/api/master-foods', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async updateMasterFood(
    id: string,
    input: Partial<Omit<MasterFoodEntry, 'id'>>
  ): Promise<MasterFoodEntry> {
    return apiRequest<MasterFoodEntry>(
      `/api/master-foods/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(input),
      }
    );
  }

  async deleteMasterFood(id: string): Promise<void> {
    await apiRequest(`/api/master-foods/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  async resetMasterFoods(): Promise<MasterFoodEntry[]> {
    return apiRequest<MasterFoodEntry[]>('/api/master-foods/reset', {
      method: 'POST',
    });
  }

  async createWaterLog(
    input: Omit<WaterLog, 'id' | 'createdAt'>
  ): Promise<WaterLog> {
    return apiRequest<WaterLog>('/api/water', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  async deleteWaterLog(id: string): Promise<void> {
    await apiRequest(`/api/water/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }
}
