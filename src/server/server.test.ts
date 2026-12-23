import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error -- server is plain ESM .mjs tested end-to-end here
import { createFitJournalServer } from '../../server/index.mjs';
// @ts-expect-error -- vision parser is plain ESM .mjs
import { maskApiKey, parseVisionNutritionJson } from '../../server/vision.mjs';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fitjournal-srv-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

async function startTestServer(dataDir: string) {
  const srv = createFitJournalServer({ dataDir, distDir: '' });
  await new Promise<void>((resolve) => {
    srv.server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = srv.server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: srv.close as () => Promise<void>,
  };
}

async function api(
  baseUrl: string,
  pathStr: string,
  options: RequestInit = {},
  token?: string
) {
  const headers = new Headers(options.headers);
  if (options.body) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(`${baseUrl}${pathStr}`, { ...options, headers });
  const json = await res.json();
  return { status: res.status, json };
}

describe('Self-Hosted SQLite Backend Integration', () => {
  it('supports health check, register, login, me, CRUD, tenant isolation, and restart persistence', async () => {
    const dataDir = makeTempDir();
    let srv = await startTestServer(dataDir);

    // 1. Health check
    const health = await api(srv.baseUrl, '/api/health');
    expect(health.status).toBe(200);
    expect(health.json).toEqual({ ok: true, mode: 'selfhosted' });

    // 2. Register User A
    const regA = await api(srv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'alice@example.com', password: 'secret123' }),
    });
    expect(regA.status).toBe(201);
    const tokenA = regA.json.token as string;
    expect(tokenA).toBeTruthy();

    // Duplicate email rejected
    const dupA = await api(srv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'alice@example.com', password: 'secret123' }),
    });
    expect(dupA.status).toBe(409);

    // Wrong password rejected
    const badLogin = await api(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'alice@example.com', password: 'wrongpass' }),
    });
    expect(badLogin.status).toBe(401);

    // 3. Initial seeded snapshot for User A
    const snapA = await api(srv.baseUrl, '/api/snapshot', {}, tokenA);
    expect(snapA.status).toBe(200);
    expect(snapA.json.formulas).toHaveLength(4);
    expect(snapA.json.foods).toHaveLength(11);
    expect(snapA.json.profile.currentWeightKg).toBe(65);

    // 4. Create food, meal, workout, weight, and update plannedFoodIds
    const foodA = await api(
      srv.baseUrl,
      '/api/foods',
      {
        method: 'POST',
        body: JSON.stringify({
          name: '测试蛋白棒',
          brand: 'Fit',
          basisType: 'per_serving',
          servingSizeG: 50,
          caloriesKcal: 180,
          carbsG: 15,
          proteinG: 20,
          fatG: 4,
          source: 'ocr',
          rawOcrText: '蛋白质 20g',
        }),
      },
      tokenA
    );
    expect(foodA.status).toBe(201);
    const foodId = foodA.json.id as string;

    const profRes = await api(
      srv.baseUrl,
      '/api/profile',
      {
        method: 'PUT',
        body: JSON.stringify({
          currentWeightKg: 64.2,
          plannedFoodIds: [foodId],
        }),
      },
      tokenA
    );
    expect(profRes.status).toBe(200);
    expect(profRes.json.currentWeightKg).toBe(64.2);
    expect(profRes.json.plannedFoodIds).toEqual([foodId]);

    const workoutRes = await api(
      srv.baseUrl,
      '/api/workouts',
      {
        method: 'POST',
        body: JSON.stringify({
          logDate: '2026-12-14',
          exerciseType: 'stair_climbing',
          durationSeconds: 1800,
          estimatedKcal: 260,
        }),
      },
      tokenA
    );
    expect(workoutRes.status).toBe(201);

    const weightRes = await api(
      srv.baseUrl,
      '/api/weights',
      {
        method: 'PUT',
        body: JSON.stringify({
          logDate: '2026-12-14',
          weightKg: 64.2,
          notes: '晨起空腹',
        }),
      },
      tokenA
    );
    expect(weightRes.status).toBe(200);
    expect(weightRes.json.weightKg).toBe(64.2);

    // 5. Register User B & verify strict tenant isolation
    const regB = await api(srv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'bob@example.com', password: 'secret456' }),
    });
    const tokenB = regB.json.token as string;

    const delAttempt = await api(
      srv.baseUrl,
      `/api/foods/${foodId}`,
      { method: 'DELETE' },
      tokenB
    );
    expect(delAttempt.status).toBe(404);

    const snapB = await api(srv.baseUrl, '/api/snapshot', {}, tokenB);
    expect(snapB.json.profile.currentWeightKg).toBe(65);
    expect(snapB.json.workoutLogs).toHaveLength(0);

    // 6. Restart server pointing to same dataDir & verify JWT + SQLite persistence
    await srv.close();
    srv = await startTestServer(dataDir);

    const meAfterRestart = await api(srv.baseUrl, '/api/auth/me', {}, tokenA);
    expect(meAfterRestart.status).toBe(200);
    expect(meAfterRestart.json.user.email).toBe('alice@example.com');

    const snapAfterRestart = await api(srv.baseUrl, '/api/snapshot', {}, tokenA);
    expect(snapAfterRestart.status).toBe(200);
    expect(snapAfterRestart.json.profile.currentWeightKg).toBe(64.2);
    expect(snapAfterRestart.json.profile.plannedFoodIds).toEqual([foodId]);
    expect(snapAfterRestart.json.workoutLogs).toHaveLength(1);
    expect(
      snapAfterRestart.json.foods.some((f: { id: string }) => f.id === foodId)
    ).toBe(true);

    await srv.close();
  });

  it('parses AI vision JSON output and handles /api/ocr/config + /api/ocr/nutrition safely', async () => {
    // 1. Unit tests for parseVisionNutritionJson & maskApiKey
    expect(maskApiKey('sk-1234567890abcdef')).toBe('sk-12****cdef');

    const parsedBakery = parseVisionNutritionJson(`
      \`\`\`json
      {
        "name": "榴莲千层",
        "brand": "Angelia 安旗",
        "basisType": "per_100g",
        "servingSizeG": 100,
        "energyKj": 1150,
        "caloriesKcal": null,
        "carbsG": 24.9,
        "proteinG": 4.2,
        "fatG": 16.0
      }
      \`\`\`
    `);
    expect(parsedBakery.name).toBe('榴莲千层');
    expect(parsedBakery.brand).toBe('Angelia 安旗');
    expect(parsedBakery.energyKj).toBe(1150);
    expect(parsedBakery.caloriesKcal).toBe(Math.round(1150 / 4.184));
    expect(parsedBakery.proteinG).toBe(4.2);
    expect(parsedBakery.warnings).toHaveLength(0);

    // 2. Endpoint tests for /api/ocr/config & /api/ocr/nutrition
    const dataDir = makeTempDir();
    const srv = await startTestServer(dataDir);

    const regA = await api(srv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'ocr-a@example.com', password: 'secret123' }),
    });
    const tokenA = regA.json.token as string;

    const regB = await api(srv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'ocr-b@example.com', password: 'secret123' }),
    });
    const tokenB = regB.json.token as string;

    const initCfg = await api(srv.baseUrl, '/api/ocr/config', {}, tokenA);
    expect(initCfg.status).toBe(200);
    expect(initCfg.json.configured).toBe(false);

    // Calling /api/ocr/nutrition before configuring returns 400 clearly
    const uncfgCall = await api(
      srv.baseUrl,
      '/api/ocr/nutrition',
      {
        method: 'POST',
        body: JSON.stringify({ imageDataUrl: 'data:image/jpeg;base64,/9j/4AAQ' }),
      },
      tokenA
    );
    expect(uncfgCall.status).toBe(400);

    // Save config returns masked key only
    const savedCfg = await api(
      srv.baseUrl,
      '/api/ocr/config',
      {
        method: 'PUT',
        body: JSON.stringify({
          provider: 'dashscope',
          apiKey: 'sk-test-secret-key-9876',
        }),
      },
      tokenA
    );
    expect(savedCfg.status).toBe(200);
    expect(savedCfg.json.configured).toBe(true);
    expect(savedCfg.json.keyMask).toBe('sk-te****9876');
    expect(JSON.stringify(savedCfg.json)).not.toContain('sk-test-secret-key-9876');

    // Update model without re-sending key preserves existing key
    const updatedCfg = await api(
      srv.baseUrl,
      '/api/ocr/config',
      {
        method: 'PUT',
        body: JSON.stringify({
          provider: 'dashscope',
          model: 'qwen2.5-vl-72b-instruct',
        }),
      },
      tokenA
    );
    expect(updatedCfg.status).toBe(200);
    expect(updatedCfg.json.model).toBe('qwen2.5-vl-72b-instruct');
    expect(updatedCfg.json.keyMask).toBe('sk-te****9876');

    // User B stays isolated
    const cfgB = await api(srv.baseUrl, '/api/ocr/config', {}, tokenB);
    expect(cfgB.json.configured).toBe(false);

    // Invalid image payload rejected cleanly
    const badImg = await api(
      srv.baseUrl,
      '/api/ocr/nutrition',
      {
        method: 'POST',
        body: JSON.stringify({ imageDataUrl: 'not-a-data-url' }),
      },
      tokenA
    );
    expect(badImg.status).toBe(400);

    // Clear config
    const cleared = await api(
      srv.baseUrl,
      '/api/ocr/config',
      { method: 'PUT', body: JSON.stringify({ clear: true }) },
      tokenA
    );
    expect(cleared.status).toBe(200);
    expect(cleared.json.configured).toBe(false);

    // 7. Bidirectional Watch Linkage (Phone timer sync + Watch HR stream + Workout HR log)
    const watchLinkRes = await api(srv.baseUrl, '/api/watch/link', {}, tokenA);
    expect(watchLinkRes.status).toBe(200);
    const pairCode = watchLinkRes.json.pairCode as string;
    expect(pairCode).toMatch(/^\d{6}$/);

    // Invalid code rejected
    const badPoll = await api(srv.baseUrl, '/api/watch/poll?code=000000');
    expect(badPoll.status).toBe(404);

    // Phone starts timer -> synced to watch
    const nowStart = Date.now();
    const pushRes = await api(
      srv.baseUrl,
      '/api/watch/timer',
      {
        method: 'POST',
        body: JSON.stringify({
          status: 'running',
          mode: 'countdown',
          accumulatedMs: 0,
          startedAt: nowStart,
          goalSeconds: 1800,
        }),
      },
      tokenA
    );
    expect(pushRes.status).toBe(200);
    expect(pushRes.json.timerState.status).toBe('running');

    // Watch polls & sends heart rate samples -> phone reads live stats
    const pollOk = await api(srv.baseUrl, `/api/watch/poll?code=${pairCode}`);
    expect(pollOk.status).toBe(200);
    expect(pollOk.json.timerState.status).toBe('running');
    expect(pollOk.json.targetMinBpm).toBe(110);
    expect(pollOk.json.targetMaxBpm).toBe(150);

    const hb1 = await api(srv.baseUrl, '/api/watch/heartbeat', {
      method: 'POST',
      body: JSON.stringify({
        code: pairCode,
        watchModel: 'vivo WATCH GT 2',
        bpm: 128,
      }),
    });
    expect(hb1.status).toBe(200);
    expect(hb1.json.timerState.status).toBe('running');

    const hb2 = await api(srv.baseUrl, '/api/watch/heartbeat', {
      method: 'POST',
      body: JSON.stringify({
        code: pairCode,
        watchModel: 'vivo WATCH GT 2',
        bpm: 142,
      }),
    });
    expect(hb2.status).toBe(200);

    const afterHr = await api(srv.baseUrl, '/api/watch/link', {}, tokenA);
    expect(afterHr.status).toBe(200);
    expect(afterHr.json.connected).toBe(true);
    expect(afterHr.json.heartRate.latestBpm).toBe(142);
    expect(afterHr.json.heartRate.avgBpm).toBe(135);
    expect(afterHr.json.heartRate.maxBpm).toBe(142);
    expect(afterHr.json.heartRate.minBpm).toBe(128);

    // Save workout with heart rate summary
    const hrWorkout = await api(
      srv.baseUrl,
      '/api/workouts',
      {
        method: 'POST',
        body: JSON.stringify({
          logDate: '2026-12-14',
          exerciseType: 'stair_climbing',
          durationSeconds: 1800,
          estimatedKcal: 260,
          avgHeartRate: 135,
          maxHeartRate: 142,
        }),
      },
      tokenA
    );
    expect(hrWorkout.status).toBe(201);
    expect(hrWorkout.json.avgHeartRate).toBe(135);
    expect(hrWorkout.json.maxHeartRate).toBe(142);

    // Reset HR for next session
    const resetHr = await api(
      srv.baseUrl,
      '/api/watch/reset-hr',
      { method: 'POST' },
      tokenA
    );
    expect(resetHr.status).toBe(200);
    const clearedHr = await api(srv.baseUrl, '/api/watch/link', {}, tokenA);
    expect(clearedHr.json.heartRate.latestBpm).toBeNull();

    // Regenerate code invalidates old code
    const regenRes = await api(
      srv.baseUrl,
      '/api/watch/link/regenerate',
      { method: 'POST' },
      tokenA
    );
    expect(regenRes.status).toBe(200);
    const oldPoll = await api(srv.baseUrl, `/api/watch/poll?code=${pairCode}`);
    expect(oldPoll.status).toBe(404);

    // 8. Master Food Catalog CRUD, Water Reminder & Logs, Rice Ratio, and AI 3-Meal Recipe Fallback
    const masterList = await api(srv.baseUrl, '/api/master-foods', {}, tokenA);
    expect(masterList.status).toBe(200);
    expect(masterList.json.length).toBeGreaterThanOrEqual(83);

    const createdMaster = await api(
      srv.baseUrl,
      '/api/master-foods',
      {
        method: 'POST',
        body: JSON.stringify({
          name: '自制低卡沙拉鸡肉卷',
          brand: '自定义',
          category: 'meat_egg',
          basisType: 'per_100g',
          caloriesKcal: 165,
          carbsG: 12,
          proteinG: 20,
          fatG: 4,
        }),
      },
      tokenA
    );
    expect(createdMaster.status).toBe(201);
    const masterId = createdMaster.json.id as string;

    const updatedMaster = await api(
      srv.baseUrl,
      `/api/master-foods/${encodeURIComponent(masterId)}`,
      {
        method: 'PUT',
        body: JSON.stringify({ caloriesKcal: 175, proteinG: 22 }),
      },
      tokenA
    );
    expect(updatedMaster.status).toBe(200);
    expect(updatedMaster.json.caloriesKcal).toBe(175);

    const delMaster = await api(
      srv.baseUrl,
      `/api/master-foods/${encodeURIComponent(masterId)}`,
      { method: 'DELETE' },
      tokenA
    );
    expect(delMaster.status).toBe(200);

    // Water profile settings + logs
    const waterProf = await api(
      srv.baseUrl,
      '/api/profile',
      {
        method: 'PUT',
        body: JSON.stringify({
          dailyWaterGoalMl: 3000,
          dailyWaterCount: 10,
          waterReminderEnabled: true,
          waterScheduleTimes: ['08:00', '10:00', '12:00'],
        }),
      },
      tokenA
    );
    expect(waterProf.status).toBe(200);
    expect(waterProf.json.dailyWaterGoalMl).toBe(3000);
    expect(waterProf.json.dailyWaterCount).toBe(10);

    const waterLogRes = await api(
      srv.baseUrl,
      '/api/water',
      {
        method: 'POST',
        body: JSON.stringify({
          logDate: '2026-12-14',
          amountMl: 300,
          note: '早起第一杯',
        }),
      },
      tokenA
    );
    expect(waterLogRes.status).toBe(201);
    expect(waterLogRes.json.amountMl).toBe(300);

    // Formula riceWaterRatio
    const riceFormula = await api(
      srv.baseUrl,
      '/api/formulas',
      {
        method: 'POST',
        body: JSON.stringify({
          name: '蒸米测试公式',
          mode: 'multiplier',
          carbsExpr: 'weight * 2.5',
          proteinExpr: 'weight * 1.5',
          fatExpr: 'weight * 0.8',
          riceWaterRatio: 1.6,
        }),
      },
      tokenA
    );
    expect(riceFormula.status).toBe(201);
    expect(riceFormula.json.riceWaterRatio).toBe(1.6);

    // AI 3-Meal Recipe Planner (graceful builtin fallback when unconfigured)
    const recipeRes = await api(
      srv.baseUrl,
      '/api/diet/plan-recipes',
      {
        method: 'POST',
        body: JSON.stringify({
          staples: [{ name: '生大米（粳米）', amountG: 100 }],
          meatEggs: [{ name: '鸡胸肉', amountG: 200 }],
          vegetables: [{ name: '西兰花', amountG: 300 }],
          riceWaterRatio: 1.5,
        }),
      },
      tokenA
    );
    expect(recipeRes.status).toBe(200);
    expect(recipeRes.json.meals).toHaveLength(3);
    expect(JSON.stringify(recipeRes.json)).toContain('生米');

    // Curated recipe priority check (matches #06 牛肉炖土豆 & #04 蒜蓉油麦菜)
    const curatedRecipeRes = await api(
      srv.baseUrl,
      '/api/diet/plan-recipes',
      {
        method: 'POST',
        body: JSON.stringify({
          staples: [
            { name: '生大米（粳米）', amountG: 100 },
            { name: '土豆（马铃薯）', amountG: 200 },
          ],
          meatEggs: [{ name: '牛腱子（瘦·生）', amountG: 220 }],
          vegetables: [{ name: '油麦菜', amountG: 250 }],
          riceWaterRatio: 1.5,
        }),
      },
      tokenA
    );
    expect(curatedRecipeRes.status).toBe(200);
    const curatedJsonStr = JSON.stringify(curatedRecipeRes.json);
    expect(curatedJsonStr).toContain('牛肉炖土豆');
    expect(curatedJsonStr).toContain('蒜蓉油麦菜');
    expect(curatedJsonStr).toContain('生米');

    await srv.close();
  });

  it('serves /api/app/version, /downloads/*.apk (with traversal protection), and /download page', async () => {
    const dataDir = makeTempDir();
    const distDir = makeTempDir();
    const releasesDir = makeTempDir();

    fs.writeFileSync(
      path.join(distDir, 'download.html'),
      '<!doctype html><html><body>download page</body></html>',
      'utf8'
    );
    const fakeApk = Buffer.from('FAKE-APK-BINARY-PAYLOAD-123456');
    fs.writeFileSync(path.join(releasesDir, 'fit-journal-latest.apk'), fakeApk);
    fs.writeFileSync(
      path.join(releasesDir, 'version.json'),
      JSON.stringify({
        versionCode: 2,
        versionName: '1.1.0',
        releasedAt: '2026-12-21',
        changelog: ['新增版本更新提示'],
      }),
      'utf8'
    );

    const srv = createFitJournalServer({ dataDir, distDir, releasesDir });
    await new Promise<void>((resolve) => {
      srv.server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = srv.server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      const verRes = await api(baseUrl, '/api/app/version');
      expect(verRes.status).toBe(200);
      expect(verRes.json.versionCode).toBe(2);
      expect(verRes.json.versionName).toBe('1.1.0');
      expect(verRes.json.apkAvailable).toBe(true);
      expect(verRes.json.sizeBytes).toBe(fakeApk.length);

      const headRes = await fetch(`${baseUrl}/downloads/fit-journal-latest.apk`, {
        method: 'HEAD',
      });
      expect(headRes.status).toBe(200);
      expect(headRes.headers.get('content-type')).toBe(
        'application/vnd.android.package-archive'
      );
      expect(Number(headRes.headers.get('content-length'))).toBe(fakeApk.length);

      const dlRes = await fetch(`${baseUrl}/downloads/fit-journal-latest.apk`);
      expect(dlRes.status).toBe(200);
      const buf = Buffer.from(await dlRes.arrayBuffer());
      expect(buf.equals(fakeApk)).toBe(true);

      const traversalRes = await fetch(`${baseUrl}/downloads/..%2Fsecret.apk`);
      expect(traversalRes.status).toBe(400);

      const pageRes = await fetch(`${baseUrl}/download`);
      expect(pageRes.status).toBe(200);
      expect(pageRes.headers.get('content-type')).toContain('text/html');
      expect(await pageRes.text()).toContain('download page');

      const radioAll = await api(baseUrl, '/api/radio/stations?live=0');
      expect(radioAll.status).toBe(200);
      expect(radioAll.json.source).toBe('preset_fallback');
      expect(radioAll.json.stations.length).toBe(9);
      for (const st of radioAll.json.stations) {
        expect(st.streamUrl).toMatch(/^https?:\/\//i);
        expect(st.streamUrl).not.toMatch(/\.m3u8(\?|$)/i);
      }

      const radioWorkout = await api(
        baseUrl,
        '/api/radio/stations?category=workout&live=0'
      );
      expect(radioWorkout.status).toBe(200);
      expect(radioWorkout.json.stations.length).toBeGreaterThanOrEqual(2);
      expect(
        radioWorkout.json.stations.every(
          (s: { category: string }) => s.category === 'workout'
        )
      ).toBe(true);
    } finally {
      await srv.close();
    }
  });
});
