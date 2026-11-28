import { useState } from 'react';
import type { PollutantSnapshot } from '../types/airQuality';
import { POLLUTANT_DEFS } from '../utils/aqi';

interface PollutantRadarChartProps {
  pollutants: PollutantSnapshot;
}

export function PollutantRadarChart({ pollutants }: PollutantRadarChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const size = 280;
  const center = size / 2;
  const radius = 92;
  const axes = POLLUTANT_DEFS;
  const rings = [0.5, 1.0, 1.5, 2.0]; // 1.0 = 100% of WHO 2021 guideline

  const points = axes.map((def, idx) => {
    const angle = (Math.PI * 2 * idx) / axes.length - Math.PI / 2;
    const rawValue = pollutants[def.key] ?? 0;
    const ratio = rawValue / def.whoLimit;
    const clamped = Math.min(2.0, Math.max(0.06, ratio));
    const r = (clamped / 2.0) * radius;
    const x = center + r * Math.cos(angle);
    const y = center + r * Math.sin(angle);
    const labelR = radius + 24;
    const lx = center + labelR * Math.cos(angle);
    const ly = center + labelR * Math.sin(angle);
    return {
      def,
      rawValue,
      ratio,
      x,
      y,
      lx,
      ly,
      angle,
    };
  });

  const polygonPoints = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const activeAxis = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Pollutant Load vs. WHO Benchmark</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Inner dashed ring marks 100% of WHO 2021 guideline limit; outer ring marks 200%.
          </p>
        </div>
      </div>

      <div className="my-4 flex items-center justify-center">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="h-64 w-64 select-none overflow-visible"
          role="img"
          aria-label="Radar chart comparing six urban pollutants against WHO 2021 thresholds"
        >
          {rings.map((ring) => {
            const ringR = (ring / 2.0) * radius;
            const ringPts = axes
              .map((_, idx) => {
                const angle = (Math.PI * 2 * idx) / axes.length - Math.PI / 2;
                return `${(center + ringR * Math.cos(angle)).toFixed(1)},${(center + ringR * Math.sin(angle)).toFixed(1)}`;
              })
              .join(' ');
            const isWhoRing = ring === 1.0;
            return (
              <polygon
                key={ring}
                points={ringPts}
                fill="none"
                stroke={isWhoRing ? '#94A3B8' : '#E2E8F0'}
                strokeWidth={isWhoRing ? 1.25 : 1}
                strokeDasharray={isWhoRing ? '4 3' : undefined}
              />
            );
          })}

          {points.map((p) => {
            const endX = center + radius * Math.cos(p.angle);
            const endY = center + radius * Math.sin(p.angle);
            return (
              <line
                key={p.def.key}
                x1={center}
                y1={center}
                x2={endX}
                y2={endY}
                stroke="#E2E8F0"
                strokeWidth={1}
              />
            );
          })}

          <polygon
            points={polygonPoints}
            fill="rgba(37, 99, 235, 0.14)"
            stroke="#2563EB"
            strokeWidth={2}
            strokeLinejoin="round"
          />

          {points.map((p, idx) => {
            const isHovered = hoveredIdx === idx;
            return (
              <g
                key={p.def.key}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isHovered ? 5 : 3.5}
                  fill={p.ratio > 1 ? '#D97706' : '#2563EB'}
                  stroke="#FFFFFF"
                  strokeWidth={1.5}
                />
                <text
                  x={p.lx}
                  y={p.ly}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className={`font-mono text-[11px] font-semibold ${
                    isHovered ? 'fill-blue-700' : 'fill-slate-600'
                  }`}
                >
                  {p.def.code}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="border-t border-slate-100 pt-3">
        {activeAxis ? (
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-medium text-slate-900">
              {activeAxis.def.code} · {activeAxis.def.name}
            </span>
            <span className="font-mono tabular-nums text-slate-700">
              {activeAxis.rawValue.toFixed(1)} {activeAxis.def.unit} ({Math.round(activeAxis.ratio * 100)}% WHO)
            </span>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
            <span>Hover any axis node to inspect WHO guideline ratio</span>
            <span className="font-mono tabular-nums text-slate-600">WHO 2021 Ref</span>
          </div>
        )}
      </div>
    </div>
  );
}
