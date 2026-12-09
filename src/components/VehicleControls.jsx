const Icon = ({ children }) => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

const CONTROLS = {
  doors: {
    label: 'Doors',
    states: ['Closed', 'Open'],
    icon: (
      <Icon>
        <path d="M5 20V9.5L10.5 4H19v16z" />
        <path d="M5 11h14" />
        <path d="M15 14.5h2" />
      </Icon>
    )
  },
  engine: {
    label: 'Engine bay',
    states: ['Closed', 'Open'],
    icon: (
      <Icon>
        <rect x="4" y="9" width="13" height="9" rx="1.5" />
        <path d="M8 9V6h5v3M17 12h3v3h-3M4 13H2" />
        <path d="M9.5 13.5h2" />
      </Icon>
    )
  },
  aero: {
    label: 'Active aero',
    states: ['Stowed', 'Raised'],
    icon: (
      <Icon>
        <path d="M3 9c4-2 14-2 18 0l-1 2.5C16 10 8 10 4 11.5z" />
        <path d="M8 11v6M16 11v6M5 18h14" />
      </Icon>
    )
  }
};

/**
 * The car's moving parts, each with its state. A vertical panel on larger
 * screens and a row of compact chips on phones.
 */
export default function VehicleControls({ partGroups = [], openParts = {}, onTogglePart, className = '' }) {
  const groups = partGroups.filter((group) => CONTROLS[group]);
  if (groups.length === 0) return null;

  return (
    <section
      aria-label="Vehicle controls"
      className={`glass-panel rounded-2xl md:rounded-[1.25rem] p-1 md:p-2 md:w-48 short:w-auto short:p-1.5 animate-fade-in ${className}`}
    >
      <h2 className="hidden md:block short:hidden px-2.5 pt-1.5 pb-2 text-[10px] font-medium uppercase tracking-[0.22em] text-neutral-500">
        Vehicle
      </h2>
      <div className="flex md:flex-col gap-1">
        {groups.map((group) => {
          const control = CONTROLS[group];
          const isOpen = !!openParts[group];
          return (
            <button
              key={group}
              type="button"
              aria-pressed={isOpen}
              aria-label={control.label}
              onClick={() => onTogglePart(group)}
              className={`press group flex items-center gap-2 md:gap-3 px-3 md:px-2.5 py-2 md:py-2.5 short:py-1.5 rounded-xl text-left ${
                isOpen ? 'bg-white/15 text-white' : 'text-neutral-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <span
                className={`flex items-center justify-center md:w-8 md:h-8 md:rounded-lg transition-[background-color,color,transform] duration-300 ease-[var(--ease-out-soft)] ${
                  isOpen
                    ? 'md:bg-white md:text-neutral-950 scale-110 md:scale-100'
                    : 'md:bg-white/[0.06] md:group-hover:bg-white/10'
                }`}
              >
                {control.icon}
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-[11px] md:text-[13px] font-medium whitespace-nowrap">{control.label}</span>
                <span
                  key={isOpen ? 'open' : 'closed'}
                  className={`animate-fade-in hidden md:block short:hidden text-[10px] uppercase tracking-[0.16em] mt-0.5 ${isOpen ? 'text-[var(--theme-primary)]' : 'text-neutral-500'}`}
                >
                  {control.states[isOpen ? 1 : 0]}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
