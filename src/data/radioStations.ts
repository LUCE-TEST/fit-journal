export type RadioCategory = 'cn_pop' | 'workout' | 'chill';

export interface RadioStation {
  id: string;
  name: string;
  subtitle: string;
  category: RadioCategory;
  categoryLabel: string;
  streamUrl: string;
  codec: string;
  bitrateKbps?: number;
  tags: string[];
  isPreset: boolean;
}

export const RADIO_CATEGORY_LABELS: Record<RadioCategory, string> = {
  cn_pop: '华语音乐',
  workout: '燃脂动感',
  chill: '拉伸轻音乐',
};

export const DEFAULT_RADIO_STATION_ID = 'cn-huaiji-music';

export const PRESET_RADIO_STATIONS: RadioStation[] = [
  {
    id: 'cn-huaiji-music',
    name: '怀集音乐之声',
    subtitle: '华语流行 · 国内 CDN',
    category: 'cn_pop',
    categoryLabel: RADIO_CATEGORY_LABELS.cn_pop,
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
    categoryLabel: RADIO_CATEGORY_LABELS.cn_pop,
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
    categoryLabel: RADIO_CATEGORY_LABELS.cn_pop,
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
    categoryLabel: RADIO_CATEGORY_LABELS.cn_pop,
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
    categoryLabel: RADIO_CATEGORY_LABELS.cn_pop,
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
    categoryLabel: RADIO_CATEGORY_LABELS.cn_pop,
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
    categoryLabel: RADIO_CATEGORY_LABELS.workout,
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
    categoryLabel: RADIO_CATEGORY_LABELS.workout,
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
    categoryLabel: RADIO_CATEGORY_LABELS.chill,
    streamUrl: 'https://lhttp-hw.qtfm.cn/live/5022308/64k.mp3',
    codec: 'MP3',
    bitrateKbps: 64,
    tags: ['古典', '纯音乐', '放松', '拉伸'],
    isPreset: true,
  },
];
