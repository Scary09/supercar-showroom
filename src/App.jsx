import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import CanvasScene from './components/CanvasScene.jsx';
import ViewControls from './components/ViewControls.jsx';
import VehicleControls from './components/VehicleControls.jsx';
import CarDrawer from './components/CarDrawer.jsx';
import HotspotOverlay from './components/HotspotOverlay.jsx';
import LandingMenu from './components/LandingMenu.jsx';
import CursorTrail from './components/CursorTrail.jsx';
import Loader from './components/Loader.jsx';
import SettingsMenu from './components/SettingsMenu.jsx';
import { THEMES, loadThemeKey, saveThemeKey } from './themes.js';
import { getMovableGroups } from './utils/movableParts.js';

const LOAD_ERROR_MESSAGES = {
  offline: 'You appear to be offline. Check your connection, then try again.',
  stalled: 'The download stopped responding. Check your connection, then try again.',
  failed: 'Something went wrong while loading the 3D model. Try again, or pick another car.'
};

// Splits a spec such as "651 HP" or "3.65s" into its figure and unit, so the
// figure can be set large and the unit small.
function splitSpec(value) {
  const match = /^([d.,]+)s*(.*)$/.exec(String(value || '').trim());
  if (!match) return { figure: value, unit: '' };
  const unit = match[2].toLowerCase() === 'hp' ? 'hp' : match[2];
  return { figure: match[1], unit };
}

const SPEC_ROWS = [
  ['Power', 'hp'],
  ['0–100 km/h', 'zeroSixty'],
  ['Top speed', 'topSpeed']
];

function ChevronLeftIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}

function EyeIcon({ crossed }) {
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
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {crossed && <path d="M4 4l16 16" />}
    </svg>
  );
}

const CLOSED_PARTS = { doors: false, engine: false, aero: false };

const GRAPHICS_STORAGE_KEY = 'atelier.graphicsQuality';
const GRAPHICS_PRESETS = ['quality', 'balanced', 'performance'];

// The visitor's last choice if there is one; otherwise phones and tablets start
// on Balanced and computers on Quality.
function initialGraphicsQuality() {
  try {
    const saved = window.localStorage.getItem(GRAPHICS_STORAGE_KEY);
    if (GRAPHICS_PRESETS.includes(saved)) return saved;
  } catch (err) {
    // Storage unavailable; fall through to the default.
  }
  const isTouchDevice = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  return isTouchDevice ? 'balanced' : 'quality';
}

