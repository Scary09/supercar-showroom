import useSlidingIndicator from '../utils/useSlidingIndicator.js';

const VIEWS = [
  { id: 'hero', label: 'Hero' },
  { id: 'profile', label: 'Profile' },
  { id: 'rear', label: 'Rear' },
  { id: 'interior', label: 'Interior' }
];

/**
 * Camera angles, as one segmented control. The white highlight is a single
 * element that glides to the selected button rather than jumping.
 */
export default function ViewControls({ cameraPreset, onSelectPreset, className = '' }) {
  const { register, indicatorStyle } = useSlidingIndicator(cameraPreset);

  return (
    <nav aria-label="Camera view" className={`glass-panel rounded-full p-1 flex items-center ${className}`}>
      <span className="hidden md:block pl-3.5 pr-2 text-[10px] font-medium uppercase tracking-[0.22em] text-neutral-500">
        View
      </span>
      <div className="relative flex flex-1 md:flex-none items-center">
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 rounded-full bg-white shadow-[0_2px_14px_rgba(255,255,255,0.18)]"
          style={indicatorStyle}
        />
        {VIEWS.map((view) => {
          const isActive = cameraPreset === view.id;
          return (
            <button
              key={view.id}
              ref={register(view.id)}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelectPreset(view.id)}
              className={`press relative z-[1] flex-1 md:flex-none px-3 md:px-4 py-2 rounded-full text-[11px] font-medium uppercase tracking-[0.14em] ${
                isActive ? 'text-neutral-950' : 'text-neutral-300 hover:text-white hover:bg-white/[0.07]'
              }`}
            >
              {view.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
