import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_MASTER_FOODS } from './masterFoodsSeed.mjs';

const DEFAULT_FORMULAS = [
  {
    name: '标准减脂（均衡）',
    description: '适合稳步减脂期：中等碳水 + 高蛋白 + 适中脂肪',
    mode: 'multiplier',
    carbsExpr: 'weight * 2.0',
    proteinExpr: 'weight * 1.8',
    fatExpr: 'weight * 0.7',
    isPreset: true,
  },
  {
    name: '低碳燃脂日',
    description: '适合控糖/低活动量日：降低碳水，提高蛋白质饱腹感',
    mode: 'multiplier',
    carbsExpr: 'weight * 1.2',
    proteinExpr: 'weight * 2.0',
    fatExpr: 'weight * 0.8',
    isPreset: true,
  },
  {
    name: '高碳恢复日',
    description: '适合大运动量或碳循环高碳日，补充肌糖原',
    mode: 'multiplier',
    carbsExpr: 'weight * 3.5',
    proteinExpr: 'weight * 1.6',
    fatExpr: 'weight * 0.6',
    isPreset: true,
  },
  {
    name: '日常维持',
    description: '适合体重达标后的日常均衡保持',
    mode: 'multiplier',
    carbsExpr: 'weight * 3.0',
    proteinExpr: 'weight * 1.6',
    fatExpr: 'weight * 0.9',
    isPreset: true,
  },
];

const DEFAULT_FOODS = [
  {
    name: '水煮鸡胸肉',
    brand: '常见生鲜',
    category: 'meat_egg',
    basisType: 'per_100g',
    servingSizeG: 100,
    caloriesKcal: 133,
    carbsG: 2.5,
    proteinG: 24.6,
    fatG: 2.8,
    source: 'manual',
  },
  {
    name: '即食纯燕麦片',
    brand: '谷物主食',
    category: 'staple',
    basisType: 'per_100g',
    servingSizeG: 100,
    caloriesKcal: 367,
    carbsG: 61.6,
    proteinG: 13.7,
    fatG: 6.7,
    source: 'manual',
  },
  {
    name: '全麦切片吐司',
    brand: '烘焙',
    category: 'staple',
    basisType: 'per_100g',
    servingSizeG: 100,
    caloriesKcal: 246,
    carbsG: 43.2,
    proteinG: 9.8,
    fatG: 3.2,
    source: 'manual',
  },
  {
    name: '无糖希腊酸奶',
    brand: '乳制品',
    category: 'meat_egg',
    basisType: 'per_100g',
    servingSizeG: 100,
    caloriesKcal: 86,
    carbsG: 4.5,
    proteinG: 9.2,
    fatG: 3.4,
    source: 'manual',
  },
  {
    name: '水煮全蛋',
    brand: '常见食材',
    category: 'meat_egg',
    basisType: 'per_serving',
    servingSizeG: 50,
    caloriesKcal: 72,
    carbsG: 0.6,
    proteinG: 6.3,
    fatG: 4.8,
    source: 'manual',
  },
  {
    name: '熟白米饭',
    brand: '日常主食',
    category: 'staple',
    basisType: 'per_100g',
    servingSizeG: 100,
    caloriesKcal: 116,
    carbsG: 25.6,
    proteinG: 2.6,
    fatG: 0.3,
    source: 'manual',
  },
  {
    name: '原味混合坚果',
    brand: '健康油脂',
    category: 'meat_egg',
    basisType: 'per_100g',
    servingSizeG: 100,
    caloriesKcal: 594,
    carbsG: 15.0,
    proteinG: 21.0,
    fatG: 50.0,
    source: 'manual',
  },
  {
    name: '特级初榨橄榄油',
    brand: '烹饪油脂',
    category: 'meat_egg',
    basisType: 'per_100g',
    servingSizeG: 100,
    caloriesKcal: 884,
    carbsG: 0,
    proteinG: 0,
    fatG: 100.0,
    source: 'manual',
  },
  {
    name: '水煮西兰花',
    brand: '常见蔬菜',
    category: 'vegetable',
    basisType: 'per_100g',
    servingSizeG: 100,
    caloriesKcal: 34,
    carbsG: 4.3,
    proteinG: 2.8,
    fatG: 0.4,
    source: 'manual',
  },
  {
    name: '新鲜生菜',
    brand: '常见蔬菜',
    category: 'vegetable',
    basisType: 'per_100g',
    servingSizeG: 100,
    caloriesKcal: 15,
    carbsG: 2.2,
    proteinG: 1.4,
    fatG: 0.2,
    source: 'manual',
  },
  {
    name: '圣女果（小番茄）',
    brand: '常见蔬菜',
    category: 'vegetable',
    basisType: 'per_100g',
    servingSizeG: 100,
    caloriesKcal: 22,
    carbsG: 4.6,
    proteinG: 0.9,
    fatG: 0.2,
    source: 'manual',
  },
];

