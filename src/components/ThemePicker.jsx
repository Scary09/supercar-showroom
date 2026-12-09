import { THEMES } from '../themes.js';

export default function ThemePicker({ themeKey, onSelectTheme, className = '' }) {
  return (
    <div
      role="radiogroup"
      aria-label="Theme colour"
      className={`flex items-center gap-2 bg-white/10 backdrop-blur-md border border-white/15 px-3 py-2 rounded-full shadow-lg ${className}`}
    >
      {Object.entries(THEMES).map(([key, theme]) => (
        <button
          key={key}
          type="button"
          role="radio"
          aria-checked={themeKey === key}
          aria-label={`${theme.name} theme`}
          title={theme.name}
          onClick={() => onSelectTheme(key)}
          className={`w-4 h-4 rounded-full transition-all duration-300 ${
            themeKey === key ? 'scale-125 ring-2 ring-white shadow-md' : 'opacity-60 hover:opacity-100'
          }`}
          style={{ backgroundColor: theme.primary }}
        />
      ))}
    </div>
  );
}