export default function App() {
  const [cars, setCars] = useState([]);
  const [currentCar, setCurrentCar] = useState(null);
  const [isInitialBoot, setIsInitialBoot] = useState(true);
  const [showLanding, setShowLanding] = useState(true);
  const [isExitingLanding, setIsExitingLanding] = useState(false);
  const [projectedHotspots, setProjectedHotspots] = useState([]);
  const [activeHotspot, setActiveHotspot] = useState(null);
  const [isUiHidden, setIsUiHidden] = useState(false);
  const [cameraPreset, setCameraPreset] = useState('hero');
  const [cameraRequest, setCameraRequest] = useState(0);
  const [graphicsQuality, setGraphicsQuality] = useState(initialGraphicsQuality);
  const [isAutoRotate, setIsAutoRotate] = useState(false);
  useEffect(() => {
    try {
      window.localStorage.setItem(GRAPHICS_STORAGE_KEY, graphicsQuality);
    } catch (err) {
      // Private browsing can refuse storage; the choice just won't be remembered.
    }
  }, [graphicsQuality]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadStage, setLoadStage] = useState('Loading');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [currentThemeKey, setCurrentThemeKey] = useState(loadThemeKey);
  const [loadErrorReason, setLoadErrorReason] = useState(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [isCollectionError, setIsCollectionError] = useState(false);
  const [collectionAttempt, setCollectionAttempt] = useState(0);
  const [openParts, setOpenParts] = useState(CLOSED_PARTS);

  const currentTheme = THEMES[currentThemeKey];

  useEffect(() => {
    let cancelled = false;
    // Revalidate every time: model paths in this file change between releases,
    // and a cached copy would point at files that no longer exist.
    fetch(`${import.meta.env.BASE_URL}data/cars.json`, { cache: 'no-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(`cars.json returned ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        setCars(data);
        if (data.length > 0) setCurrentCar(data[0]);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to load cars.json:', err);
        setIsCollectionError(true);
      })
      .finally(() => {
        if (!cancelled) setTimeout(() => setIsInitialBoot(false), 600);
      });
    return () => {
      cancelled = true;
    };
  }, [collectionAttempt]);

  const handleSelectTheme = useCallback((key) => {
    setCurrentThemeKey(key);
    saveThemeKey(key);
  }, []);

  const handleRetryCollection = useCallback(() => {
    setIsCollectionError(false);
    setIsInitialBoot(true);
    setCollectionAttempt((n) => n + 1);
  }, []);

  const startCarLoad = useCallback((car) => {
    setLoadErrorReason(null);
    setLoadProgress(0);
    setIsLoading(true);
    setCurrentCar(car);
    setOpenParts(CLOSED_PARTS);
    pinOpenedPartRef.current = null;
    interiorOpenedDoorsRef.current = false;
    setLoadAttempt((n) => n + 1);
  }, []);

  const handleLoadError = useCallback((reason) => {
    setLoadErrorReason(reason);
  }, []);

  const handleEnterShowroom = useCallback(
    (selectedCar) => {
      if (selectedCar && (selectedCar.id !== currentCar?.id || loadErrorReason)) {
        startCarLoad(selectedCar);
      }
      setActiveHotspot(null);
      setCameraPreset('hero');
      setCameraRequest((n) => n + 1);
      setIsExitingLanding(true);
      setTimeout(() => {
        setShowLanding(false);
        setIsExitingLanding(false);
      }, 650);
    },
    [currentCar, loadErrorReason, startCarLoad]
  );

  const handleBackToMenu = useCallback(() => {
    setActiveHotspot(null);
    setIsAutoRotate(false);
    setShowLanding(true);
  }, []);

  const handleSelectCar = useCallback(
    (car) => {
      if (car.id === currentCar?.id && !loadErrorReason) return;
      setActiveHotspot(null);
      setCameraPreset('hero');
      setCameraRequest((n) => n + 1);
      startCarLoad(car);
    },
    [currentCar, loadErrorReason, startCarLoad]
  );

  const handleLoadProgress = useCallback((progress, stage) => {
    setLoadProgress(progress);
    setLoadStage(stage);
  }, []);

  const handleToggleUi = useCallback(() => {
    setActiveHotspot(null);
    setIsDrawerOpen(false);
    setIsUiHidden((hidden) => !hidden);
  }, []);

  const handleModelLoaded = useCallback(() => {
    setIsLoading(false);
  }, []);

  const handleSelectPreset = useCallback((preset) => {
    setActiveHotspot(null);
    setIsAutoRotate(false);
    setCameraPreset(preset);
    setCameraRequest((n) => n + 1);
  }, []);

  const handleSelectHotspot = useCallback((hotspot) => {
    setActiveHotspot(hotspot);
    if (hotspot) {
      setIsAutoRotate(false);
    }
  }, []);

  // The part a pin opened by itself, so it can close again when the pin does.
  const pinOpenedPartRef = useRef(null);
  // Whether the interior view opened the doors by itself.
  const interiorOpenedDoorsRef = useRef(false);

  const handleTogglePart = useCallback((group) => {
    // Toggled by hand, the part is no longer the pin's to close.
    if (pinOpenedPartRef.current === group) pinOpenedPartRef.current = null;
    if (group === 'doors') interiorOpenedDoorsRef.current = false;
    setOpenParts((parts) => ({ ...parts, [group]: !parts[group] }));
  }, []);

  const movableGroups = useMemo(() => getMovableGroups(currentCar?.id), [currentCar]);

  // A pin about a door, the engine or the aero opens that part while it is
  // selected, then closes it again, unless it was already open.
  useEffect(() => {
    const part = activeHotspot?.part && movableGroups.includes(activeHotspot.part) ? activeHotspot.part : null;
    const previous = pinOpenedPartRef.current;
    if (previous === part) return;
    setOpenParts((parts) => {
      const next = { ...parts };
      if (previous) next[previous] = false;
      if (part && !parts[part]) {
        next[part] = true;
        pinOpenedPartRef.current = part;
      } else {
        pinOpenedPartRef.current = null;
      }
      return next;
    });
  }, [activeHotspot, movableGroups]);

  // The doors swing open as you climb in for the interior view and close again
  // when you step out, unless they were already open or you toggled them inside.
  // (Declared after the pin effect so a pin closing its doors runs first.)
  const isInterior = cameraPreset === 'interior';
  useEffect(() => {
    if (!movableGroups.includes('doors')) return;
    if (isInterior) {
      setOpenParts((parts) => {
        if (parts.doors) {
          interiorOpenedDoorsRef.current = false;
          return parts;
        }
        interiorOpenedDoorsRef.current = true;
        return { ...parts, doors: true };
      });
    } else if (interiorOpenedDoorsRef.current) {
      interiorOpenedDoorsRef.current = false;
      setOpenParts((parts) => ({ ...parts, doors: false }));
    }
  }, [isInterior, movableGroups]);
  const effectiveOpenParts = openParts;

  const memoizedCanvas = useMemo(() => {
    return (
      <CanvasScene
        currentCar={currentCar}
        cameraPreset={cameraPreset}
        cameraRequest={cameraRequest}
        activeHotspot={activeHotspot}
        graphicsQuality={graphicsQuality}
        isAutoRotate={isAutoRotate}
        currentTheme={currentTheme}
        onHotspotsProjected={setProjectedHotspots}
        onModelLoaded={handleModelLoaded}
        onLoadProgress={handleLoadProgress}
        onLoadError={handleLoadError}
        loadAttempt={loadAttempt}
        onUserInteract={() => setIsAutoRotate(false)}
        openParts={effectiveOpenParts}
      />
    );
  }, [
    currentCar,
    cameraPreset,
    cameraRequest,
    activeHotspot,
    graphicsQuality,
    isAutoRotate,
    currentTheme,
    handleModelLoaded,
    loadAttempt,
    effectiveOpenParts,
    handleLoadError,
    handleLoadProgress
  ]);

  const showLoaderOverlay = isInitialBoot || isCollectionError || (isLoading && !showLanding);
  const loaderError = isCollectionError
    ? {
        title: "Couldn't load the collection",
        message: "The car list didn't load. Check your connection, then try again."
      }
    : loadErrorReason && !showLanding
      ? { title: `Couldn't load the ${currentCar?.name || 'car'}`, message: LOAD_ERROR_MESSAGES[loadErrorReason] }
      : null;

  return (
    <div
      style={{ '--theme-primary': currentTheme.primary }}
      className="relative w-screen h-screen bg-[#07080c] text-neutral-100 overflow-hidden select-none font-['Inter',system-ui,sans-serif]"
    >
      <CursorTrail />
      <Loader
        isLoading={showLoaderOverlay}
        progress={isInitialBoot ? 85 : loadProgress}
        currentTheme={currentTheme}
        label={isInitialBoot ? 'Initializing Atelier Vault' : `${loadStage} ${currentCar?.name || 'Vehicle'}`}
        error={isInitialBoot && !isCollectionError ? null : loaderError}
        onRetry={isCollectionError ? handleRetryCollection : () => currentCar && startCarLoad(currentCar)}
        onBack={isCollectionError ? null : handleBackToMenu}
      />

      {showLanding && (
        <LandingMenu
          cars={cars}
          currentTheme={currentTheme}
          themeKey={currentThemeKey}
          onSelectTheme={handleSelectTheme}
          onEnterShowroom={handleEnterShowroom}
          isExiting={isExitingLanding}
        />
      )}

      {memoizedCanvas}

      {!isUiHidden && cameraPreset !== 'interior' && !showLanding && (
        <HotspotOverlay
          hotspots={projectedHotspots}
          activeHotspot={activeHotspot}
          onSelectHotspot={handleSelectHotspot}
        />
      )}

      <div
        style={{
          opacity: isUiHidden ? 0 : 1,
          visibility: isUiHidden ? 'hidden' : 'visible',
          transition: 'opacity 420ms var(--ease-out-soft), visibility 420ms'
        }}
      >
        <header className="fixed inset-x-0 top-0 z-30 flex items-start justify-between gap-3 px-4 pt-4 sm:px-8 sm:pt-6 lg:px-12 lg:pt-8 short:pt-3 pointer-events-none">
          <div className="pointer-events-auto min-w-0">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={handleBackToMenu}
                className="press flex items-center gap-1.5 pl-2.5 pr-3.5 py-2 rounded-full text-[11px] font-medium uppercase tracking-[0.16em] glass-btn"
              >
                <ChevronLeftIcon />
                Volumes
              </button>
              <div className="hidden md:flex short:hidden items-center gap-3 text-[11px] font-medium uppercase tracking-[0.28em] text-neutral-400">
                <span className="text-white tracking-[0.34em]">Atelier</span>
                <span aria-hidden="true" className="w-px h-3 bg-white/20" />
                <span>Virtual Showroom</span>
              </div>
            </div>

            {currentCar && (
              <div key={currentCar.id} className="mt-5 sm:mt-8 short:mt-3 animate-stagger">
                <p
                  style={{ '--i': 0 }}
                  className="flex items-center gap-2.5 text-[11px] font-medium uppercase tracking-[0.28em] text-neutral-400"
                >
                  <span className="text-neutral-200">{currentCar.brand}</span>
                  <span
                    aria-hidden="true"
                    className="w-1 h-1 rounded-full"
                    style={{ backgroundColor: currentTheme.primary }}
                  />
                  <span>{currentCar.year}</span>
                </p>
                <h1
                  style={{ '--i': 1 }}
                  className="mt-2 text-[2.5rem] sm:text-5xl lg:text-6xl short:text-3xl font-semibold tracking-[-0.03em] leading-none text-white"
                >
                  {currentCar.name}
                </h1>
                <dl
                  style={{ '--i': 2 }}
                  className={`mt-4 sm:mt-6 short:hidden divide-x divide-white/10 ${isInterior ? 'hidden md:flex' : 'flex'}`}
                >
                  {SPEC_ROWS.map(([label, key]) => {
                    const { figure, unit } = splitSpec(currentCar.specs[key]);
                    return (
                      <div key={key} className="px-3.5 sm:px-5 first:pl-0">
                        <dt className="text-[9px] sm:text-[10px] font-medium uppercase tracking-[0.2em] text-neutral-500 whitespace-nowrap">
                          {label}
                        </dt>
                        <dd className="mt-1 text-base sm:text-xl font-medium tabular-nums text-white whitespace-nowrap">
                          {figure}
                          {unit && (
                            <span className="ml-1 text-[11px] sm:text-xs font-normal text-neutral-400">{unit}</span>
                          )}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
                <p
                  style={{ '--i': 3 }}
                  className="hidden lg:block short:hidden mt-6 max-w-sm text-[13px] leading-relaxed text-neutral-400 line-clamp-3"
                >
                  {currentCar.description}
                </p>
              </div>
            )}
          </div>

          {currentCar && (
            <SettingsMenu
              themeKey={currentThemeKey}
              onSelectTheme={handleSelectTheme}
              graphicsQuality={graphicsQuality}
              onSelectQuality={setGraphicsQuality}
              isAutoRotate={isAutoRotate}
              onSelectAutoRotate={setIsAutoRotate}
              isUiHidden={isUiHidden}
              modelCredit={currentCar.modelCredit}
            />
          )}
        </header>

        {/* Phones: vehicle row above the view bar, above the bottom buttons.
          Larger screens: view bar centred at the bottom, vehicle panel on the right. */}
        <ViewControls
          cameraPreset={cameraPreset}
          onSelectPreset={handleSelectPreset}
          className="fixed z-20 inset-x-4 bottom-[4.5rem] md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:bottom-6"
        />

        <VehicleControls
          partGroups={movableGroups}
          openParts={effectiveOpenParts}
          onTogglePart={handleTogglePart}
          className="fixed z-20 left-1/2 -translate-x-1/2 bottom-[8.25rem] md:left-auto md:translate-x-0 md:right-8 lg:right-12 md:bottom-auto md:top-1/2 md:-translate-y-1/2"
        />

        <CarDrawer
          cars={cars}
          currentCar={currentCar}
          onSelectCar={handleSelectCar}
          isOpen={isDrawerOpen}
          onToggleOpen={() => setIsDrawerOpen((v) => !v)}
          className="fixed z-20 bottom-4 left-4 md:bottom-6 md:left-8 lg:left-12"
        />
      </div>

      {!showLanding && (
        <button
          type="button"
          onClick={handleToggleUi}
          aria-pressed={isUiHidden}
          aria-label={isUiHidden ? 'Show interface' : 'Hide interface'}
          className="fixed bottom-4 right-4 md:bottom-6 md:right-8 lg:right-12 z-30 press flex items-center gap-2 p-3 md:px-4 md:py-2.5 rounded-full text-[11px] font-medium uppercase tracking-[0.16em] glass-btn"
        >
          <EyeIcon crossed={!isUiHidden} />
          <span className="hidden md:inline">{isUiHidden ? 'Show interface' : 'Hide interface'}</span>
        </button>
      )}
    </div>
  );
}
