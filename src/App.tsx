import { useCallback, useEffect, useState } from 'react';
import { Loader2, Navigation, RefreshCw } from 'lucide-react';
import { CitySearchBar } from './components/CitySearchBar';
import { ForecastTrajectoryChart } from './components/ForecastTrajectoryChart';
import { GeminiAdvisorPanel } from './components/GeminiAdvisorPanel';
import { PollutantRadarChart } from './components/PollutantRadarChart';
import type { AirQualitySnapshot, CityLocation, SensitivityProfile } from './types/airQuality';
import {
  computeCleanestWindow,
  formatCompassDirection,
  formatLocalHour,
  getUsAqiBand,
  POLLUTANT_DEFS,
  PRESET_CITIES,
} from './utils/aqi';

export default function App() {
  const [location, setLocation] = useState<CityLocation>(PRESET_CITIES[0]);
  const [snapshot, setSnapshot] = useState<AirQualitySnapshot | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [sensitivityProfile, setSensitivityProfile] = useState<SensitivityProfile>('general');

  const loadTelemetry = useCallback(async (target: CityLocation) => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        lat: String(target.latitude),
        lon: String(target.longitude),
        name: target.name,
        country: target.country,
      });
      if (target.admin1) {
        params.set('admin1', target.admin1);
      }
      const res = await fetch(`/api/air-quality?${params.toString()}`);
      const data = (await res.json()) as AirQualitySnapshot & { error?: string };
      if (!res.ok || !data.current) {
        throw new Error(data.error || 'Failed to load urban air quality telemetry.');
      }
      setSnapshot(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to retrieve telemetry.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTelemetry(location);
  }, [location, loadTelemetry]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setError('Browser geolocation is unavailable; please search for your city above.');
      return;
    }
    setIsLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        try {
          const revRes = await fetch(`/api/reverse-geocode?lat=${lat}&lon=${lon}`);
          const rev = (await revRes.json()) as {
            name?: string;
            admin1?: string;
            country?: string;
          };
          setLocation({
            name: rev.name || 'Current Location',
            admin1: rev.admin1,
            country: rev.country || '',
            latitude: lat,
            longitude: lon,
            timezone: 'auto',
          });
        } catch {
          setLocation({
            name: `Coordinates (${lat.toFixed(2)}, ${lon.toFixed(2)})`,
            country: '',
            latitude: lat,
            longitude: lon,
            timezone: 'auto',
          });
        } finally {
          setIsLocating(false);
        }
      },
      () => {
        setIsLocating(false);
        setError('Location access was denied. Search or select any city preset to continue.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const aqiBand = getUsAqiBand(snapshot?.current.us_aqi ?? 0);
  const cleanestWindow = snapshot ? computeCleanestWindow(snapshot.hourly) : null;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Top Navigation Bar — 3-Zone Contract */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-6 py-3.5">
          <a
            href="#overview"
            className="whitespace-nowrap shrink-0 font-display text-lg font-bold tracking-tight text-slate-900"
          >
            Atmos Urban
          </a>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex" aria-label="Primary">
            <a
              href="#overview"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4"
            >
              Overview
            </a>
            <a
              href="#pollutants"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4"
            >
              Pollutants
            </a>
            <a
              href="#forecast"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4"
            >
              Forecast
            </a>
            <a
              href="#advisor"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4"
            >
              Advisor
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={isLocating}
              className="inline-flex whitespace-nowrap shrink-0 items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              {isLocating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Navigation className="h-3.5 w-3.5" />
              )}
              Use My Location
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] space-y-10 px-6 py-8">
        {/* City Search & Quick Presets */}
        <section aria-label="City selector">
          <CitySearchBar
            activeLocation={location}
            onSelectLocation={setLocation}
            isLoading={isLoading}
          />
        </section>

        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadTelemetry(location)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        {/* Section 1: Atmospheric Overview */}
        <section id="overview" className="scroll-mt-20 space-y-6">
          {isLoading && !snapshot ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8">
              <div className="h-6 w-56 animate-pulse rounded bg-slate-100" />
              <div className="mt-4 h-16 w-40 animate-pulse rounded bg-slate-100" />
              <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div className="h-14 animate-pulse rounded bg-slate-100" />
                <div className="h-14 animate-pulse rounded bg-slate-100" />
                <div className="h-14 animate-pulse rounded bg-slate-100" />
                <div className="h-14 animate-pulse rounded bg-slate-100" />
              </div>
            </div>
          ) : snapshot ? (
            <div className={`rounded-xl border border-slate-200 bg-white p-6 sm:p-8 ${isLoading ? 'opacity-70 transition-opacity' : ''}`}>
              <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
                <div className="max-w-2xl space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono tabular-nums">
                      {snapshot.location.latitude.toFixed(2)}°, {snapshot.location.longitude.toFixed(2)}°
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{snapshot.location.timezone}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Observed {formatLocalHour(snapshot.current.time)} local
                    </span>
                  </div>

                  <h1 className="text-3xl font-bold tracking-tight text-slate-900 text-balance sm:text-4xl">
                    {snapshot.location.name}
                    {snapshot.location.country ? `, ${snapshot.location.country}` : ''}
                  </h1>

                  <p className="text-sm leading-relaxed text-slate-600">{aqiBand.healthSummary}</p>
                </div>

                {/* Primary US AQI + European AQI Instrument Readout */}
                <div className="flex flex-wrap items-stretch gap-6 border-t border-slate-100 pt-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
                  <div>
                    <div className="text-xs font-medium text-slate-500">US Air Quality Index</div>
                    <div className="mt-1 flex items-baseline gap-3">
                      <span className="font-mono text-5xl font-bold tabular-nums text-slate-900">
                        {snapshot.current.us_aqi}
                      </span>
                      <span
                        className={`rounded border px-2.5 py-1 text-xs font-semibold ${aqiBand.textClass} ${aqiBand.bgClass} ${aqiBand.borderClass}`}
                      >
                        {aqiBand.label}
                      </span>
                    </div>
                    <div className="mt-2 text-xs text-slate-500">
                      Dominant driver:{' '}
                      <span className="font-mono font-semibold text-slate-800">
                        {snapshot.current.dominantPollutant}
                      </span>
                    </div>
                  </div>

                  <div className="border-l border-slate-100 pl-6">
                    <div className="text-xs font-medium text-slate-500">European AQI</div>
                    <div className="mt-1 font-mono text-3xl font-semibold tabular-nums text-slate-800">
                      {snapshot.current.european_aqi}
                    </div>
                    <div className="mt-2 text-xs text-slate-500">
                      Cleanest 3h window:{' '}
                      <span className="font-mono font-semibold tabular-nums text-emerald-700">
                        {cleanestWindow
                          ? `${cleanestWindow.start}–${cleanestWindow.end} (${cleanestWindow.avgAqi})`
                          : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4-Column Meteorology Context Strip */}
              <div className="mt-8 grid grid-cols-2 gap-6 border-t border-slate-100 pt-6 sm:grid-cols-4">
                <div>
                  <div className="text-xs text-slate-500">Ambient Temperature</div>
                  <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                    {snapshot.weather.temperature_2m !== null
                      ? snapshot.weather.temperature_2m.toFixed(1)
                      : '—'}
                    <span className="ml-1 text-xs font-normal text-slate-400">°C</span>
                  </div>
                  <div className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
                    Feels like{' '}
                    {snapshot.weather.apparent_temperature !== null
                      ? `${snapshot.weather.apparent_temperature.toFixed(1)}°C`
                      : '—'}
                  </div>
                </div>

                <div>
                  <div className="text-xs text-slate-500">Wind Dispersion</div>
                  <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                    {snapshot.weather.wind_speed_10m !== null
                      ? snapshot.weather.wind_speed_10m.toFixed(1)
                      : '—'}
                    <span className="ml-1 text-xs font-normal text-slate-400">km/h</span>
                  </div>
                  <div className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
                    Bearing {formatCompassDirection(snapshot.weather.wind_direction_10m)}
                  </div>
                </div>

                <div>
                  <div className="text-xs text-slate-500">Relative Humidity</div>
                  <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                    {snapshot.weather.relative_humidity_2m !== null
                      ? Math.round(snapshot.weather.relative_humidity_2m)
                      : '—'}
                    <span className="ml-1 text-xs font-normal text-slate-400">%</span>
                  </div>
                  <div className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
                    UV Index{' '}
                    {snapshot.current.uv_index !== null
                      ? snapshot.current.uv_index.toFixed(1)
                      : '—'}
                  </div>
                </div>

                <div>
                  <div className="text-xs text-slate-500">Surface Pressure</div>
                  <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                    {snapshot.weather.surface_pressure !== null
                      ? Math.round(snapshot.weather.surface_pressure)
                      : '—'}
                    <span className="ml-1 text-xs font-normal text-slate-400">hPa</span>
                  </div>
                  <div className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
                    Dust{' '}
                    {snapshot.current.pollutants.dust !== null
                      ? `${snapshot.current.pollutants.dust.toFixed(1)} µg/m³`
                      : '—'}
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </section>

        {/* Section 2: Pollutant Breakdown & WHO Radar */}
        {snapshot && (
          <section id="pollutants" className="scroll-mt-20 space-y-4">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">
                Urban Pollutant Concentrations
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Hourly atmospheric concentrations measured against World Health Organization (WHO 2021) air quality guidelines.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
                <div className="divide-y divide-slate-100">
                  {POLLUTANT_DEFS.map((def) => {
                    const value = snapshot.current.pollutants[def.key] ?? 0;
                    const ratio = value / def.whoLimit;
                    const pct = Math.min(100, Math.round(ratio * 50)); // 100% WHO = 50% bar width
                    const exceeds = ratio > 1;
                    return (
                      <div key={def.key} className="py-3.5 first:pt-0 last:pb-0">
                        <div className="flex items-baseline justify-between gap-4">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-semibold text-slate-900">
                                {def.code}
                              </span>
                              <span className="truncate text-xs text-slate-500">{def.name}</span>
                            </div>
                            <div className="mt-0.5 text-xs text-slate-400">{def.sourceNote}</div>
                          </div>

                          <div className="shrink-0 text-right">
                            <div className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                              {value.toFixed(1)}
                              <span className="ml-1 text-xs font-normal text-slate-400">
                                {def.unit}
                              </span>
                            </div>
                            <div
                              className={`font-mono text-[11px] tabular-nums ${
                                exceeds ? 'text-amber-700' : 'text-emerald-700'
                              }`}
                            >
                              {Math.round(ratio * 100)}% of WHO ({def.whoLimit} {def.unit})
                            </div>
                          </div>
                        </div>

                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full transition-all ${
                              exceeds ? 'bg-amber-500' : 'bg-blue-600'
                            }`}
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-5">
                <PollutantRadarChart pollutants={snapshot.current.pollutants} />
              </div>
            </div>
          </section>
        )}

        {/* Section 3: 24-Hour Dispersion Forecast */}
        {snapshot && (
          <section id="forecast" className="scroll-mt-20">
            <ForecastTrajectoryChart hourly={snapshot.hourly} />
          </section>
        )}

        {/* Section 4: Gemini Urban Air Quality Advisor */}
        {snapshot && (
          <GeminiAdvisorPanel
            snapshot={snapshot}
            sensitivityProfile={sensitivityProfile}
            onChangeProfile={setSensitivityProfile}
          />
        )}
      </main>

      <footer className="mt-12 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-4 px-6 py-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <div>
            Atmos Urban · Live atmospheric data via Open-Meteo Air Quality &amp; Weather APIs · US EPA &amp; WHO 2021 Benchmarks
          </div>
          <button
            type="button"
            onClick={() => void loadTelemetry(location)}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-slate-900 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh Telemetry
          </button>
        </div>
      </footer>
    </div>
  );
}
