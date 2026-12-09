export const THEMES = {
  violet: {
    name: 'Violet',
    primary: '#a78bfa',
    glow: 'rgba(167, 139, 250, 0.35)',
    rgb: [0.3, 0.22, 0.52],
    lightRgb: [1.0, 0.96, 1.05]
  },
  cyan: {
    name: 'Cyan',
    primary: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.35)',
    rgb: [0.16, 0.36, 0.52],
    lightRgb: [0.92, 1.0, 1.08]
  },
  emerald: {
    name: 'Emerald',
    primary: '#34d399',
    glow: 'rgba(52, 211, 153, 0.35)',
    rgb: [0.16, 0.42, 0.3],
    lightRgb: [0.94, 1.05, 0.96]
  },
  amber: {
    name: 'Champagne',
    primary: '#fbbf24',
    glow: 'rgba(251, 191, 36, 0.35)',
    rgb: [0.46, 0.35, 0.16],
    lightRgb: [1.08, 1.0, 0.88]
  },
  ruby: {
    name: 'Crimson',
    primary: '#fb7185',
    glow: 'rgba(251, 113, 133, 0.35)',
    rgb: [0.48, 0.18, 0.26],
    lightRgb: [1.08, 0.92, 0.94]
  }
};

export const DEFAULT_THEME_KEY = 'violet';
const STORAGE_KEY = 'atelier-theme';

export function loadThemeKey() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved && THEMES[saved] ? saved : DEFAULT_THEME_KEY;
  } catch {
    return DEFAULT_THEME_KEY;
  }
}

export function saveThemeKey(key) {
  try {
    window.localStorage.setItem(STORAGE_KEY, key);
  } catch {
    // Storage can be unavailable, such as in private windows; the theme still applies.
  }
}
