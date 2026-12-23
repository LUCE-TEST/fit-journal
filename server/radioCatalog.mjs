// Zero-dependency Radio Browser catalog + live-verified preset fallback
export const SERVER_RADIO_CATEGORY_LABELS = {
  cn_pop: '华语音乐',
  workout: '燃脂动感',
  chill: '拉伸轻音乐',
};

export const SERVER_PRESET_RADIO_STATIONS = [
  {
    id: 'cn-huaiji-music',
    name: '怀集音乐之声',
    subtitle: '华语流行 · 国内 CDN',
    category: 'cn_pop',
    categoryLabel: SERVER_RADIO_CATEGORY_LABELS.cn_pop,
    streamUrl: 'https://lhttp.qingting.fm/live/4804/64k.mp3',
    codec: 'MP3',
    bitrateKbps: 64,
    tags: ['华语', '流行', '音乐'],
    isPreset: true,
  },
  {
    id: 'cn-morning-music',
    name: '清晨音乐台',
    subtitle: '轻快华语流行 · 国内 CDN',
    category: 'cn_pop',
    categoryLabel: SERVER_RADIO_CATEGORY_LABELS.cn_pop,
    streamUrl: 'https://lhttp.qingting.fm/live/4915/64k.mp3',
    codec: 'MP3',
    bitrateKbps: 64,
    tags: ['华语', '流行', '轻快'],
    isPreset: true,
  },
  {
    id: 'cn-asiafm-classic',
    name: 'AsiaFM 亚洲经典台',
    subtitle: '经典华语金曲 · 国内 CDN',
    category: 'cn_pop',
    categoryLabel: SERVER_RADIO_CATEGORY_LABELS.cn_pop,
    streamUrl: 'https://lhttp.qingting.fm/live/5021912/64k.mp3',
    codec: 'MP3',
    bitrateKbps: 64,
    tags: ['华语', '经典', '金曲'],
    isPreset: true,
  },
  {
    id: 'cn-fm891-hd',
    name: '891 线上音乐台（高清）',
    subtitle: '192k 高清华语流行',
    category: 'cn_pop',
    categoryLabel: SERVER_RADIO_CATEGORY_LABELS.cn_pop,
    streamUrl: 'https://live.fm891.net/192k.aac',
    codec: 'AAC+',
    bitrateKbps: 192,
    tags: ['华语', '高清', '流行'],
    isPreset: true,
  },
  {
    id: 'cn-tingyun-radio',
    name: '听云音乐台',
    subtitle: '华语热歌与流行音乐',
    category: 'cn_pop',
    categoryLabel: SERVER_RADIO_CATEGORY_LABELS.cn_pop,
    streamUrl: 'https://m.tyradio.uk/radio.mp3',
    codec: 'MP3',
    bitrateKbps: 128,
    tags: ['华语', '热歌', '流行'],
    isPreset: true,
  },
  {
    id: 'cn-bigb-asian',
    name: 'Big B Radio 亚洲音乐台',
    subtitle: '亚洲流行热歌串烧',
    category: 'cn_pop',
    categoryLabel: SERVER_RADIO_CATEGORY_LABELS.cn_pop,
    streamUrl: 'https://antares.dribbcast.com/proxy/apop?mp=/s',
    codec: 'MP3',
    bitrateKbps: 128,
    tags: ['亚洲', '流行', '串烧'],
    isPreset: true,
  },
  {
    id: 'workout-antenne-bayern',
    name: 'Antenne Bayern · Workout Hits',
    subtitle: '高能燃脂健身热曲',
    category: 'workout',
    categoryLabel: SERVER_RADIO_CATEGORY_LABELS.workout,
    streamUrl: 'http://mp3channels.webradio.antenne.de/workout-hits',
    codec: 'MP3',
    bitrateKbps: 128,
    tags: ['workout', '健身', '燃脂'],
    isPreset: true,
  },
  {
    id: 'workout-dance-wave',
    name: 'Dance Wave!',
    subtitle: '动感电音舞曲 · 适合爬楼冲刺',
    category: 'workout',
    categoryLabel: SERVER_RADIO_CATEGORY_LABELS.workout,
    streamUrl: 'https://dancewave.online/dance.mp3',
    codec: 'MP3',
    bitrateKbps: 128,
    tags: ['dance', '电音', '动感'],
    isPreset: true,
  },
  {
    id: 'chill-classical-50',
    name: '50 首经典古典音乐',
    subtitle: '纯音乐 · 运动后放松拉伸',
    category: 'chill',
    categoryLabel: SERVER_RADIO_CATEGORY_LABELS.chill,
    streamUrl: 'https://lhttp-hw.qtfm.cn/live/5022308/64k.mp3',
    codec: 'MP3',
    bitrateKbps: 64,
    tags: ['古典', '纯音乐', '放松', '拉伸'],
    isPreset: true,
  },
];

const CACHE_TTL_MS = 15 * 60 * 1000;
const liveCache = new Map();

