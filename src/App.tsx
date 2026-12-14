import { useEffect, useRef, useState } from 'react';
import {
  Car,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Gauge,
  HelpCircle,
  Moon,
  RotateCcw,
  Compass,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CyberCityEngine } from './cyberCity/CyberCityEngine';
import {
  DISTRICTS,
  DistrictId,
  EngineTelemetry,
  LandmarkInfo,
  QualityPreference,
  ResolvedQuality,
  TimeMode,
} from './cyberCity/types';

const QUALITY_LABELS: Record<QualityPreference, string> = {
  auto: 'Avto',
  high: 'Yuqori',
  medium: 'O‘rta',
  low: 'Past',
};

const RESOLVED_QUALITY_UZ: Record<ResolvedQuality, string> = {
  high: 'Yuqori',
  medium: 'O‘rta',
  low: 'Past',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CyberCityEngine | null>(null);

  const [activeDistrict, setActiveDistrict] = useState<DistrictId>('panorama');
  const [timeMode, setTimeMode] = useState<TimeMode>('night');
  const [trafficEnabled, setTrafficEnabled] = useState(true);
  const [trafficSpeed, setTrafficSpeed] = useState<1 | 2>(1);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [qualityPref, setQualityPref] = useState<QualityPreference>('auto');

  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [selectedLandmark, setSelectedLandmark] = useState<LandmarkInfo | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const [telemetry, setTelemetry] = useState<EngineTelemetry>({
    fps: 60,
    resolvedQuality: 'high',
    isSoftwareGl: false,
    isMobileDevice: false,
    activeVehicles: 63,
  });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new CyberCityEngine(container, {
      onTelemetry: (next) => setTelemetry(next),
      onSelectLandmark: (lm) => setSelectedLandmark(lm),
      onContextLost: (lost) => setContextLost(lost),
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Sync HTML .dark class with timeMode
  useEffect(() => {
    const root = document.documentElement;
    if (timeMode === 'night') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [timeMode]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();
      if (key === 'h') {
        setDockCollapsed((prev) => !prev);
      } else if (key === 't') {
        handleToggleTimeMode();
      } else if (key === 'r') {
        handleResetCamera();
      } else if (key === ' ') {
        e.preventDefault();
        handleToggleTraffic();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleSelectDistrict = (id: DistrictId) => {
    setActiveDistrict(id);
    setSelectedLandmark(null);
    engineRef.current?.setDistrict(id);
  };

  const handleToggleTimeMode = () => {
    const next: TimeMode = timeMode === 'night' ? 'day' : 'night';
    setTimeMode(next);
    engineRef.current?.setTimeMode(next);
  };

  const handleToggleTraffic = () => {
    const next = !trafficEnabled;
    setTrafficEnabled(next);
    engineRef.current?.setTrafficEnabled(next);
  };

  const handleCycleTrafficSpeed = () => {
    const next: 1 | 2 = trafficSpeed === 1 ? 2 : 1;
    setTrafficSpeed(next);
    engineRef.current?.setTrafficSpeed(next);
  };

  const handleToggleAudio = async () => {
    if (!engineRef.current) return;
    const next = !audioEnabled;
    const active = await engineRef.current.toggleAudio(next);
    setAudioEnabled(active);
  };

  const handleToggleAutoRotate = () => {
    const next = !autoRotate;
    setAutoRotate(next);
    engineRef.current?.setAutoRotate(next);
  };

  const handleChangeQuality = (pref: QualityPreference) => {
    setQualityPref(pref);
    engineRef.current?.setQualityPreference(pref);
  };

  const handleResetCamera = () => {
    setActiveDistrict('panorama');
    setSelectedLandmark(null);
    engineRef.current?.resetCamera();
  };

  const currentDistrict = DISTRICTS.find((d) => d.id === activeDistrict) || DISTRICTS[0];

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#040712]">
      {/* Isolated WebGL Viewport Container */}
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
        aria-label="Cyber City 3D interaktiv sahnasi"
      />

      {/* WebGL Context Loss Fallback */}
      {contextLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#040712]/95 p-6 text-center">
          <div className="max-w-md rounded-xl border border-white/15 bg-[#0b1224] p-6">
            <h2 className="font-display text-xl font-semibold text-white">
              3D grafika konteksti uzildi
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Brauzer WebGL resurslarini vaqtincha bo‘shatdi. Sahifani yangilab sahnani qayta tiklashingiz mumkin.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition-colors"
            >
              Sahifani yangilash
            </button>
          </div>
        </div>
      )}

      {/* Minimal Top Bar */}
      <header
        className={`pointer-events-none absolute top-0 left-0 right-0 z-20 flex items-center justify-between gap-4 px-4 py-3 sm:px-6 transition-opacity duration-200 ${
          zenMode ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div className="pointer-events-auto flex items-baseline gap-3 rounded-xl border border-white/10 bg-[#080d1c]/88 px-3.5 py-2 shadow-lg">
          <h1 className="font-display text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            Cyber City 3D
          </h1>
          <span className="hidden md:inline text-xs text-slate-400 whitespace-nowrap">
            {currentDistrict.subtitle}
          </span>
        </div>

        {/* Clean Unboxed Telemetry & Utility Buttons */}
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-white/10 bg-[#080d1c]/88 px-3.5 py-2 shadow-lg">
          <div className="flex items-center gap-2 text-xs text-slate-300 font-mono-tabular whitespace-nowrap">
            <span>{telemetry.fps} FPS</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="hidden sm:inline">
              Sifat: {RESOLVED_QUALITY_UZ[telemetry.resolvedQuality]}
            </span>
            <span aria-hidden="true" className="hidden sm:inline text-slate-600">·</span>
            <span className="hidden md:inline">
              {telemetry.activeVehicles} transport
            </span>
          </div>

          <div className="h-4 w-px bg-white/12" aria-hidden="true" />

          <button
            type="button"
            onClick={() => setShowHelp((v) => !v)}
            title="Boshqaruv qo‘llanmasi"
            aria-label="Boshqaruv qo‘llanmasi"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400"
          >
            <HelpCircle className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setZenMode(true)}
            title="Ekranni tozalash"
            aria-label="Interfeysni yashirish"
            className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400"
          >
            <EyeOff className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Toza ekran</span>
          </button>
        </div>
      </header>

      {/* Restore HUD button when in Zen Mode */}
      {zenMode && (
        <button
          type="button"
          onClick={() => setZenMode(false)}
          className="absolute top-3 right-4 z-30 flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#080d1c]/88 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#0f172a] transition-colors shadow-lg"
        >
          <Eye className="h-3.5 w-3.5 text-cyan-400" />
          <span>Menyuni ochish</span>
        </button>
      )}

      {/* Help Modal / Popover */}
      {showHelp && !zenMode && (
        <div
          className="absolute top-16 right-4 sm:right-6 z-30 w-[min(340px,92vw)] rounded-xl border border-white/15 bg-[#080d1c]/95 p-4 text-slate-200 shadow-2xl"
          role="dialog"
          aria-label="Boshqaruv qo‘llanmasi"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <h2 className="font-display text-sm font-semibold text-white">
              3D Sahnani Boshqarish
            </h2>
            <button
              type="button"
              onClick={() => setShowHelp(false)}
              aria-label="Yopish"
              className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-300">
            <li>
              <strong className="text-cyan-300">Kompyuter:</strong> Chap tugma bilan aylantirish, g‘ildirak bilan yaqinlashtirish, o‘ng tugma bilan surish.
            </li>
            <li>
              <strong className="text-cyan-300">Telefon:</strong> 1 barmoq bilan aylantirish, 2 barmoq bilan yaqinlashtirish va surish.
            </li>
            <li>
              <strong className="text-cyan-300">Binolar:</strong> Asosiy minora yoki inshoot ustiga bosing — kamera yaqinlashib ma’lumot ko‘rsatadi.
            </li>
            <li>
              <strong className="text-cyan-300">Tugmalar:</strong> H — panelni yig‘ish, T — kun/tun, Bo‘shliq — transport, R — tiklash.
            </li>
          </ul>
        </div>
      )}

      {/* Landmark Inspection Card (appears only when user taps a 3D landmark) */}
      {selectedLandmark && !zenMode && (
        <div
          className={`pointer-events-auto absolute left-1/2 -translate-x-1/2 z-20 w-[min(460px,92vw)] rounded-xl border border-cyan-400/30 bg-[#080d1c]/94 px-4 py-3 shadow-2xl transition-all duration-200 ${
            dockCollapsed ? 'bottom-14' : 'bottom-36 sm:bottom-32'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-medium text-cyan-300">
                {selectedLandmark.category} · {selectedLandmark.heightMeters} m
              </div>
              <h3 className="font-display text-base font-semibold text-white">
                {selectedLandmark.name}
              </h3>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                {selectedLandmark.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedLandmark(null)}
              aria-label="Ma’lumotni yopish"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (Zero Center Viewport Occlusion) */}
      {!zenMode && (
        <div
          className={`pointer-events-none fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(920px,95vw)] transition-transform duration-300 ease-out ${
            dockCollapsed ? 'translate-y-[calc(100%-30px)]' : 'translate-y-0'
          }`}
        >
          {/* Collapse / Expand Handle */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setDockCollapsed((c) => !c)}
              className="pointer-events-auto flex items-center gap-1.5 rounded-t-xl border border-b-0 border-white/12 bg-[#080d1c]/92 px-3.5 py-1 text-[11px] font-medium text-slate-300 hover:text-white transition-colors"
            >
              {dockCollapsed ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Boshqaruv paneli</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Panelni yig‘ish</span>
                </>
              )}
            </button>
          </div>

          {/* Main Dock Container */}
          <div className="pointer-events-auto rounded-2xl border border-white/12 bg-[#080d1c]/92 p-2.5 sm:p-3 shadow-2xl">
            {/* Row 1: District Selector */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2 border-b border-white/10">
              {DISTRICTS.map((d) => {
                const active = d.id === activeDistrict;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => handleSelectDistrict(d.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                      active
                        ? 'bg-cyan-500 text-slate-950 font-semibold'
                        : 'bg-white/5 text-slate-300 hover:bg-white/12 hover:text-white'
                    }`}
                  >
                    {d.name}
                  </button>
                );
              })}
            </div>

            {/* Row 2: Controls Strip */}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {/* Day / Night Switch */}
                <button
                  type="button"
                  onClick={handleToggleTimeMode}
                  className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-white/12 transition-colors whitespace-nowrap shrink-0"
                >
                  {timeMode === 'night' ? (
                    <>
                      <Moon className="h-3.5 w-3.5 text-cyan-400" />
                      <span>Tun rejimi</span>
                    </>
                  ) : (
                    <>
                      <Sun className="h-3.5 w-3.5 text-amber-400" />
                      <span>Kun rejimi</span>
                    </>
                  )}
                </button>

                {/* Traffic Toggle + Speed */}
                <div className="flex items-center rounded-lg border border-white/10 bg-white/5 overflow-hidden shrink-0">
                  <button
                    type="button"
                    onClick={handleToggleTraffic}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      trafficEnabled
                        ? 'text-cyan-300 hover:bg-white/10'
                        : 'text-slate-400 hover:bg-white/10'
                    }`}
                  >
                    <Car className="h-3.5 w-3.5" />
                    <span>{trafficEnabled ? 'Transport: Yoqiq' : 'Transport: O‘chiq'}</span>
                  </button>
                  {trafficEnabled && (
                    <button
                      type="button"
                      onClick={handleCycleTrafficSpeed}
                      title="Transport tezligi"
                      className="border-l border-white/10 px-2 py-1.5 text-[11px] font-mono-tabular font-semibold text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap"
                    >
                      {trafficSpeed}x
                    </button>
                  )}
                </div>

                {/* Audio Toggle */}
                <button
                  type="button"
                  onClick={handleToggleAudio}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    audioEnabled
                      ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/12'
                  }`}
                >
                  {audioEnabled ? (
                    <>
                      <Volume2 className="h-3.5 w-3.5 text-cyan-300" />
                      <span>Ovoz: Yoqiq</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                      <span>Ovoz: O‘chiq</span>
                    </>
                  )}
                </button>

                {/* Auto-Rotate */}
                <button
                  type="button"
                  onClick={handleToggleAutoRotate}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    autoRotate
                      ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/12'
                  }`}
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Avto-aylanish</span>
                </button>
              </div>

              {/* Right Group: Quality Optimizer + Camera Reset */}
              <div className="flex items-center gap-1.5 shrink-0">
                <div
                  className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-white/5 p-0.5"
                  role="group"
                  aria-label="Grafika sifati"
                >
                  <Gauge className="mx-1.5 h-3.5 w-3.5 text-slate-400 hidden sm:block" />
                  {(['auto', 'high', 'medium', 'low'] as QualityPreference[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleChangeQuality(q)}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        qualityPref === q
                          ? 'bg-white/18 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {QUALITY_LABELS[q]}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleResetCamera}
                  title="Kamerani tiklash"
                  aria-label="Kamerani tiklash"
                  className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/12 transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Tiklash</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
