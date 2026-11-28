import { useState } from 'react';
import type { HourlyDataPoint } from '../types/airQuality';
import { formatLocalHour, getUsAqiBand } from '../utils/aqi';

interface ForecastTrajectoryChartProps {
  hourly: HourlyDataPoint[];
}

type OverlayMetric = 'pm2_5' | 'ozone' | 'nitrogen_dioxide';

const OVERLAY_META: Record<OverlayMetric, { label: string; unit: string; color: string }> = {
  pm2_5: { label: 'PM2.5', unit: 'µg/m³', color: '#0891B2' },
  ozone: { label: 'Ozone (O₃)', unit: 'µg/m³', color: '#D97706' },
  nitrogen_dioxide: { label: 'NO₂', unit: 'µg/m³', color: '#7C3AED' },
};

export function ForecastTrajectoryChart({ hourly }: ForecastTrajectoryChartProps) {
  const [overlay, setOverlay] = useState<OverlayMetric>('pm2_5');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const series = hourly.slice(0, 24);
  if (series.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        Hourly dispersion forecast is unavailable for this location.
      </div>
    );
  }

  const width = 760;
  const height = 240;
  const padLeft = 44;
  const padRight = 44;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const aqiValues = series.map((d) => d.us_aqi ?? 0);
  const maxAqi = Math.max(100, Math.ceil(Math.max(...aqiValues) / 25) * 25);

  const overlayValues = series.map((d) => d[overlay] ?? 0);
  const maxOverlay = Math.max(30, Math.ceil(Math.max(...overlayValues) / 10) * 10);

  const xForIndex = (i: number) =>
    padLeft + (series.length <= 1 ? 0 : (i / (series.length - 1)) * plotW);
  const yForAqi = (val: number) => padTop + plotH - (val / maxAqi) * plotH;
  const yForOverlay = (val: number) => padTop + plotH - (val / maxOverlay) * plotH;

  const aqiPath = series
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xForIndex(i).toFixed(1)} ${yForAqi(d.us_aqi ?? 0).toFixed(1)}`)
    .join(' ');

  const areaPath =
    `${aqiPath} L ${xForIndex(series.length - 1).toFixed(1)} ${(padTop + plotH).toFixed(1)} ` +
    `L ${xForIndex(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

  const overlayPath = series
    .map(
      (d, i) =>
        `${i === 0 ? 'M' : 'L'} ${xForIndex(i).toFixed(1)} ${yForOverlay(d[overlay] ?? 0).toFixed(1)}`
    )
    .join(' ');

  const activeIdx = hoverIdx !== null ? hoverIdx : 0;
  const activePoint = series[activeIdx];
  const activeBand = getUsAqiBand(activePoint.us_aqi ?? 0);
  const overlayInfo = OVERLAY_META[overlay];

  return (
    <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">24-Hour Air Quality &amp; Pollutant Trajectory</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Solid line: US AQI · Dashed line: {overlayInfo.label} ({overlayInfo.unit})
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1" role="group" aria-label="Secondary pollutant overlay">
          {(['pm2_5', 'ozone', 'nitrogen_dioxide'] as OverlayMetric[]).map((metric) => (
            <button
              key={metric}
              type="button"
              onClick={() => setOverlay(metric)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                overlay === metric
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {OVERLAY_META[metric].label}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Crosshair Telemetry Bar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-100 bg-slate-50/80 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="font-mono font-semibold tabular-nums text-slate-900">
            {formatLocalHour(activePoint.time)} Local
          </span>
          <span className="font-mono tabular-nums text-slate-700">
            US AQI <strong className="text-slate-900">{activePoint.us_aqi ?? '—'}</strong> ({activeBand.shortLabel})
          </span>
          <span className="font-mono tabular-nums text-slate-700">
            {overlayInfo.label}{' '}
            <strong className="text-slate-900">
              {activePoint[overlay] !== null ? activePoint[overlay]!.toFixed(1) : '—'}
            </strong>{' '}
            {overlayInfo.unit}
          </span>
        </div>
        <div className="flex items-center gap-4 font-mono tabular-nums text-slate-500">
          <span>Wind {activePoint.wind_speed_10m !== null ? `${activePoint.wind_speed_10m.toFixed(1)} km/h` : '—'}</span>
          <span>Temp {activePoint.temperature_2m !== null ? `${activePoint.temperature_2m.toFixed(1)}°C` : '—'}</span>
        </div>
      </div>

      {/* Dual-Curve SVG Chart */}
      <div className="mt-3 w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-56 w-full min-w-[540px] cursor-crosshair select-none"
          role="img"
          aria-label="24-hour US AQI and pollutant forecast curve"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id="aqiAreaGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563EB" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#2563EB" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padTop + plotH * (1 - t);
            const aqiTick = Math.round(maxAqi * t);
            const overlayTick = Math.round(maxOverlay * t);
            return (
              <g key={t}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + plotW}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 8}
                  y={y}
                  textAnchor="end"
                  dominantBaseline="central"
                  className="fill-slate-400 font-mono text-[10px] tabular-nums"
                >
                  {aqiTick}
                </text>
                <text
                  x={padLeft + plotW + 8}
                  y={y}
                  textAnchor="start"
                  dominantBaseline="central"
                  className="fill-slate-400 font-mono text-[10px] tabular-nums"
                >
                  {overlayTick}
                </text>
              </g>
            );
          })}

          <path d={areaPath} fill="url(#aqiAreaGradient)" />
          <path d={aqiPath} fill="none" stroke="#2563EB" strokeWidth={2.25} strokeLinejoin="round" />
          <path
            d={overlayPath}
            fill="none"
            stroke={overlayInfo.color}
            strokeWidth={1.75}
            strokeDasharray="5 4"
            strokeLinejoin="round"
          />

          {/* Crosshair guide */}
          <line
            x1={xForIndex(activeIdx)}
            y1={padTop}
            x2={xForIndex(activeIdx)}
            y2={padTop + plotH}
            stroke="#94A3B8"
            strokeWidth={1}
            strokeDasharray="3 3"
          />
          <circle
            cx={xForIndex(activeIdx)}
            cy={yForAqi(activePoint.us_aqi ?? 0)}
            r={4.5}
            fill="#2563EB"
            stroke="#FFFFFF"
            strokeWidth={2}
          />
          <circle
            cx={xForIndex(activeIdx)}
            cy={yForOverlay(activePoint[overlay] ?? 0)}
            r={4}
            fill={overlayInfo.color}
            stroke="#FFFFFF"
            strokeWidth={1.5}
          />

          {/* X-axis timestamps */}
          {series.map((d, i) => {
            if (i % 4 !== 0 && i !== series.length - 1) return null;
            return (
              <text
                key={d.time}
                x={xForIndex(i)}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-400 font-mono text-[10px] tabular-nums"
              >
                {formatLocalHour(d.time)}
              </text>
            );
          })}

          {/* Hover hit columns */}
          {series.map((d, i) => {
            const colW = plotW / series.length;
            return (
              <rect
                key={d.time}
                x={xForIndex(i) - colW / 2}
                y={padTop}
                width={colW}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
              />
            );
          })}
        </svg>
      </div>

      {/* 24-Hour Exposure Heatmap Strip */}
      <div className="mt-3 border-t border-slate-100 pt-3">
        <div className="mb-1.5 flex items-center justify-between text-xs text-slate-500">
          <span>24-Hour Exposure Band Timeline</span>
          <span className="font-mono text-[11px] text-slate-400">Hover blocks to scrub</span>
        </div>
        <div className="grid grid-cols-12 gap-1 sm:grid-cols-24">
          {series.map((d, i) => {
            const band = getUsAqiBand(d.us_aqi ?? 0);
            const isSelected = i === activeIdx;
            return (
              <button
                key={d.time}
                type="button"
                onMouseEnter={() => setHoverIdx(i)}
                onFocus={() => setHoverIdx(i)}
                onClick={() => setHoverIdx(i)}
                title={`${formatLocalHour(d.time)} — AQI ${d.us_aqi ?? '—'} (${band.shortLabel})`}
                className={`group flex flex-col items-center rounded py-1 transition-transform focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  isSelected ? 'ring-1 ring-slate-900' : ''
                }`}
              >
                <span
                  className="h-3 w-full rounded-xs"
                  style={{ backgroundColor: band.barColor }}
                />
                <span className="mt-1 font-mono text-[9px] tabular-nums text-slate-400">
                  {formatLocalHour(d.time).slice(0, 2)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