export function isDirectPlayableStation(raw) {
  if (!raw || typeof raw !== 'object') return false;
  if (Number(raw.hls || 0) !== 0) return false;
  const codec = String(raw.codec || '');
  if (!/mp3|aac/i.test(codec)) return false;
  const url = String(raw.url_resolved || raw.url || '').trim();
  if (!/^https?:\/\//i.test(url)) return false;
  if (/\.m3u8(\?|$)/i.test(url)) return false;
  return true;
}

function normalizeUrlKey(url) {
  return String(url || '').trim().toLowerCase().replace(/\/+$/, '');
}

function inferCategory(raw, requestedCategory) {
  if (requestedCategory === 'cn_pop' || requestedCategory === 'workout' || requestedCategory === 'chill') {
    return requestedCategory;
  }
  const text = `${raw.name || ''} ${raw.tags || ''} ${raw.countrycode || ''}`.toLowerCase();
  if (/workout|fitness|cardio|dance|edm|gym|running|house/.test(text)) return 'workout';
  if (/classical|chill|ambient|piano|sleep|relax|lounge/.test(text)) return 'chill';
  return 'cn_pop';
}

function normalizeLiveStation(raw, requestedCategory) {
  const category = inferCategory(raw, requestedCategory);
  const streamUrl = String(raw.url_resolved || raw.url || '').trim();
  const codec = String(raw.codec || 'MP3').toUpperCase();
  const bitrateKbps = Number(raw.bitrate || 0) > 0 ? Number(raw.bitrate) : undefined;
  const tags = String(raw.tags || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 4);
  const uuid = String(raw.stationuuid || '').trim();
  const safeId = uuid
    ? `rb-${uuid}`
    : `rb-${Buffer.from(streamUrl).toString('base64url').slice(0, 16)}`;

  return {
    id: safeId,
    name: String(raw.name || '在线音乐电台').trim(),
    subtitle: `${SERVER_RADIO_CATEGORY_LABELS[category]} · Radio Browser${bitrateKbps ? ` · ${bitrateKbps}k` : ''}`,
    category,
    categoryLabel: SERVER_RADIO_CATEGORY_LABELS[category],
    streamUrl,
    codec,
    bitrateKbps,
    tags,
    isPreset: false,
  };
}

function filterPresets(category, q) {
  const query = String(q || '').trim().toLowerCase();
  return SERVER_PRESET_RADIO_STATIONS.filter((st) => {
    if (category && category !== 'all' && st.category !== category) return false;
    if (!query) return true;
    const haystack = `${st.name} ${st.subtitle} ${st.categoryLabel} ${st.tags.join(' ')}`.toLowerCase();
    return haystack.includes(query);
  });
}

function buildRadioBrowserUrl(category, q) {
  const params = new URLSearchParams({
    limit: '20',
    hidebroken: 'true',
    order: 'clickcount',
    reverse: 'true',
  });
  const query = String(q || '').trim();
  if (query) {
    params.set('name', query);
  } else if (category === 'workout') {
    params.set('tag', 'workout');
  } else if (category === 'chill') {
    params.set('tag', 'classical');
  } else {
    params.set('countrycode', 'CN');
    params.set('tag', 'music');
  }
  return `https://de1.api.radio-browser.info/json/stations/search?${params.toString()}`;
}

export async function queryRadioStations({
  category = 'all',
  q = '',
  live = true,
  fetchImpl = fetch,
} = {}) {
  const normalizedCategory =
    category === 'cn_pop' || category === 'workout' || category === 'chill'
      ? category
      : 'all';
  const trimmedQ = String(q || '').trim();
  const presets = filterPresets(normalizedCategory, trimmedQ);
  const updatedAt = new Date().toISOString();

  if (!live) {
    return {
      stations: presets,
      source: 'preset_fallback',
      updatedAt,
    };
  }

  const cacheKey = `${normalizedCategory}|${trimmedQ.toLowerCase()}`;
  const cached = liveCache.get(cacheKey);
  if (cached && Date.now() - cached.savedAt < CACHE_TTL_MS) {
    return {
      stations: cached.stations,
      source: cached.source,
      updatedAt: cached.updatedAt,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetchImpl(buildRadioBrowserUrl(normalizedCategory, trimmedQ), {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent': 'FitJournal/1.2.3',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const rawList = await res.json();
    const list = Array.isArray(rawList) ? rawList : [];
    const seenUrls = new Set(presets.map((p) => normalizeUrlKey(p.streamUrl)));
    const discovered = [];
    for (const raw of list) {
      if (!isDirectPlayableStation(raw)) continue;
      const item = normalizeLiveStation(raw, normalizedCategory);
      const urlKey = normalizeUrlKey(item.streamUrl);
      if (seenUrls.has(urlKey)) continue;
      seenUrls.add(urlKey);
      discovered.push(item);
      if (discovered.length >= 16) break;
    }

    const merged = [...presets, ...discovered];
    const result = {
      stations: merged,
      source: discovered.length > 0 ? 'live' : 'preset_fallback',
      updatedAt,
    };
    liveCache.set(cacheKey, { ...result, savedAt: Date.now() });
    return result;
  } catch {
    return {
      stations: presets,
      source: 'preset_fallback',
      updatedAt,
    };
  } finally {
    clearTimeout(timer);
  }
}
