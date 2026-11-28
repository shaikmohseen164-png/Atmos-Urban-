import type { CityLocation, HourlyDataPoint, PollutantSnapshot, SensitivityProfile } from '../types/airQuality';

export interface AqiBand {
  label: string;
  shortLabel: string;
  textClass: string;
  bgClass: string;
  borderClass: string;
  barColor: string;
  healthSummary: string;
}

export function getUsAqiBand(aqi: number): AqiBand {
  if (aqi <= 50) {
    return {
      label: 'Good',
      shortLabel: 'Good',
      textClass: 'text-emerald-700',
      bgClass: 'bg-emerald-50',
      borderClass: 'border-emerald-200',
      barColor: '#16A34A',
      healthSummary: 'Clean atmospheric dispersion with minimal population risk.',
    };
  }
  if (aqi <= 100) {
    return {
      label: 'Moderate',
      shortLabel: 'Moderate',
      textClass: 'text-amber-700',
      bgClass: 'bg-amber-50',
      borderClass: 'border-amber-200',
      barColor: '#D97706',
      healthSummary: 'Acceptable air quality; unusually sensitive individuals should monitor symptoms.',
    };
  }
  if (aqi <= 150) {
    return {
      label: 'Unhealthy for Sensitive Groups',
      shortLabel: 'Sensitive Caution',
      textClass: 'text-orange-700',
      bgClass: 'bg-orange-50',
      borderClass: 'border-orange-200',
      barColor: '#EA580C',
      healthSummary: 'Sensitive groups may experience respiratory irritation; reduce prolonged exertion.',
    };
  }
  if (aqi <= 200) {
    return {
      label: 'Unhealthy',
      shortLabel: 'Unhealthy',
      textClass: 'text-rose-700',
      bgClass: 'bg-rose-50',
      borderClass: 'border-rose-200',
      barColor: '#DC2626',
      healthSummary: 'Everyone may experience adverse respiratory effects; shift workouts indoors.',
    };
  }
  if (aqi <= 300) {
    return {
      label: 'Very Unhealthy',
      shortLabel: 'Very Unhealthy',
      textClass: 'text-purple-700',
      bgClass: 'bg-purple-50',
      borderClass: 'border-purple-200',
      barColor: '#9333EA',
      healthSummary: 'Health alert: avoid sustained outdoor exertion and run HEPA filtration indoors.',
    };
  }
  return {
    label: 'Hazardous',
    shortLabel: 'Hazardous',
    textClass: 'text-rose-900',
    bgClass: 'bg-rose-100',
    borderClass: 'border-rose-300',
    barColor: '#881337',
    healthSummary: 'Emergency conditions: remain indoors with sealed ventilation and air purification.',
  };
}

export interface PollutantDefinition {
  key: keyof PollutantSnapshot;
  code: string;
  name: string;
  unit: string;
  whoLimit: number;
  whoLabel: string;
  sourceNote: string;
}

export const POLLUTANT_DEFS: PollutantDefinition[] = [
  {
    key: 'pm2_5',
    code: 'PM2.5',
    name: 'Fine Particulate Matter',
    unit: 'µg/m³',
    whoLimit: 15,
    whoLabel: 'WHO 24h: 15 µg/m³',
    sourceNote: 'Combustion, vehicle exhaust, secondary aerosols',
  },
  {
    key: 'pm10',
    code: 'PM10',
    name: 'Coarse Particulate Matter',
    unit: 'µg/m³',
    whoLimit: 45,
    whoLabel: 'WHO 24h: 45 µg/m³',
    sourceNote: 'Road dust, construction, windblown mineral particles',
  },
  {
    key: 'nitrogen_dioxide',
    code: 'NO₂',
    name: 'Nitrogen Dioxide',
    unit: 'µg/m³',
    whoLimit: 25,
    whoLabel: 'WHO 24h: 25 µg/m³',
    sourceNote: 'Urban traffic corridors, diesel engines, gas combustion',
  },
  {
    key: 'ozone',
    code: 'O₃',
    name: 'Ground-Level Ozone',
    unit: 'µg/m³',
    whoLimit: 100,
    whoLabel: 'WHO 8h: 100 µg/m³',
    sourceNote: 'Photochemical reaction of NOx and VOCs under sunlight',
  },
  {
    key: 'sulphur_dioxide',
    code: 'SO₂',
    name: 'Sulfur Dioxide',
    unit: 'µg/m³',
    whoLimit: 40,
    whoLabel: 'WHO 24h: 40 µg/m³',
    sourceNote: 'Industrial boilers, marine fuels, power generation',
  },
  {
    key: 'carbon_monoxide',
    code: 'CO',
    name: 'Carbon Monoxide',
    unit: 'µg/m³',
    whoLimit: 4000,
    whoLabel: 'WHO 24h: 4000 µg/m³',
    sourceNote: 'Incomplete fuel combustion in congested roadways',
  },
];

