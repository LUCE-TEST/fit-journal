import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error -- server is plain ESM .mjs tested end-to-end here
import { createFitJournalServer } from '../../server/index.mjs';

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
    expect(snapA.json.foods).toHaveLength(8);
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
});
