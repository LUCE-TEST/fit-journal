import fetch from '@blueos.network.fetch';
import storage from '@blueos.storage.storage';

export const SERVER_BASE_URL = 'http://60.205.57.113';
export const WATCH_MODEL = 'vivo WATCH GT 2';
export const TARGET_HR_MIN = 110;
export const TARGET_HR_MAX = 150;
export const HR_ALERT_COOLDOWN_MS = 15000;
export const PAIR_CODE_STORAGE_KEY = 'fitjournal_pair_code';

export function classifyHeartRate(bpm) {
  if (bpm < TARGET_HR_MIN) return 'low';
  if (bpm > TARGET_HR_MAX) return 'high';
  return 'in_range';
}

export function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function loadPairCode() {
  return new Promise((resolve) => {
    try {
      storage.get({
        key: PAIR_CODE_STORAGE_KEY,
        default: '',
        success(data) {
          resolve(typeof data === 'string' ? data.trim() : '');
        },
        fail() {
          resolve('');
        },
      });
    } catch (_err) {
      resolve('');
    }
  });
}

export function savePairCode(code) {
  return new Promise((resolve) => {
    try {
      storage.set({
        key: PAIR_CODE_STORAGE_KEY,
        value: String(code || '').trim(),
        success() {
          resolve(true);
        },
        fail() {
          resolve(false);
        },
      });
    } catch (_err) {
      resolve(false);
    }
  });
}

export function sendWatchHeartbeat(code, bpm) {
  return new Promise((resolve, reject) => {
    try {
      fetch.fetch({
        url: `${SERVER_BASE_URL}/api/watch/heartbeat`,
        method: 'POST',
        header: {
          'Content-Type': 'application/json',
        },
        data: JSON.stringify({
          code,
          watchModel: WATCH_MODEL,
          bpm: bpm != null ? Math.round(bpm) : null,
          timestamp: Date.now(),
        }),
        success(res) {
          try {
            const parsed =
              typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
            if (res.code >= 200 && res.code < 300) {
              resolve(parsed);
            } else {
              reject(new Error((parsed && parsed.error) || `HTTP ${res.code}`));
            }
          } catch (err) {
            reject(err);
          }
        },
        fail(err, codeNum) {
          reject(new Error(`网络错误 (${codeNum}): ${err}`));
        },
      });
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}