export const PRESET_CITIES: CityLocation[] = [
  {
    name: 'San Francisco',
    admin1: 'California',
    country: 'United States',
    latitude: 37.7749,
    longitude: -122.4194,
    timezone: 'America/Los_Angeles',
  },
  {
    name: 'London',
    admin1: 'England',
    country: 'United Kingdom',
    latitude: 51.5072,
    longitude: -0.1276,
    timezone: 'Europe/London',
  },
  {
    name: 'Tokyo',
    admin1: 'Tokyo',
    country: 'Japan',
    latitude: 35.6762,
    longitude: 139.6503,
    timezone: 'Asia/Tokyo',
  },
  {
    name: 'New Delhi',
    admin1: 'Delhi',
    country: 'India',
    latitude: 28.6139,
    longitude: 77.209,
    timezone: 'Asia/Kolkata',
  },
  {
    name: 'São Paulo',
    admin1: 'São Paulo',
    country: 'Brazil',
    latitude: -23.5505,
    longitude: -46.6333,
    timezone: 'America/Sao_Paulo',
  },
  {
    name: 'Nairobi',
    admin1: 'Nairobi Area',
    country: 'Kenya',
    latitude: -1.2921,
    longitude: 36.8219,
    timezone: 'Africa/Nairobi',
  },
];

export const SENSITIVITY_PROFILES: Array<{
  id: SensitivityProfile;
  label: string;
  summary: string;
}> = [
  { id: 'general', label: 'General Resident', summary: 'Standard urban thresholds' },
  { id: 'respiratory', label: 'Asthma / Respiratory', summary: 'Strict PM2.5 & ozone sensitivity' },
  { id: 'athlete', label: 'Outdoor Runner', summary: 'High-ventilation exercise dosing' },
  { id: 'vulnerable', label: 'Children & Seniors', summary: 'Protective daily exposure limits' },
];

export function formatCompassDirection(degrees: number | null): string {
  if (degrees === null || !Number.isFinite(degrees)) return '—';
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const index = Math.round(((degrees % 360) / 45)) % 8;
  return `${dirs[index]} (${Math.round(degrees)}°)`;
}

export function formatLocalHour(isoTime: string): string {
  if (!isoTime || isoTime.length < 16) return isoTime;
  return isoTime.slice(11, 16);
}

export function computeCleanestWindow(hourly: HourlyDataPoint[]): {
  start: string;
  end: string;
  avgAqi: number;
} | null {
  const first24 = hourly.slice(0, 24).filter((h) => h.us_aqi !== null);
  if (first24.length < 3) return null;

  let bestAvg = Infinity;
  let bestIdx = 0;

  for (let i = 0; i <= first24.length - 3; i++) {
    const avg =
      ((first24[i].us_aqi ?? 0) +
        (first24[i + 1].us_aqi ?? 0) +
        (first24[i + 2].us_aqi ?? 0)) /
      3;
    if (avg < bestAvg) {
      bestAvg = avg;
      bestIdx = i;
    }
  }

  return {
    start: formatLocalHour(first24[bestIdx].time),
    end: formatLocalHour(first24[bestIdx + 2].time),
    avgAqi: Math.round(bestAvg),
  };
}