const VEGETABLE_RE =
  /西兰花|生菜|油麦菜|菠菜|黄瓜|番茄|西红柿|圣女果|青菜|小白菜|大白菜|娃娃菜|芹菜|冬瓜|芦笋|蘑菇|金针菇|菌|蔬菜|沙拉菜|羽衣甘蓝|秋葵|豆芽|甘蓝|胡萝卜|茄子|苦瓜|丝瓜|菜心|空心菜|茼蒿/;

export function inferFoodCategoryServer(food) {
  if (VEGETABLE_RE.test(String(food.name || ''))) return 'vegetable';
  const cCal = Math.max(0, Number(food.carbsG ?? food.carbs_g ?? 0)) * 4;
  const pCal = Math.max(0, Number(food.proteinG ?? food.protein_g ?? 0)) * 4;
  const fCal = Math.max(0, Number(food.fatG ?? food.fat_g ?? 0)) * 9;
  if (cCal >= pCal && cCal >= fCal) return 'staple';
  return 'meat_egg';
}

export function normalizeFoodCategoryServer(raw, fallback) {
  if (raw === 'staple' || raw === 'meat_egg' || raw === 'vegetable') {
    return raw;
  }
  return fallback ? inferFoodCategoryServer(fallback) : 'staple';
}

function localTodayDate() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function openDatabase(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'fitjournal.db');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS profiles (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      current_weight_kg REAL NOT NULL DEFAULT 65.0,
      target_weight_kg REAL NOT NULL DEFAULT 60.0,
      active_formula_id TEXT,
      daily_stair_goal_min INTEGER NOT NULL DEFAULT 30,
      planned_food_ids TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS diet_formulas (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      mode TEXT NOT NULL DEFAULT 'multiplier',
      carbs_expr TEXT NOT NULL,
      protein_expr TEXT NOT NULL,
      fat_expr TEXT NOT NULL,
      is_preset INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_formulas_user ON diet_formulas(user_id);

    CREATE TABLE IF NOT EXISTS foods (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      brand TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'staple',
      basis_type TEXT NOT NULL DEFAULT 'per_100g',
      serving_size_g REAL,
      calories_kcal REAL NOT NULL DEFAULT 0,
      carbs_g REAL NOT NULL DEFAULT 0,
      protein_g REAL NOT NULL DEFAULT 0,
      fat_g REAL NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'manual',
      raw_ocr_text TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_foods_user ON foods(user_id);

    CREATE TABLE IF NOT EXISTS meal_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      log_date TEXT NOT NULL,
      meal_type TEXT NOT NULL,
      food_id TEXT REFERENCES foods(id) ON DELETE SET NULL,
      food_name_snapshot TEXT NOT NULL,
      amount_g REAL NOT NULL DEFAULT 100,
      servings REAL,
      calories_kcal REAL NOT NULL DEFAULT 0,
      carbs_g REAL NOT NULL DEFAULT 0,
      protein_g REAL NOT NULL DEFAULT 0,
      fat_g REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_meals_user_date ON meal_logs(user_id, log_date);

    CREATE TABLE IF NOT EXISTS workout_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      log_date TEXT NOT NULL,
      exercise_type TEXT NOT NULL DEFAULT 'stair_climbing',
      duration_seconds INTEGER NOT NULL,
      started_at TEXT,
      ended_at TEXT,
      estimated_kcal REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_workouts_user_date ON workout_logs(user_id, log_date);

    CREATE TABLE IF NOT EXISTS weight_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      log_date TEXT NOT NULL,
      weight_kg REAL NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      UNIQUE(user_id, log_date)
    );
    CREATE INDEX IF NOT EXISTS idx_weights_user_date ON weight_logs(user_id, log_date);

    CREATE TABLE IF NOT EXISTS user_vision_settings (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      provider TEXT NOT NULL,
      base_url TEXT NOT NULL,
      model TEXT NOT NULL,
      api_key TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS watch_links (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      pair_code TEXT NOT NULL UNIQUE,
      watch_model TEXT NOT NULL DEFAULT 'vivo WATCH GT 2',
      watch_connected_at TEXT,
      timer_state_json TEXT NOT NULL DEFAULT '{}',
      latest_bpm INTEGER,
      avg_bpm INTEGER,
      max_bpm INTEGER,
      min_bpm INTEGER,
      hr_samples_json TEXT NOT NULL DEFAULT '[]',
      last_heartbeat_at TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS master_foods (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      brand TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'staple',
      basis_type TEXT NOT NULL DEFAULT 'per_100g',
      serving_size_g REAL,
      calories_kcal REAL NOT NULL DEFAULT 0,
      carbs_g REAL NOT NULL DEFAULT 0,
      protein_g REAL NOT NULL DEFAULT 0,
      fat_g REAL NOT NULL DEFAULT 0,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_master_foods_user ON master_foods(user_id);

    CREATE TABLE IF NOT EXISTS water_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      log_date TEXT NOT NULL,
      amount_ml INTEGER NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_water_user_date ON water_logs(user_id, log_date);
  `);

  // 平滑迁移既有数据库：为 profiles 补充饮水目标/提醒字段及总库初始化标志
  const profileCols = db.prepare('PRAGMA table_info(profiles)').all();
  const addProfileCol = (name, ddl) => {
    if (!profileCols.some((c) => c.name === name)) {
      db.exec(`ALTER TABLE profiles ADD COLUMN ${ddl};`);
    }
  };
  addProfileCol('daily_water_goal_ml', 'daily_water_goal_ml INTEGER NOT NULL DEFAULT 2500');
  addProfileCol('daily_water_count', 'daily_water_count INTEGER NOT NULL DEFAULT 8');
  addProfileCol('water_reminder_enabled', 'water_reminder_enabled INTEGER NOT NULL DEFAULT 1');
  addProfileCol('water_start_time', "water_start_time TEXT NOT NULL DEFAULT '08:00'");
  addProfileCol('water_end_time', "water_end_time TEXT NOT NULL DEFAULT '21:30'");
  addProfileCol('water_schedule_times', "water_schedule_times TEXT NOT NULL DEFAULT '[]'");
  addProfileCol('master_foods_seeded', 'master_foods_seeded INTEGER NOT NULL DEFAULT 0');

  // 平滑迁移既有数据库：为 diet_formulas 补充蒸米饭系数（仅生米生效）
  const formulaCols = db.prepare('PRAGMA table_info(diet_formulas)').all();
  if (!formulaCols.some((c) => c.name === 'rice_water_ratio')) {
    db.exec('ALTER TABLE diet_formulas ADD COLUMN rice_water_ratio REAL NOT NULL DEFAULT 1.5;');
  }

  // 平滑迁移既有数据库：为 foods 表补充 category 字段并智能回填
  const foodCols = db.prepare('PRAGMA table_info(foods)').all();
  if (!foodCols.some((c) => c.name === 'category')) {
    db.exec("ALTER TABLE foods ADD COLUMN category TEXT NOT NULL DEFAULT 'staple';");
    const existingFoods = db
      .prepare('SELECT id, name, carbs_g, protein_g, fat_g FROM foods')
      .all();
    const updateCat = db.prepare('UPDATE foods SET category = ? WHERE id = ?');
    for (const row of existingFoods) {
      updateCat.run(inferFoodCategoryServer(row), row.id);
    }
  }

  // 平滑迁移既有数据库：为 workout_logs 补充手表心率统计字段
  const workoutCols = db.prepare('PRAGMA table_info(workout_logs)').all();
  if (!workoutCols.some((c) => c.name === 'avg_heart_rate')) {
    db.exec('ALTER TABLE workout_logs ADD COLUMN avg_heart_rate INTEGER;');
  }
  if (!workoutCols.some((c) => c.name === 'max_heart_rate')) {
    db.exec('ALTER TABLE workout_logs ADD COLUMN max_heart_rate INTEGER;');
  }

  return db;
}

export function seedUserDefaults(db, userId) {
  const now = new Date().toISOString();
  const insertFormula = db.prepare(`
    INSERT INTO diet_formulas (id, user_id, name, description, mode, carbs_expr, protein_expr, fat_expr, is_preset, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let firstFormulaId = null;
  for (const f of DEFAULT_FORMULAS) {
    const id = crypto.randomUUID();
    if (!firstFormulaId) firstFormulaId = id;
    insertFormula.run(
      id,
      userId,
      f.name,
      f.description,
      f.mode,
      f.carbsExpr,
      f.proteinExpr,
      f.fatExpr,
      f.isPreset ? 1 : 0,
      now
    );
  }

  const insertFood = db.prepare(`
    INSERT INTO foods (id, user_id, name, brand, category, basis_type, serving_size_g, calories_kcal, carbs_g, protein_g, fat_g, source, raw_ocr_text, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const food of DEFAULT_FOODS) {
    insertFood.run(
      crypto.randomUUID(),
      userId,
      food.name,
      food.brand,
      food.category,
      food.basisType,
      food.servingSizeG,
      food.caloriesKcal,
      food.carbsG,
      food.proteinG,
      food.fatG,
      food.source,
      null,
      now
    );
  }

  db.prepare(`
    INSERT INTO profiles (user_id, current_weight_kg, target_weight_kg, active_formula_id, daily_stair_goal_min, planned_food_ids, updated_at)
    VALUES (?, 65, 60, ?, 30, '[]', ?)
  `).run(userId, firstFormulaId, now);

  db.prepare(`
    INSERT INTO weight_logs (id, user_id, log_date, weight_kg, notes, created_at)
    VALUES (?, ?, ?, 65, '初始基准体重', ?)
  `).run(crypto.randomUUID(), userId, localTodayDate(), now);
}

export function mapProfile(row) {
  let planned = [];
  try {
    const parsed = JSON.parse(row.planned_food_ids || '[]');
    if (Array.isArray(parsed)) {
      planned = parsed.filter((x) => typeof x === 'string');
    }
  } catch {
    planned = [];
  }
  let waterSchedule = [];
  try {
    const parsed = JSON.parse(row.water_schedule_times || '[]');
    if (Array.isArray(parsed)) {
      waterSchedule = parsed.filter((x) => typeof x === 'string');
    }
  } catch {
    waterSchedule = [];
  }
  return {
    id: row.user_id,
    currentWeightKg: Number(row.current_weight_kg),
    targetWeightKg: Number(row.target_weight_kg),
    activeFormulaId: row.active_formula_id ?? null,
    dailyStairGoalMin: Number(row.daily_stair_goal_min ?? 30),
    plannedFoodIds: planned,
    dailyWaterGoalMl: Number(row.daily_water_goal_ml ?? 2500),
    dailyWaterCount: Number(row.daily_water_count ?? 8),
    waterReminderEnabled: Boolean(row.water_reminder_enabled ?? 1),
    waterStartTime: row.water_start_time ?? '08:00',
    waterEndTime: row.water_end_time ?? '21:30',
    waterScheduleTimes: waterSchedule,
    updatedAt: row.updated_at,
  };
}

export function mapFormula(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    mode: row.mode,
    carbsExpr: row.carbs_expr,
    proteinExpr: row.protein_expr,
    fatExpr: row.fat_expr,
    riceWaterRatio: Number(row.rice_water_ratio ?? 1.5),
    isPreset: Boolean(row.is_preset),
    createdAt: row.created_at,
  };
}

export function mapFood(row) {
  return {
    id: row.id,
    name: row.name,
    brand: row.brand ?? '',
    category: normalizeFoodCategoryServer(row.category, row),
    basisType: row.basis_type,
    servingSizeG: row.serving_size_g !== null ? Number(row.serving_size_g) : null,
    caloriesKcal: Number(row.calories_kcal),
    carbsG: Number(row.carbs_g),
    proteinG: Number(row.protein_g),
    fatG: Number(row.fat_g),
    source: row.source,
    rawOcrText: row.raw_ocr_text ?? null,
    createdAt: row.created_at,
  };
}

export function mapMeal(row) {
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

export function mapWorkout(row) {
  return {
    id: row.id,
    logDate: row.log_date,
    exerciseType: row.exercise_type,
    durationSeconds: Number(row.duration_seconds),
    startedAt: row.started_at ?? null,
    endedAt: row.ended_at ?? null,
    estimatedKcal: Number(row.estimated_kcal),
    avgHeartRate: row.avg_heart_rate != null ? Number(row.avg_heart_rate) : null,
    maxHeartRate: row.max_heart_rate != null ? Number(row.max_heart_rate) : null,
    createdAt: row.created_at,
  };
}

export function generateUniquePairCode(db) {
  for (let i = 0; i < 20; i++) {
    const code = String(crypto.randomInt(100000, 1000000));
    const exists = db
      .prepare('SELECT user_id FROM watch_links WHERE pair_code = ?')
      .get(code);
    if (!exists) return code;
  }
  return String(Date.now()).slice(-6);
}

export function getOrCreateWatchLink(db, userId) {
  let row = db
    .prepare('SELECT * FROM watch_links WHERE user_id = ?')
    .get(userId);
  if (!row) {
    const now = new Date().toISOString();
    const code = generateUniquePairCode(db);
    db.prepare(`
      INSERT INTO watch_links (user_id, pair_code, watch_model, timer_state_json, hr_samples_json, updated_at)
      VALUES (?, ?, 'vivo WATCH GT 2', '{}', '[]', ?)
    `).run(userId, code, now);
    row = db.prepare('SELECT * FROM watch_links WHERE user_id = ?').get(userId);
  }
  return row;
}

export function mapWatchLink(row) {
  let timerState = {
    status: 'idle',
    mode: 'countdown',
    accumulatedMs: 0,
    startedAt: null,
    goalSeconds: 1800,
    updatedAt: 0,
  };
  try {
    const parsed = JSON.parse(row.timer_state_json || '{}');
    if (parsed && typeof parsed === 'object' && parsed.status) {
      timerState = {
        status: parsed.status,
        mode: parsed.mode === 'stopwatch' ? 'stopwatch' : 'countdown',
        accumulatedMs: Number(parsed.accumulatedMs || 0),
        startedAt: parsed.startedAt != null ? Number(parsed.startedAt) : null,
        goalSeconds: Number(parsed.goalSeconds || 1800),
        updatedAt: Number(parsed.updatedAt || 0),
      };
    }
  } catch {
    // 忽略解析错误
  }

  let samples = [];
  try {
    const parsedSamples = JSON.parse(row.hr_samples_json || '[]');
    if (Array.isArray(parsedSamples)) {
      samples = parsedSamples
        .filter((s) => s && Number.isFinite(Number(s.bpm)) && Number.isFinite(Number(s.ts)))
        .map((s) => ({ bpm: Math.round(Number(s.bpm)), ts: Number(s.ts) }));
    }
  } catch {
    samples = [];
  }

  const lastMs = row.last_heartbeat_at ? Date.parse(row.last_heartbeat_at) : 0;
  const connected = Number.isFinite(lastMs) && Date.now() - lastMs <= 15000;

  return {
    pairCode: row.pair_code,
    watchModel: row.watch_model || 'vivo WATCH GT 2',
    connected,
    watchConnectedAt: row.watch_connected_at ?? null,
    lastHeartbeatAt: row.last_heartbeat_at ?? null,
    timerState,
    heartRate: {
      latestBpm: row.latest_bpm != null ? Number(row.latest_bpm) : null,
      avgBpm: row.avg_bpm != null ? Number(row.avg_bpm) : null,
      maxBpm: row.max_bpm != null ? Number(row.max_bpm) : null,
      minBpm: row.min_bpm != null ? Number(row.min_bpm) : null,
      samples,
    },
  };
}

export function mapWeight(row) {
  return {
    id: row.id,
    logDate: row.log_date,
    weightKg: Number(row.weight_kg),
    notes: row.notes ?? '',
    createdAt: row.created_at,
  };
}

export function mapWaterLog(row) {
  return {
    id: row.id,
    logDate: row.log_date,
    amountMl: Number(row.amount_ml),
    note: row.note ?? '',
    createdAt: row.created_at,
  };
}

export function mapMasterFood(row) {
  return {
    id: row.id,
    name: row.name,
    brand: row.brand ?? '',
    category: normalizeFoodCategoryServer(row.category, row),
    basisType: row.basis_type || 'per_100g',
    servingSizeG: row.serving_size_g !== null ? Number(row.serving_size_g) : 100,
    caloriesKcal: Number(row.calories_kcal),
    carbsG: Number(row.carbs_g),
    proteinG: Number(row.protein_g),
    fatG: Number(row.fat_g),
    note: row.note ?? '',
    createdAt: row.created_at,
  };
}

export function ensureMasterFoodsSeeded(db, userId) {
  const profileRow = db
    .prepare('SELECT master_foods_seeded FROM profiles WHERE user_id = ?')
    .get(userId);
  if (!profileRow || profileRow.master_foods_seeded) return;

  const existingCount = db
    .prepare('SELECT COUNT(*) AS cnt FROM master_foods WHERE user_id = ?')
    .get(userId);

  if (!existingCount || Number(existingCount.cnt) === 0) {
    const now = new Date().toISOString();
    const insertStmt = db.prepare(`
      INSERT INTO master_foods (id, user_id, name, brand, category, basis_type, serving_size_g, calories_kcal, carbs_g, protein_g, fat_g, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const item of DEFAULT_MASTER_FOODS) {
      insertStmt.run(
        crypto.randomUUID(),
        userId,
        item.name,
        item.brand || '',
        item.category,
        item.basisType || 'per_100g',
        item.servingSizeG ?? 100,
        Number(item.caloriesKcal || 0),
        Number(item.carbsG || 0),
        Number(item.proteinG || 0),
        Number(item.fatG || 0),
        item.note || '',
        now
      );
    }
  }
  db.prepare('UPDATE profiles SET master_foods_seeded = 1 WHERE user_id = ?').run(userId);
}

export function resetMasterFoodsForUser(db, userId) {
  db.prepare('DELETE FROM master_foods WHERE user_id = ?').run(userId);
  db.prepare('UPDATE profiles SET master_foods_seeded = 0 WHERE user_id = ?').run(userId);
  ensureMasterFoodsSeeded(db, userId);
  return db
    .prepare('SELECT * FROM master_foods WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId)
    .map(mapMasterFood);
}

export function getSnapshot(db, userId) {
  let profileRow = db
    .prepare('SELECT * FROM profiles WHERE user_id = ?')
    .get(userId);
  if (!profileRow) {
    seedUserDefaults(db, userId);
    profileRow = db
      .prepare('SELECT * FROM profiles WHERE user_id = ?')
      .get(userId);
  }
  ensureMasterFoodsSeeded(db, userId);
  profileRow = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(userId);

  const formulas = db
    .prepare('SELECT * FROM diet_formulas WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId)
    .map(mapFormula);

  const foods = db
    .prepare('SELECT * FROM foods WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId)
    .map(mapFood);

  const masterFoods = db
    .prepare('SELECT * FROM master_foods WHERE user_id = ? ORDER BY created_at ASC')
    .all(userId)
    .map(mapMasterFood);

  const mealLogs = db
    .prepare('SELECT * FROM meal_logs WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId)
    .map(mapMeal);

  const workoutLogs = db
    .prepare('SELECT * FROM workout_logs WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId)
    .map(mapWorkout);

  const weightLogs = db
    .prepare('SELECT * FROM weight_logs WHERE user_id = ? ORDER BY log_date ASC')
    .all(userId)
    .map(mapWeight);

  const waterLogs = db
    .prepare('SELECT * FROM water_logs WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId)
    .map(mapWaterLog);

  return {
    profile: mapProfile(profileRow),
    formulas,
    foods,
    masterFoods,
    mealLogs,
    workoutLogs,
    weightLogs,
    waterLogs,
  };
}
