import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  hashPassword,
  loadOrCreateSecret,
  signToken,
  verifyPassword,
  verifyToken,
} from './auth.mjs';
import {
  ensureMasterFoodsSeeded,
  generateUniquePairCode,
  getOrCreateWatchLink,
  getSnapshot,
  mapFood,
  mapFormula,
  mapMasterFood,
  mapMeal,
  mapProfile,
  mapWatchLink,
  mapWaterLog,
  mapWeight,
  mapWorkout,
  normalizeFoodCategoryServer,
  openDatabase,
  resetMasterFoodsForUser,
  seedUserDefaults,
} from './db.mjs';
import {
  VISION_PRESETS,
  maskApiKey,
  recognizeNutritionWithVision,
} from './vision.mjs';
import { generateDailyRecipePlan } from './recipePlanner.mjs';
import { queryRadioStations } from './radioCatalog.mjs';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.apk': 'application/vnd.android.package-archive',
  '.rpk': 'application/octet-stream',
};

const DEFAULT_APP_VERSION = {
  versionCode: 9,
  versionName: '1.2.3',
  minSupportedCode: 1,
  releasedAt: '2026-12-23',
  changelog: [
    '爬楼梯锻炼新增免费运动电台播放器（Radio Browser），内置 9 个实测可用国内/燃脂/拉伸直连电台，支持在线搜台与星标收藏',
    '支持与爬楼梯计时器自动联动（开始即播、暂停/打卡自动暂停）、30 分钟结束响铃前自动暂停避免串音、试听提醒自动压低音量',
    '接入 Media Session API，支持安卓锁屏通知栏与 vivo WATCH GT 2 媒体控制页直接暂停/切台，切去喝水或饮食页不断音',
    '保留抖音收藏 16 道菜谱推荐与 BLE 心率广播直连等全部能力',
  ],
};

function resolveEffectiveReleasesDir(preferredDir) {
  const candidates = [];
  if (preferredDir) candidates.push(preferredDir);
  candidates.push(path.resolve(process.cwd(), 'release'));
  for (const dir of candidates) {
    if (
      dir &&
      (fs.existsSync(path.join(dir, 'fit-journal-latest.apk')) ||
        fs.existsSync(path.join(dir, 'version.json')))
    ) {
      return dir;
    }
  }
  return preferredDir || path.resolve(process.cwd(), 'release');
}

function readAppVersionInfo(releasesDir) {
  const resolvedDir = resolveEffectiveReleasesDir(releasesDir);
  let meta = { ...DEFAULT_APP_VERSION };
  const metaPath = path.join(resolvedDir, 'version.json');
  if (fs.existsSync(metaPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        meta = { ...meta, ...parsed };
      }
    } catch {
      // 忽略损坏的 version.json，使用默认值
    }
  }
  const apkPath = path.join(resolvedDir, 'fit-journal-latest.apk');
  const apkAvailable = fs.existsSync(apkPath) && fs.statSync(apkPath).isFile();
  const sizeBytes = apkAvailable ? fs.statSync(apkPath).size : 0;
  return {
    versionCode: Number(meta.versionCode) || DEFAULT_APP_VERSION.versionCode,
    versionName: String(meta.versionName || DEFAULT_APP_VERSION.versionName),
    minSupportedCode: Number(meta.minSupportedCode) || 1,
    releasedAt: String(meta.releasedAt || DEFAULT_APP_VERSION.releasedAt),
    changelog: Array.isArray(meta.changelog)
      ? meta.changelog.map((item) => String(item))
      : DEFAULT_APP_VERSION.changelog,
    sha256: meta.sha256 ? String(meta.sha256) : undefined,
    apkAvailable,
    sizeBytes,
    downloadUrl: '/downloads/fit-journal-latest.apk',
    downloadPageUrl: '/download',
  };
}

function serveDownloadFile(req, res, releasesDir, rawFilename) {
  if (!/^[A-Za-z0-9._-]+\.(apk|rpk)$/i.test(rawFilename)) {
    sendJson(res, 400, { error: '无效的下载文件名' });
    return;
  }
  const resolvedDir = resolveEffectiveReleasesDir(releasesDir);
  const safeBase = path.resolve(resolvedDir);
  const target = path.resolve(safeBase, rawFilename);
  if (!target.startsWith(`${safeBase}${path.sep}`)) {
    sendJson(res, 403, { error: '禁止访问该路径' });
    return;
  }
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
    sendJson(res, 404, { error: '安装包暂未发布' });
    return;
  }

  const stat = fs.statSync(target);
  const ext = path.extname(target).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  let downloadName = rawFilename;
  if (rawFilename === 'fit-journal-latest.apk') {
    const info = readAppVersionInfo(releasesDir);
    const safeVer = info.versionName.replace(/[^A-Za-z0-9._-]/g, '');
    downloadName = `fit-journal-v${safeVer || 'latest'}.apk`;
  }

  res.writeHead(200, {
    'Content-Type': mime,
    'Content-Length': stat.size,
    'Cache-Control': 'no-cache',
    'Access-Control-Allow-Origin': '*',
    'Content-Disposition': `attachment; filename="${downloadName}"; filename*=UTF-8''${encodeURIComponent(downloadName)}`,
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(target).pipe(res);
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('请求体过大'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('JSON 格式无效'));
      }
    });
    req.on('error', reject);
  });
}

function serveStaticFile(res, distDir, reqPath) {
  if (!distDir || !fs.existsSync(distDir)) {
    sendJson(res, 404, { error: '前端尚未构建（缺少 dist 目录）' });
    return;
  }

  const safePath = path
    .normalize(decodeURIComponent(reqPath.split('?')[0]))
    .replace(/^(\.\.[/\\])+/, '');
  let target = path.join(distDir, safePath === '/' ? 'index.html' : safePath);

  if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    target = path.join(distDir, 'index.html');
  }

  if (!fs.existsSync(target)) {
    sendJson(res, 404, { error: '页面不存在' });
    return;
  }

  const ext = path.extname(target).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const cacheControl =
    ext === '.html' || target.endsWith('sw.js')
      ? 'no-cache'
      : 'public, max-age=31536000, immutable';

  res.writeHead(200, {
    'Content-Type': mime,
    'Cache-Control': cacheControl,
  });
  fs.createReadStream(target).pipe(res);
}

