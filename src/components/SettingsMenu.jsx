import { useEffect, useRef, useState } from 'react';
import ThemePicker from './ThemePicker.jsx';
import useSlidingIndicator from '../utils/useSlidingIndicator.js';

const GRAPHICS_OPTIONS = [
  { value: 'quality', label: 'Quality', hint: 'Full-resolution reflections and soft shadows. Best on computers.' },
  { value: 'balanced', label: 'Balanced', hint: 'Lighter reflections and a capped resolution. Smooth on most phones.' },
  {
    value: 'performance',
    label: 'Performance',
    hint: 'No floor mirror or shadow maps. For older devices and battery saving.'
  }
];

function Segmented({ label, options, value, onChange, stacked = false }) {
  const { register, indicatorStyle } = useSlidingIndicator(value);
  return (
    <div className={stacked ? 'flex flex-col gap-2' : 'flex items-center justify-between gap-4'}>
      <span className="text-[10px] font-medium uppercase tracking-[0.2em] text-neutral-400">{label}</span>
      <div
        role="radiogroup"
        aria-label={label}
        className={`relative flex items-center gap-1 bg-white/5 border border-white/10 rounded-full p-0.5 ${stacked ? 'w-full' : ''}`}
      >
        <span
          aria-hidden="true"
          className="absolute inset-y-0.5 left-0 rounded-full bg-white/25"
          style={indicatorStyle}
        />
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            ref={register(option.value)}
            aria-checked={value === option.value}
            onClick={() => onChange(option.value)}
            className={`press relative z-[1] ${stacked ? 'flex-1 py-1.5 px-2 tracking-[0.08em]' : 'py-1 px-3 tracking-[0.14em]'} rounded-full text-[10px] font-medium uppercase whitespace-nowrap ${
              value === option.value ? 'text-white' : 'text-neutral-400 hover:text-white'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function GearIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  );
}

export default function SettingsMenu({
  themeKey,
  onSelectTheme,
  graphicsQuality,
  onSelectQuality,
  isAutoRotate,
  onSelectAutoRotate,
  isUiHidden,
  modelCredit
}) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (isUiHidden) setIsOpen(false);
  }, [isUiHidden]);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setIsOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={rootRef} className="relative pointer-events-auto">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        onClick={() => setIsOpen((open) => !open)}
        aria-label="Settings"
        className={`flex items-center gap-2 p-3 sm:px-4 sm:py-2.5 rounded-full text-[11px] font-medium uppercase tracking-[0.16em] ${isOpen ? 'glass-btn-active' : 'glass-btn'}`}
      >
        <GearIcon />
        <span className="hidden sm:inline">Settings</span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Showroom settings"
          className="absolute right-0 top-full mt-2.5 w-72 max-w-[calc(100vw-2rem)] glass-panel rounded-2xl p-4 flex flex-col gap-4 animate-drop-in"
        >
          <div className="flex items-center justify-between gap-4">
            <span className="text-[10px] font-medium uppercase tracking-[0.2em] text-neutral-400">Theme</span>
            <ThemePicker
              themeKey={themeKey}
              onSelectTheme={onSelectTheme}
              className="!bg-white/5 !border-white/10 !shadow-none"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Segmented
              stacked
              label="Graphics"
              value={graphicsQuality}
              onChange={onSelectQuality}
              options={GRAPHICS_OPTIONS}
            />
            <p key={graphicsQuality} className="animate-fade-in text-[11px] leading-snug text-neutral-500">
              {(GRAPHICS_OPTIONS.find((option) => option.value === graphicsQuality) || GRAPHICS_OPTIONS[0]).hint}
            </p>
          </div>
          <Segmented
            label="Orbit"
            value={isAutoRotate ? 'auto' : 'manual'}
            onChange={(value) => onSelectAutoRotate(value === 'auto')}
            options={[
              { value: 'manual', label: 'Manual' },
              { value: 'auto', label: 'Auto' }
            ]}
          />
          {modelCredit && (
            <p className="pt-3 border-t border-white/10 text-[11px] leading-snug text-neutral-500">
              3D model{' '}
              <a
                href={modelCredit.source}
                target="_blank"
                rel="noreferrer"
                className="text-neutral-300 underline decoration-white/20 underline-offset-2 hover:text-white"
              >
                {modelCredit.title}
              </a>{' '}
              by{' '}
              <a
                href={modelCredit.authorUrl}
                target="_blank"
                rel="noreferrer"
                className="text-neutral-300 underline decoration-white/20 underline-offset-2 hover:text-white"
              >
                {modelCredit.author}
              </a>
              , licensed under{' '}
              <a
                href={modelCredit.licenseUrl}
                target="_blank"
                rel="noreferrer"
                className="text-neutral-300 underline decoration-white/20 underline-offset-2 hover:text-white"
              >
                {modelCredit.license}
              </a>
              {modelCredit.license.includes('SA')
                ? '. Modified for this showroom; changes share the same licence.'
                : '. Modified for this showroom.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
