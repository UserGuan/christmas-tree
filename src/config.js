// 主题与全局配置 —— 修改这里即可定制属于你的圣诞树

export const THEMES = {
  rose: {
    name: '玫瑰夜曲',
    en: 'Rose Noir',
    needle: 0x3a1230,
    needleTip: 0xc44e93,
    primary: 0xff4fa3,
    secondary: 0xffb8dc,
    accent: 0xffd9a8,
    glow: 0xff2e8b,
    bgTop: 0x1d071b,
    bgBottom: 0x050109,
    fog: 0x0d0310,
    ui: '#ff69b4',
  },
  emerald: {
    name: '翡翠鎏金',
    en: 'Emerald Gold',
    needle: 0x072b20,
    needleTip: 0x1c7d58,
    primary: 0xffd166,
    secondary: 0x7dffc4,
    accent: 0xfff2c9,
    glow: 0x2ce59c,
    bgTop: 0x06201a,
    bgBottom: 0x01090a,
    fog: 0x041511,
    ui: '#ffd166',
  },
  aurora: {
    name: '极光冰晶',
    en: 'Aurora Ice',
    needle: 0x101b3d,
    needleTip: 0x3d67d4,
    primary: 0x66f0ff,
    secondary: 0xc38bff,
    accent: 0xffffff,
    glow: 0x62a8ff,
    bgTop: 0x0b1233,
    bgBottom: 0x02030d,
    fog: 0x070b20,
    ui: '#66f0ff',
  },
  sapphire: {
    name: '午夜星蓝',
    en: 'Midnight Sapphire',
    needle: 0x0a1730,
    needleTip: 0x2a558c,
    primary: 0x7dd3fc,
    secondary: 0xfcd34d,
    accent: 0xe0f2fe,
    glow: 0x38bdf8,
    bgTop: 0x08152e,
    bgBottom: 0x02050e,
    fog: 0x050c1c,
    ui: '#7dd3fc',
  },
};

export const QUALITY = {
  high: { dpr: 2, needles: 1.0, motes: 7000, snow: 1400, petals: 300, stars: 2200, bloom: 0.52 },
  medium: { dpr: 1.5, needles: 0.72, motes: 4200, snow: 850, petals: 190, stars: 1400, bloom: 0.46 },
  low: { dpr: 1, needles: 0.45, motes: 2200, snow: 450, petals: 110, stars: 800, bloom: 0.38 },
};

export const TREE = {
  height: 9.6,      // 树冠高度
  baseRadius: 3.35, // 底部半径
  tiers: 13,        // 主枝层数
};

export const DEFAULT_WISH = {
  title: 'Merry Christmas',
  line1: '愿今夜的星光，落进你所有的心愿里。',
  line2: 'May this winter be kind to you.',
};

export const WISH_LIMIT = { message: 120, from: 40 };

// 统一清洗：控制字符（换行等）会破坏截图排版，超长文本会拖慢 DOM 与截图测量
export function normalizeWishText(text, max) {
  return String(text || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function readWishFromURL() {
  try {
    // URLSearchParams 自身会解码一次，切勿先 decodeURIComponent，否则祝福语中的 & / % 会被二次解析破坏
    const hash = location.hash.replace(/^#/, '');
    if (!hash) return null;
    const params = new URLSearchParams(hash);
    const message = normalizeWishText(params.get('wish'), WISH_LIMIT.message);
    const from = normalizeWishText(params.get('from'), WISH_LIMIT.from);
    if (!message && !from) return null;
    return { message, from };
  } catch {
    return null;
  }
}

export function buildWishHash(message, from) {
  const p = new URLSearchParams();
  if (message) p.set('wish', message);
  if (from) p.set('from', from);
  const s = p.toString();
  return s ? '#' + s : '';
}