function resolveVisionConfig(db, userId) {
  const row = db
    .prepare('SELECT * FROM user_vision_settings WHERE user_id = ?')
    .get(userId);
  if (row && row.api_key) {
    return {
      configured: true,
      source: 'user',
      provider: row.provider,
      baseUrl: row.base_url,
      model: row.model,
      apiKey: row.api_key,
      keyMask: maskApiKey(row.api_key),
    };
  }
  const envKey = process.env.VISION_API_KEY || '';
  if (envKey) {
    const provider = process.env.VISION_PROVIDER || 'dashscope';
    const preset = VISION_PRESETS[provider] || VISION_PRESETS.dashscope;
    return {
      configured: true,
      source: 'env',
      provider,
      baseUrl: process.env.VISION_BASE_URL || preset.baseUrl,
      model: process.env.VISION_MODEL || preset.model,
      apiKey: envKey,
      keyMask: maskApiKey(envKey),
    };
  }
  return {
    configured: false,
    source: 'none',
    provider: 'dashscope',
    baseUrl: VISION_PRESETS.dashscope.baseUrl,
    model: VISION_PRESETS.dashscope.model,
    apiKey: '',
    keyMask: '',
  };
}

export function createFitJournalServer({
  dataDir = path.resolve(process.cwd(), 'data'),
  distDir = path.resolve(process.cwd(), 'dist'),
  releasesDir = process.env.RELEASES_DIR || path.join(dataDir, 'releases'),
} = {}) {
  const db = openDatabase(dataDir);
  const jwtSecret = loadOrCreateSecret(dataDir);

  function requireAuth(req, res) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const payload = verifyToken(token, jwtSecret);
    if (!payload || !payload.sub) {
      sendJson(res, 401, { error: '登录已失效，请重新登录' });
      return null;
    }
    const userRow = db
      .prepare('SELECT id, email FROM users WHERE id = ?')
      .get(payload.sub);
    if (!userRow) {
      sendJson(res, 401, { error: '账号不存在，请重新登录' });
      return null;
    }
    return userRow;
  }

  const server = http.createServer(async (req, res) => {
    const method = req.method || 'GET';
    const rawUrl = req.url || '/';
    const urlPath = rawUrl.split('?')[0];

    if (method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      });
      res.end();
      return;
    }

    try {
      if (urlPath === '/api/health' && method === 'GET') {
        sendJson(res, 200, { ok: true, mode: 'selfhosted' });
        return;
      }

      if (urlPath === '/api/app/version' && method === 'GET') {
        sendJson(res, 200, readAppVersionInfo(releasesDir));
        return;
      }

      if (urlPath === '/api/radio/stations' && method === 'GET') {
        const parsedUrl = new URL(rawUrl, 'http://localhost');
        const category = parsedUrl.searchParams.get('category') || 'all';
        const q = parsedUrl.searchParams.get('q') || '';
        const live = parsedUrl.searchParams.get('live') !== '0';
        const result = await queryRadioStations({ category, q, live });
        sendJson(res, 200, result);
        return;
      }

      if (
        urlPath.startsWith('/downloads/') &&
        (method === 'GET' || method === 'HEAD')
      ) {
        let filename = '';
        try {
          filename = decodeURIComponent(urlPath.slice('/downloads/'.length));
        } catch {
          sendJson(res, 400, { error: '下载路径编码无效' });
          return;
        }
        serveDownloadFile(req, res, releasesDir, filename);
        return;
      }

      if (urlPath === '/api/ocr/config' && method === 'GET') {
        const user = requireAuth(req, res);
        if (!user) return;
        const cfg = resolveVisionConfig(db, user.id);
        sendJson(res, 200, {
          configured: cfg.configured,
          source: cfg.source,
          provider: cfg.provider,
          baseUrl: cfg.baseUrl,
          model: cfg.model,
          keyMask: cfg.keyMask,
        });
        return;
      }

      if (urlPath === '/api/ocr/config' && method === 'PUT') {
        const user = requireAuth(req, res);
        if (!user) return;
        const body = await readJsonBody(req);
        if (body.clear) {
          db.prepare('DELETE FROM user_vision_settings WHERE user_id = ?').run(
            user.id
          );
          const cfg = resolveVisionConfig(db, user.id);
          sendJson(res, 200, {
            configured: cfg.configured,
            source: cfg.source,
            provider: cfg.provider,
            baseUrl: cfg.baseUrl,
            model: cfg.model,
            keyMask: cfg.keyMask,
          });
          return;
        }

        const provider = String(body.provider || 'dashscope');
        const preset = VISION_PRESETS[provider] || VISION_PRESETS.custom;
        const baseUrl = String(body.baseUrl || preset.baseUrl || '').trim();
        const model = String(body.model || preset.model || '').trim();
        const existing = db
          .prepare('SELECT api_key FROM user_vision_settings WHERE user_id = ?')
          .get(user.id);
        const apiKey = String(body.apiKey || existing?.api_key || '').trim();

        if (!baseUrl || !model || !apiKey) {
          sendJson(res, 400, {
            error: '请完整填写接口地址 (Base URL)、模型名称与 API Key',
          });
          return;
        }

        const now = new Date().toISOString();
        db.prepare(`
          INSERT INTO user_vision_settings (user_id, provider, base_url, model, api_key, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id) DO UPDATE SET
            provider = excluded.provider,
            base_url = excluded.base_url,
            model = excluded.model,
            api_key = excluded.api_key,
            updated_at = excluded.updated_at
        `).run(user.id, provider, baseUrl, model, apiKey, now);

        const cfg = resolveVisionConfig(db, user.id);
        sendJson(res, 200, {
          configured: cfg.configured,
          source: cfg.source,
          provider: cfg.provider,
          baseUrl: cfg.baseUrl,
          model: cfg.model,
          keyMask: cfg.keyMask,
        });
        return;
      }

      if (urlPath === '/api/ocr/nutrition' && method === 'POST') {
        const user = requireAuth(req, res);
        if (!user) return;
        const cfg = resolveVisionConfig(db, user.id);
        if (!cfg.configured) {
          sendJson(res, 400, {
            error: '尚未配置 AI 视觉识图 Key，请先在识别窗填入阿里云百炼或智谱 API Key',
          });
          return;
        }
        const body = await readJsonBody(req, 8 * 1024 * 1024);
        const imageDataUrl = String(body.imageDataUrl || '').trim();
        if (!imageDataUrl.startsWith('data:image/')) {
          sendJson(res, 400, { error: '请先上传有效的营养成分表图片' });
          return;
        }
        const result = await recognizeNutritionWithVision({
          imageDataUrl,
          baseUrl: cfg.baseUrl,
          apiKey: cfg.apiKey,
          model: cfg.model,
        });
        sendJson(res, 200, result);
        return;
      }

      if (urlPath === '/api/auth/register' && method === 'POST') {
        const body = await readJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        if (!email || !email.includes('@')) {
          sendJson(res, 400, { error: '请输入有效的邮箱地址' });
          return;
        }
        if (password.length < 6) {
          sendJson(res, 400, { error: '密码至少需要 6 位' });
          return;
        }
        const existing = db
          .prepare('SELECT id FROM users WHERE email = ?')
          .get(email);
        if (existing) {
          sendJson(res, 409, { error: '该邮箱已注册，请直接切换到「账号登录」' });
          return;
        }

        const userId = crypto.randomUUID();
        const now = new Date().toISOString();
        const pwHash = hashPassword(password);
        db.prepare(
          'INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)'
        ).run(userId, email, pwHash, now);
        seedUserDefaults(db, userId);

        const token = signToken({ sub: userId, email }, jwtSecret);
        sendJson(res, 201, { token, user: { id: userId, email } });
        return;
      }

      if (urlPath === '/api/auth/login' && method === 'POST') {
        const body = await readJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const row = db
          .prepare('SELECT id, email, password_hash FROM users WHERE email = ?')
          .get(email);
        if (!row || !verifyPassword(password, row.password_hash)) {
          sendJson(res, 401, { error: '邮箱或密码不正确，请检查后重试' });
          return;
        }
        const token = signToken({ sub: row.id, email: row.email }, jwtSecret);
        sendJson(res, 200, { token, user: { id: row.id, email: row.email } });
        return;
      }

      if (urlPath === '/api/auth/me' && method === 'GET') {
        const user = requireAuth(req, res);
        if (!user) return;
        sendJson(res, 200, { user });
        return;
      }

      if (urlPath === '/api/snapshot' && method === 'GET') {
        const user = requireAuth(req, res);
        if (!user) return;
        sendJson(res, 200, getSnapshot(db, user.id));
        return;
      }

      if (urlPath === '/api/profile' && method === 'PUT') {
        const user = requireAuth(req, res);
        if (!user) return;
        const body = await readJsonBody(req);
        const cur = db
          .prepare('SELECT * FROM profiles WHERE user_id = ?')
          .get(user.id);
        if (!cur) {
          seedUserDefaults(db, user.id);
        }
        const latest = db
          .prepare('SELECT * FROM profiles WHERE user_id = ?')
          .get(user.id);

        const nextWeight =
          body.currentWeightKg !== undefined
            ? Number(body.currentWeightKg)
            : Number(latest.current_weight_kg);
        const nextTarget =
          body.targetWeightKg !== undefined
            ? Number(body.targetWeightKg)
            : Number(latest.target_weight_kg);
        const nextFormulaId =
          body.activeFormulaId !== undefined
            ? body.activeFormulaId
            : latest.active_formula_id;
        const nextGoalMin =
          body.dailyStairGoalMin !== undefined
            ? Number(body.dailyStairGoalMin)
            : Number(latest.daily_stair_goal_min);
        const nextPlanned =
          body.plannedFoodIds !== undefined
            ? JSON.stringify(
                Array.isArray(body.plannedFoodIds) ? body.plannedFoodIds : []
              )
            : latest.planned_food_ids;
        const nextWaterGoalMl =
          body.dailyWaterGoalMl !== undefined
            ? Math.max(200, Math.round(Number(body.dailyWaterGoalMl)))
            : Number(latest.daily_water_goal_ml ?? 2500);
        const nextWaterCount =
          body.dailyWaterCount !== undefined
            ? Math.max(1, Math.min(24, Math.round(Number(body.dailyWaterCount))))
            : Number(latest.daily_water_count ?? 8);
        const nextWaterEnabled =
          body.waterReminderEnabled !== undefined
            ? body.waterReminderEnabled
              ? 1
              : 0
            : Number(latest.water_reminder_enabled ?? 1);
        const nextWaterStart =
          body.waterStartTime !== undefined
            ? String(body.waterStartTime)
            : String(latest.water_start_time ?? '08:00');
        const nextWaterEnd =
          body.waterEndTime !== undefined
            ? String(body.waterEndTime)
            : String(latest.water_end_time ?? '21:30');
        const nextWaterSchedule =
          body.waterScheduleTimes !== undefined
            ? JSON.stringify(
                Array.isArray(body.waterScheduleTimes)
                  ? body.waterScheduleTimes
                  : []
              )
            : String(latest.water_schedule_times ?? '[]');
        const now = new Date().toISOString();

        db.prepare(`
          UPDATE profiles
          SET current_weight_kg = ?, target_weight_kg = ?, active_formula_id = ?, daily_stair_goal_min = ?, planned_food_ids = ?,
              daily_water_goal_ml = ?, daily_water_count = ?, water_reminder_enabled = ?, water_start_time = ?, water_end_time = ?, water_schedule_times = ?, updated_at = ?
          WHERE user_id = ?
        `).run(
          nextWeight,
          nextTarget,
          nextFormulaId,
          nextGoalMin,
          nextPlanned,
          nextWaterGoalMl,
          nextWaterCount,
          nextWaterEnabled,
          nextWaterStart,
          nextWaterEnd,
          nextWaterSchedule,
          now,
          user.id
        );

        const updated = db
          .prepare('SELECT * FROM profiles WHERE user_id = ?')
          .get(user.id);
        sendJson(res, 200, mapProfile(updated));
        return;
      }

      if (urlPath === '/api/formulas' && method === 'POST') {
        const user = requireAuth(req, res);
        if (!user) return;
        const body = await readJsonBody(req);
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const riceRatio =
          body.riceWaterRatio !== undefined && Number(body.riceWaterRatio) > 0
            ? Number(body.riceWaterRatio)
            : 1.5;
        db.prepare(`
          INSERT INTO diet_formulas (id, user_id, name, description, mode, carbs_expr, protein_expr, fat_expr, rice_water_ratio, is_preset, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          user.id,
          String(body.name || ''),
          String(body.description || ''),
          body.mode === 'expression' ? 'expression' : 'multiplier',
          String(body.carbsExpr || 'weight * 2.0'),
          String(body.proteinExpr || 'weight * 1.8'),
          String(body.fatExpr || 'weight * 0.7'),
          riceRatio,
          body.isPreset ? 1 : 0,
          now
        );
        const row = db
          .prepare('SELECT * FROM diet_formulas WHERE id = ? AND user_id = ?')
          .get(id, user.id);
        sendJson(res, 201, mapFormula(row));
        return;
      }

      if (urlPath.startsWith('/api/formulas/')) {
        const user = requireAuth(req, res);
        if (!user) return;
        const id = decodeURIComponent(urlPath.slice('/api/formulas/'.length));
        const existing = db
          .prepare('SELECT * FROM diet_formulas WHERE id = ? AND user_id = ?')
          .get(id, user.id);
        if (!existing) {
          sendJson(res, 404, { error: '未找到公式' });
          return;
        }
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          db.prepare(`
            UPDATE diet_formulas
            SET name = ?, description = ?, mode = ?, carbs_expr = ?, protein_expr = ?, fat_expr = ?, rice_water_ratio = ?, is_preset = ?
            WHERE id = ? AND user_id = ?
          `).run(
            body.name !== undefined ? String(body.name) : existing.name,
            body.description !== undefined
              ? String(body.description)
              : existing.description,
            body.mode !== undefined ? String(body.mode) : existing.mode,
            body.carbsExpr !== undefined
              ? String(body.carbsExpr)
              : existing.carbs_expr,
            body.proteinExpr !== undefined
              ? String(body.proteinExpr)
              : existing.protein_expr,
            body.fatExpr !== undefined
              ? String(body.fatExpr)
              : existing.fat_expr,
            body.riceWaterRatio !== undefined && Number(body.riceWaterRatio) > 0
              ? Number(body.riceWaterRatio)
              : Number(existing.rice_water_ratio ?? 1.5),
            body.isPreset !== undefined ? (body.isPreset ? 1 : 0) : existing.is_preset,
            id,
            user.id
          );
          const updated = db
            .prepare('SELECT * FROM diet_formulas WHERE id = ? AND user_id = ?')
            .get(id, user.id);
          sendJson(res, 200, mapFormula(updated));
          return;
        }
        if (method === 'DELETE') {
          db.prepare('DELETE FROM diet_formulas WHERE id = ? AND user_id = ?').run(
            id,
            user.id
          );
          sendJson(res, 200, { ok: true });
          return;
        }
      }

      if (urlPath === '/api/master-foods' && method === 'GET') {
        const user = requireAuth(req, res);
        if (!user) return;
        ensureMasterFoodsSeeded(db, user.id);
        const rows = db
          .prepare('SELECT * FROM master_foods WHERE user_id = ? ORDER BY created_at ASC')
          .all(user.id);
        sendJson(res, 200, rows.map(mapMasterFood));
        return;
      }

      if (urlPath === '/api/master-foods/reset' && method === 'POST') {
        const user = requireAuth(req, res);
        if (!user) return;
        const list = resetMasterFoodsForUser(db, user.id);
        sendJson(res, 200, list);
        return;
      }

      if (urlPath === '/api/master-foods' && method === 'POST') {
        const user = requireAuth(req, res);
        if (!user) return;
        const body = await readJsonBody(req);
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const category = normalizeFoodCategoryServer(body.category, body);
        db.prepare(`
          INSERT INTO master_foods (id, user_id, name, brand, category, basis_type, serving_size_g, calories_kcal, carbs_g, protein_g, fat_g, note, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          user.id,
          String(body.name || ''),
          String(body.brand || ''),
          category,
          String(body.basisType || 'per_100g'),
          body.servingSizeG !== null && body.servingSizeG !== undefined
            ? Number(body.servingSizeG)
            : 100,
          Number(body.caloriesKcal || 0),
          Number(body.carbsG || 0),
          Number(body.proteinG || 0),
          Number(body.fatG || 0),
          String(body.note || ''),
          now
        );
        const row = db
          .prepare('SELECT * FROM master_foods WHERE id = ? AND user_id = ?')
          .get(id, user.id);
        sendJson(res, 201, mapMasterFood(row));
        return;
      }

      if (urlPath.startsWith('/api/master-foods/')) {
        const user = requireAuth(req, res);
        if (!user) return;
        const id = decodeURIComponent(urlPath.slice('/api/master-foods/'.length));
        const existing = db
          .prepare('SELECT * FROM master_foods WHERE id = ? AND user_id = ?')
          .get(id, user.id);
        if (!existing) {
          sendJson(res, 404, { error: '未找到总库食物' });
          return;
        }
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          const nextCategory =
            body.category !== undefined
              ? normalizeFoodCategoryServer(body.category, {
                  name: body.name ?? existing.name,
                  carbsG: body.carbsG ?? existing.carbs_g,
                  proteinG: body.proteinG ?? existing.protein_g,
                  fatG: body.fatG ?? existing.fat_g,
                })
              : normalizeFoodCategoryServer(existing.category, existing);
          db.prepare(`
            UPDATE master_foods
            SET name = ?, brand = ?, category = ?, basis_type = ?, serving_size_g = ?, calories_kcal = ?, carbs_g = ?, protein_g = ?, fat_g = ?, note = ?
            WHERE id = ? AND user_id = ?
          `).run(
            body.name !== undefined ? String(body.name) : existing.name,
            body.brand !== undefined ? String(body.brand) : existing.brand,
            nextCategory,
            body.basisType !== undefined
              ? String(body.basisType)
              : existing.basis_type,
            body.servingSizeG !== undefined
              ? body.servingSizeG === null
                ? 100
                : Number(body.servingSizeG)
              : existing.serving_size_g,
            body.caloriesKcal !== undefined
              ? Number(body.caloriesKcal)
              : existing.calories_kcal,
            body.carbsG !== undefined ? Number(body.carbsG) : existing.carbs_g,
            body.proteinG !== undefined
              ? Number(body.proteinG)
              : existing.protein_g,
            body.fatG !== undefined ? Number(body.fatG) : existing.fat_g,
            body.note !== undefined ? String(body.note) : existing.note,
            id,
            user.id
          );
          const updated = db
            .prepare('SELECT * FROM master_foods WHERE id = ? AND user_id = ?')
            .get(id, user.id);
          sendJson(res, 200, mapMasterFood(updated));
          return;
        }
        if (method === 'DELETE') {
          db.prepare('DELETE FROM master_foods WHERE id = ? AND user_id = ?').run(
            id,
            user.id
          );
          sendJson(res, 200, { ok: true });
          return;
        }
      }

      if (urlPath === '/api/water' && method === 'POST') {
        const user = requireAuth(req, res);
        if (!user) return;
        const body = await readJsonBody(req);
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const amountMl = Math.max(10, Math.min(3000, Math.round(Number(body.amountMl || 250))));
        db.prepare(`
          INSERT INTO water_logs (id, user_id, log_date, amount_ml, note, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(
          id,
          user.id,
          String(body.logDate),
          amountMl,
          String(body.note || ''),
          now
        );
        const row = db
          .prepare('SELECT * FROM water_logs WHERE id = ? AND user_id = ?')
          .get(id, user.id);
        sendJson(res, 201, mapWaterLog(row));
        return;
      }

      if (urlPath.startsWith('/api/water/') && method === 'DELETE') {
        const user = requireAuth(req, res);
        if (!user) return;
        const id = decodeURIComponent(urlPath.slice('/api/water/'.length));
        const info = db
          .prepare('DELETE FROM water_logs WHERE id = ? AND user_id = ?')
          .run(id, user.id);
        if (info.changes === 0) {
          sendJson(res, 404, { error: '未找到饮水记录' });
          return;
        }
        sendJson(res, 200, { ok: true });
        return;
      }

      if (urlPath === '/api/diet/plan-recipes' && method === 'POST') {
        const user = requireAuth(req, res);
        if (!user) return;
        const body = await readJsonBody(req);
        const visionConfig = resolveVisionConfig(db, user.id);
        const result = await generateDailyRecipePlan({
          staples: Array.isArray(body.staples) ? body.staples : [],
          meatEggs: Array.isArray(body.meatEggs) ? body.meatEggs : [],
          vegetables: Array.isArray(body.vegetables) ? body.vegetables : [],
          targets: body.targets || {},
          riceWaterRatio: body.riceWaterRatio ?? 1.5,
          visionConfig,
        });
        sendJson(res, 200, result);
        return;
      }

      if (urlPath === '/api/foods' && method === 'POST') {
        const user = requireAuth(req, res);
        if (!user) return;
        const body = await readJsonBody(req);
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const category = normalizeFoodCategoryServer(body.category, body);
        db.prepare(`
          INSERT INTO foods (id, user_id, name, brand, category, basis_type, serving_size_g, calories_kcal, carbs_g, protein_g, fat_g, source, raw_ocr_text, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          user.id,
          String(body.name || ''),
          String(body.brand || ''),
          category,
          String(body.basisType || 'per_100g'),
          body.servingSizeG !== null && body.servingSizeG !== undefined
            ? Number(body.servingSizeG)
            : null,
          Number(body.caloriesKcal || 0),
          Number(body.carbsG || 0),
          Number(body.proteinG || 0),
          Number(body.fatG || 0),
          body.source === 'ocr' ? 'ocr' : 'manual',
          body.rawOcrText ?? null,
          now
        );
        const row = db
          .prepare('SELECT * FROM foods WHERE id = ? AND user_id = ?')
          .get(id, user.id);
        sendJson(res, 201, mapFood(row));
        return;
      }

      if (urlPath.startsWith('/api/foods/')) {
        const user = requireAuth(req, res);
        if (!user) return;
        const id = decodeURIComponent(urlPath.slice('/api/foods/'.length));
        const existing = db
          .prepare('SELECT * FROM foods WHERE id = ? AND user_id = ?')
          .get(id, user.id);
        if (!existing) {
          sendJson(res, 404, { error: '未找到食物' });
          return;
        }
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          const nextCategory =
            body.category !== undefined
              ? normalizeFoodCategoryServer(body.category, {
                  name: body.name ?? existing.name,
                  carbsG: body.carbsG ?? existing.carbs_g,
                  proteinG: body.proteinG ?? existing.protein_g,
                  fatG: body.fatG ?? existing.fat_g,
                })
              : normalizeFoodCategoryServer(existing.category, existing);
          db.prepare(`
            UPDATE foods
            SET name = ?, brand = ?, category = ?, basis_type = ?, serving_size_g = ?, calories_kcal = ?, carbs_g = ?, protein_g = ?, fat_g = ?, source = ?, raw_ocr_text = ?
            WHERE id = ? AND user_id = ?
          `).run(
            body.name !== undefined ? String(body.name) : existing.name,
            body.brand !== undefined ? String(body.brand) : existing.brand,
            nextCategory,
            body.basisType !== undefined
              ? String(body.basisType)
              : existing.basis_type,
            body.servingSizeG !== undefined
              ? body.servingSizeG === null
                ? null
                : Number(body.servingSizeG)
              : existing.serving_size_g,
            body.caloriesKcal !== undefined
              ? Number(body.caloriesKcal)
              : existing.calories_kcal,
            body.carbsG !== undefined ? Number(body.carbsG) : existing.carbs_g,
            body.proteinG !== undefined
              ? Number(body.proteinG)
              : existing.protein_g,
            body.fatG !== undefined ? Number(body.fatG) : existing.fat_g,
            body.source !== undefined ? String(body.source) : existing.source,
            body.rawOcrText !== undefined
              ? body.rawOcrText
              : existing.raw_ocr_text,
            id,
            user.id
          );
          const updated = db
            .prepare('SELECT * FROM foods WHERE id = ? AND user_id = ?')
            .get(id, user.id);
          sendJson(res, 200, mapFood(updated));
          return;
        }
        if (method === 'DELETE') {
          db.prepare('DELETE FROM foods WHERE id = ? AND user_id = ?').run(
            id,
            user.id
          );
          sendJson(res, 200, { ok: true });
          return;
        }
      }

      if (urlPath === '/api/meals' && method === 'POST') {
        const user = requireAuth(req, res);
        if (!user) return;
        const body = await readJsonBody(req);
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        let foodId = body.foodId ?? null;
        if (foodId) {
          const owned = db
            .prepare('SELECT id FROM foods WHERE id = ? AND user_id = ?')
            .get(foodId, user.id);
          if (!owned) foodId = null;
        }
        db.prepare(`
          INSERT INTO meal_logs (id, user_id, log_date, meal_type, food_id, food_name_snapshot, amount_g, servings, calories_kcal, carbs_g, protein_g, fat_g, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          user.id,
          String(body.logDate),
          String(body.mealType || 'lunch'),
          foodId,
          String(body.foodNameSnapshot || ''),
          Number(body.amountG || 0),
          body.servings !== null && body.servings !== undefined
            ? Number(body.servings)
            : null,
          Number(body.caloriesKcal || 0),
          Number(body.carbsG || 0),
          Number(body.proteinG || 0),
          Number(body.fatG || 0),
          now
        );
        const row = db
          .prepare('SELECT * FROM meal_logs WHERE id = ? AND user_id = ?')
          .get(id, user.id);
        sendJson(res, 201, mapMeal(row));
        return;
      }

      if (urlPath.startsWith('/api/meals/') && method === 'DELETE') {
        const user = requireAuth(req, res);
        if (!user) return;
        const id = decodeURIComponent(urlPath.slice('/api/meals/'.length));
        const info = db
          .prepare('DELETE FROM meal_logs WHERE id = ? AND user_id = ?')
          .run(id, user.id);
        if (info.changes === 0) {
          sendJson(res, 404, { error: '未找到饮食记录' });
          return;
        }
        sendJson(res, 200, { ok: true });
        return;
      }

      if (urlPath === '/api/workouts' && method === 'POST') {
        const user = requireAuth(req, res);
        if (!user) return;
        const body = await readJsonBody(req);
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const avgHr =
          body.avgHeartRate != null && Number.isFinite(Number(body.avgHeartRate))
            ? Math.round(Number(body.avgHeartRate))
            : null;
        const maxHr =
          body.maxHeartRate != null && Number.isFinite(Number(body.maxHeartRate))
            ? Math.round(Number(body.maxHeartRate))
            : null;
        db.prepare(`
          INSERT INTO workout_logs (id, user_id, log_date, exercise_type, duration_seconds, started_at, ended_at, estimated_kcal, avg_heart_rate, max_heart_rate, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          user.id,
          String(body.logDate),
          String(body.exerciseType || 'stair_climbing'),
          Math.max(1, Math.round(Number(body.durationSeconds || 1))),
          body.startedAt ?? null,
          body.endedAt ?? null,
          Number(body.estimatedKcal || 0),
          avgHr,
          maxHr,
          now
        );
        const row = db
          .prepare('SELECT * FROM workout_logs WHERE id = ? AND user_id = ?')
          .get(id, user.id);
        sendJson(res, 201, mapWorkout(row));
        return;
      }

      if (urlPath === '/api/watch/link' && method === 'GET') {
        const user = requireAuth(req, res);
        if (!user) return;
        const row = getOrCreateWatchLink(db, user.id);
        sendJson(res, 200, {
          ...mapWatchLink(row),
          serverNowMs: Date.now(),
        });
        return;
      }

      if (urlPath === '/api/watch/link/regenerate' && method === 'POST') {
        const user = requireAuth(req, res);
        if (!user) return;
        getOrCreateWatchLink(db, user.id);
        const newCode = generateUniquePairCode(db);
        const now = new Date().toISOString();
        db.prepare(`
          UPDATE watch_links
          SET pair_code = ?, watch_connected_at = NULL, latest_bpm = NULL, avg_bpm = NULL, max_bpm = NULL, min_bpm = NULL, hr_samples_json = '[]', last_heartbeat_at = NULL, updated_at = ?
          WHERE user_id = ?
        `).run(newCode, now, user.id);
        const updated = db
          .prepare('SELECT * FROM watch_links WHERE user_id = ?')
          .get(user.id);
        sendJson(res, 200, {
          ...mapWatchLink(updated),
          serverNowMs: Date.now(),
        });
        return;
      }

      if (urlPath === '/api/watch/timer' && method === 'POST') {
        const user = requireAuth(req, res);
        if (!user) return;
        const body = await readJsonBody(req);
        getOrCreateWatchLink(db, user.id);
        const nowMs = Date.now();
        const timerState = {
          status:
            body.status === 'running' || body.status === 'paused'
              ? body.status
              : 'idle',
          mode: body.mode === 'stopwatch' ? 'stopwatch' : 'countdown',
          accumulatedMs: Math.max(0, Number(body.accumulatedMs || 0)),
          startedAt: body.startedAt != null ? Number(body.startedAt) : null,
          goalSeconds: Math.max(60, Number(body.goalSeconds || 1800)),
          updatedAt: nowMs,
        };
        db.prepare(
          'UPDATE watch_links SET timer_state_json = ?, updated_at = ? WHERE user_id = ?'
        ).run(JSON.stringify(timerState), new Date(nowMs).toISOString(), user.id);
        sendJson(res, 200, { ok: true, timerState, serverNowMs: nowMs });
        return;
      }

      if (urlPath === '/api/watch/reset-hr' && method === 'POST') {
        const user = requireAuth(req, res);
        if (!user) return;
        getOrCreateWatchLink(db, user.id);
        db.prepare(`
          UPDATE watch_links
          SET latest_bpm = NULL, avg_bpm = NULL, max_bpm = NULL, min_bpm = NULL, hr_samples_json = '[]', updated_at = ?
          WHERE user_id = ?
        `).run(new Date().toISOString(), user.id);
        sendJson(res, 200, { ok: true });
        return;
      }

      if (urlPath === '/api/watch/poll' && method === 'GET') {
        const parsedUrl = new URL(rawUrl, 'http://localhost');
        const code = String(parsedUrl.searchParams.get('code') || '').trim();
        const row = db
          .prepare('SELECT * FROM watch_links WHERE pair_code = ?')
          .get(code);
        if (!row) {
          sendJson(res, 404, { error: '配对码无效或已刷新' });
          return;
        }
        const nowIso = new Date().toISOString();
        db.prepare(
          'UPDATE watch_links SET watch_connected_at = COALESCE(watch_connected_at, ?), last_heartbeat_at = ?, updated_at = ? WHERE user_id = ?'
        ).run(nowIso, nowIso, nowIso, row.user_id);
        const mapped = mapWatchLink(row);
        sendJson(res, 200, {
          ok: true,
          watchModel: mapped.watchModel,
          timerState: mapped.timerState,
          targetMinBpm: 110,
          targetMaxBpm: 150,
          serverNowMs: Date.now(),
        });
        return;
      }

      if (urlPath === '/api/watch/heartbeat' && method === 'POST') {
        const body = await readJsonBody(req);
        const code = String(body.code || '').trim();
        const row = db
          .prepare('SELECT * FROM watch_links WHERE pair_code = ?')
          .get(code);
        if (!row) {
          sendJson(res, 404, { error: '配对码无效或已刷新' });
          return;
        }
        const nowMs = Date.now();
        const nowIso = new Date(nowMs).toISOString();
        const watchModel = body.watchModel
          ? String(body.watchModel).slice(0, 60)
          : row.watch_model;

        const rawBpm = body.bpm != null ? Number(body.bpm) : NaN;
        if (Number.isFinite(rawBpm) && rawBpm >= 30 && rawBpm <= 240) {
          const bpm = Math.round(rawBpm);
          let samples = [];
          try {
            const parsed = JSON.parse(row.hr_samples_json || '[]');
            if (Array.isArray(parsed)) samples = parsed;
          } catch {
            samples = [];
          }
          const ts = Number.isFinite(Number(body.timestamp))
            ? Number(body.timestamp)
            : nowMs;
          samples = [...samples, { bpm, ts }].slice(-60);
          const avgBpm = Math.round(
            samples.reduce((sum, s) => sum + Number(s.bpm || 0), 0) /
              samples.length
          );
          const maxBpm = Math.max(...samples.map((s) => Number(s.bpm || 0)));
          const minBpm = Math.min(...samples.map((s) => Number(s.bpm || 0)));

          db.prepare(`
            UPDATE watch_links
            SET watch_model = ?, watch_connected_at = COALESCE(watch_connected_at, ?), latest_bpm = ?, avg_bpm = ?, max_bpm = ?, min_bpm = ?, hr_samples_json = ?, last_heartbeat_at = ?, updated_at = ?
            WHERE user_id = ?
          `).run(
            watchModel,
            nowIso,
            bpm,
            avgBpm,
            maxBpm,
            minBpm,
            JSON.stringify(samples),
            nowIso,
            nowIso,
            row.user_id
          );
        } else {
          db.prepare(`
            UPDATE watch_links
            SET watch_model = ?, watch_connected_at = COALESCE(watch_connected_at, ?), last_heartbeat_at = ?, updated_at = ?
            WHERE user_id = ?
          `).run(watchModel, nowIso, nowIso, nowIso, row.user_id);
        }

        const refreshed = db
          .prepare('SELECT * FROM watch_links WHERE user_id = ?')
          .get(row.user_id);
        const mapped = mapWatchLink(refreshed);
        sendJson(res, 200, {
          ok: true,
          timerState: mapped.timerState,
          targetMinBpm: 110,
          targetMaxBpm: 150,
          serverNowMs: nowMs,
        });
        return;
      }

      if (urlPath.startsWith('/api/workouts/') && method === 'DELETE') {
        const user = requireAuth(req, res);
        if (!user) return;
        const id = decodeURIComponent(urlPath.slice('/api/workouts/'.length));
        const info = db
          .prepare('DELETE FROM workout_logs WHERE id = ? AND user_id = ?')
          .run(id, user.id);
        if (info.changes === 0) {
          sendJson(res, 404, { error: '未找到运动记录' });
          return;
        }
        sendJson(res, 200, { ok: true });
        return;
      }

      if (urlPath === '/api/weights' && method === 'PUT') {
        const user = requireAuth(req, res);
        if (!user) return;
        const body = await readJsonBody(req);
        const logDate = String(body.logDate);
        const weightKg = Number(body.weightKg);
        const notes = String(body.notes || '');
        const existing = db
          .prepare(
            'SELECT * FROM weight_logs WHERE user_id = ? AND log_date = ?'
          )
          .get(user.id, logDate);

        if (existing) {
          db.prepare(
            'UPDATE weight_logs SET weight_kg = ?, notes = ? WHERE id = ? AND user_id = ?'
          ).run(weightKg, notes, existing.id, user.id);
        } else {
          db.prepare(
            'INSERT INTO weight_logs (id, user_id, log_date, weight_kg, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)'
          ).run(
            crypto.randomUUID(),
            user.id,
            logDate,
            weightKg,
            notes,
            new Date().toISOString()
          );
        }

        const row = db
          .prepare(
            'SELECT * FROM weight_logs WHERE user_id = ? AND log_date = ?'
          )
          .get(user.id, logDate);
        sendJson(res, 200, mapWeight(row));
        return;
      }

      if (urlPath === '/api/import' && method === 'POST') {
        const user = requireAuth(req, res);
        if (!user) return;
        const backup = await readJsonBody(req);
        const now = new Date().toISOString();

        if (backup.profile) {
          db.prepare(`
            UPDATE profiles
            SET current_weight_kg = ?, target_weight_kg = ?, daily_stair_goal_min = ?, updated_at = ?
            WHERE user_id = ?
          `).run(
            Number(backup.profile.currentWeightKg || 65),
            Number(backup.profile.targetWeightKg || 60),
            Number(backup.profile.dailyStairGoalMin || 30),
            now,
            user.id
          );
        }

        if (Array.isArray(backup.weightLogs)) {
          for (const w of backup.weightLogs) {
            const exists = db
              .prepare(
                'SELECT id FROM weight_logs WHERE user_id = ? AND log_date = ?'
              )
              .get(user.id, String(w.logDate));
            if (exists) {
              db.prepare(
                'UPDATE weight_logs SET weight_kg = ?, notes = ? WHERE id = ? AND user_id = ?'
              ).run(Number(w.weightKg), String(w.notes || ''), exists.id, user.id);
            } else {
              db.prepare(
                'INSERT INTO weight_logs (id, user_id, log_date, weight_kg, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)'
              ).run(
                crypto.randomUUID(),
                user.id,
                String(w.logDate),
                Number(w.weightKg),
                String(w.notes || ''),
                now
              );
            }
          }
        }

        if (Array.isArray(backup.foods)) {
          const insertFood = db.prepare(`
            INSERT INTO foods (id, user_id, name, brand, category, basis_type, serving_size_g, calories_kcal, carbs_g, protein_g, fat_g, source, raw_ocr_text, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          for (const f of backup.foods) {
            insertFood.run(
              crypto.randomUUID(),
              user.id,
              String(f.name),
              String(f.brand || ''),
              normalizeFoodCategoryServer(f.category, f),
              String(f.basisType || 'per_100g'),
              f.servingSizeG ?? null,
              Number(f.caloriesKcal || 0),
              Number(f.carbsG || 0),
              Number(f.proteinG || 0),
              Number(f.fatG || 0),
              f.source === 'ocr' ? 'ocr' : 'manual',
              f.rawOcrText ?? null,
              now
            );
          }
        }

        if (Array.isArray(backup.mealLogs)) {
          const insertMeal = db.prepare(`
            INSERT INTO meal_logs (id, user_id, log_date, meal_type, food_id, food_name_snapshot, amount_g, servings, calories_kcal, carbs_g, protein_g, fat_g, created_at)
            VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          for (const m of backup.mealLogs) {
            insertMeal.run(
              crypto.randomUUID(),
              user.id,
              String(m.logDate),
              String(m.mealType || 'lunch'),
              String(m.foodNameSnapshot || ''),
              Number(m.amountG || 0),
              m.servings ?? null,
              Number(m.caloriesKcal || 0),
              Number(m.carbsG || 0),
              Number(m.proteinG || 0),
              Number(m.fatG || 0),
              now
            );
          }
        }

        if (Array.isArray(backup.workoutLogs)) {
          const insertWorkout = db.prepare(`
            INSERT INTO workout_logs (id, user_id, log_date, exercise_type, duration_seconds, started_at, ended_at, estimated_kcal, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          for (const wk of backup.workoutLogs) {
            insertWorkout.run(
              crypto.randomUUID(),
              user.id,
              String(wk.logDate),
              String(wk.exerciseType || 'stair_climbing'),
              Math.max(1, Math.round(Number(wk.durationSeconds || 1))),
              wk.startedAt ?? null,
              wk.endedAt ?? null,
              Number(wk.estimatedKcal || 0),
              now
            );
          }
        }

        sendJson(res, 200, { ok: true });
        return;
      }

      if (urlPath.startsWith('/api/')) {
        sendJson(res, 404, { error: 'API 路径不存在' });
        return;
      }

      if (urlPath === '/download' || urlPath === '/download/') {
        serveStaticFile(res, distDir, '/download.html');
        return;
      }

      serveStaticFile(res, distDir, urlPath);
    } catch (err) {
      sendJson(res, 500, {
        error: err instanceof Error ? err.message : '服务器内部错误',
      });
    }
  });

  return {
    server,
    db,
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          db.close();
          resolve();
        });
      }),
  };
}

// 作为独立进程启动时直接监听指定端口
const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === currentFile) {
  const port = Number(process.env.PORT || 3000);
  const dataDir =
    process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
  const distDir =
    process.env.DIST_DIR || path.resolve(process.cwd(), 'dist');

  const { server } = createFitJournalServer({ dataDir, distDir });
  server.listen(port, '0.0.0.0', () => {
    console.log(
      `[FitJournal Server] Listening on http://0.0.0.0:${port} (dataDir=${dataDir})`
    );
  });
}
