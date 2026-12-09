import { useEffect, useState } from 'react';

export default function Loader({
  isLoading,
  progress = 0,
  currentTheme,
  label = 'Initializing Studio Asset',
  error = null,
  onRetry,
  onBack
}) {
  const [displayPct, setDisplayPct] = useState(0);
  const [visible, setVisible] = useState(isLoading);

  useEffect(() => {
    if (isLoading) {
      setVisible(true);
      setDisplayPct(0);
    } else {
      setDisplayPct(100);
      const t = setTimeout(() => setVisible(false), 450);
      return () => clearTimeout(t);
    }
  }, [isLoading]);

  useEffect(() => {
    if (!isLoading) return;
    const id = setInterval(() => {
      setDisplayPct((prev) => {
        if (prev >= progress) return prev;
        const step = Math.max(1, Math.ceil((progress - prev) * 0.18));
        return Math.min(progress, prev + step);
      });
    }, 35);
    return () => clearInterval(id);
  }, [isLoading, progress]);

  if (!visible) return null;

  return (
    <div
      style={{
        opacity: isLoading ? 1 : 0,
        transition: 'opacity 450ms cubic-bezier(0.16, 1, 0.3, 1)'
      }}
      className="fixed inset-0 z-[70] bg-[#07080c] flex flex-col items-center justify-between p-8 md:p-12 select-none pointer-events-auto"
    >
      <div className="flex items-center w-full justify-between text-[11px] font-mono uppercase tracking-[0.25em] text-neutral-400">
        <span>System Telemetry</span>
        <span>Atelier Virtual Showroom</span>
      </div>

      {error ? (
        <div role="alert" className="flex flex-col items-center gap-5 text-center max-w-md">
          <div className="text-[11px] font-mono uppercase tracking-[0.3em]" style={{ color: currentTheme.primary }}>
            Load interrupted
          </div>
          <h2 className="text-3xl md:text-4xl font-light italic text-white">{error.title}</h2>
          <p className="text-sm text-neutral-400 font-light leading-relaxed">{error.message}</p>
          <div className="flex flex-wrap items-center justify-center gap-3 mt-2">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="px-6 py-2.5 rounded-full text-[11px] font-mono uppercase tracking-[0.2em] text-black font-medium transition-transform duration-300 hover:scale-[1.03]"
                style={{ backgroundColor: currentTheme.primary, boxShadow: `0 10px 28px ${currentTheme.glow}` }}
              >
                Try again
              </button>
            )}
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="px-6 py-2.5 rounded-full text-[11px] font-mono uppercase tracking-[0.2em] border border-white/20 bg-white/5 hover:bg-white/10 text-neutral-200 hover:text-white transition-all duration-300"
              >
                Back to Volumes
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="text-[clamp(64px,11vw,132px)] font-extralight tracking-tighter text-white font-mono leading-none">
            {displayPct}%
          </div>
          <div className="text-[11px] font-mono uppercase tracking-[0.3em] text-neutral-400">{label}</div>
        </div>
      )}

      <div className={`w-full max-w-xs h-[2px] bg-white/10 rounded-full overflow-hidden ${error ? 'invisible' : ''}`}>
        <div
          className="h-full transition-all duration-150 ease-out"
          style={{
            width: `${displayPct}%`,
            backgroundColor: currentTheme.primary,
            boxShadow: `0 0 12px ${currentTheme.primary}`
          }}
        />
      </div>
    </div>
  );
}
