function GridIcon() {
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
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </svg>
  );
}

export default function CarDrawer({ cars, currentCar, onSelectCar, isOpen, onToggleOpen, className = '' }) {
  if (!cars || cars.length === 0) return null;

  return (
    <>
      {isOpen && (
        <div className="fixed z-30 left-1/2 -translate-x-1/2 bottom-[4.5rem] md:bottom-20 w-max max-w-[calc(100vw-2rem)] glass-panel rounded-2xl p-2.5 animate-pop-in">
          <div className="atelier-scroll flex gap-2.5 overflow-x-auto pb-2.5">
            {cars.map((car) => {
              const isSelected = currentCar?.id === car.id;
              return (
                <button
                  key={car.id}
                  onClick={() => {
                    onSelectCar(car);
                    onToggleOpen();
                  }}
                  className={`press px-4 py-3 rounded-xl border text-left w-44 sm:w-48 flex-shrink-0 ${
                    isSelected
                      ? 'border-white/40 bg-white/15'
                      : 'border-white/5 bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-medium text-neutral-400 uppercase tracking-[0.18em]">
                    <span>{car.brand}</span>
                    <span>{car.year}</span>
                  </div>
                  <div className="text-base font-semibold tracking-tight text-white mt-1.5 truncate">{car.name}</div>
                  <div className="text-[11px] tabular-nums text-neutral-500 mt-1">
                    {car.specs.hp} · {car.specs.zeroSixty}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <button
        onClick={onToggleOpen}
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Close collection' : 'Open collection'}
        className={`press flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] glass-btn pl-3 pr-3.5 py-2.5 rounded-full ${className}`}
      >
        <GridIcon />
        {isOpen ? 'Close' : 'Models'}
        {!isOpen && <span className="text-neutral-500 tabular-nums">{cars.length}</span>}
      </button>
    </>
  );
}
