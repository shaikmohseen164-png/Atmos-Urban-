export type SensitivityProfile = 'general' | 'respiratory' | 'athlete' | 'vulnerable';

export interface CityLocation {
  name: string;
  country: string;
  admin1?: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface PollutantSnapshot {
  pm2_5: number | null;
  pm10: number | null;
  nitrogen_dioxide: number | null;
  ozone: number | null;
  sulphur_dioxide: number | null;
  carbon_monoxide: number | null;
  dust: number | null;
}

export interface WeatherSnapshot {
  temperature_2m: number | null;
  relative_humidity_2m: number | null;
  apparent_temperature: number | null;
  wind_speed_10m: number | null;
  wind_direction_10m: number | null;
  surface_pressure: number | null;
}

export interface HourlyDataPoint {
  time: string;
  us_aqi: number | null;
  european_aqi: number | null;
  pm2_5: number | null;
  pm10: number | null;
  nitrogen_dioxide: number | null;
  ozone: number | null;
  sulphur_dioxide: number | null;
  carbon_monoxide: number | null;
  temperature_2m: number | null;
  wind_speed_10m: number | null;
}

export interface AirQualitySnapshot {
  location: CityLocation;
  fetchedAt: string;
  current: {
    time: string;
    us_aqi: number;
    european_aqi: number;
    uv_index: number | null;
    pollutants: PollutantSnapshot;
    dominantPollutant: string;
  };
  weather: WeatherSnapshot;
  hourly: HourlyDataPoint[];
}

export interface ActivityRating {
  activity: string;
  status: 'Recommended' | 'Caution' | 'Avoid';
  note: string;
}

export interface AssistantBriefing {
  executiveSummary: string;
  atmosphericDriver: string;
  bestOutdoorWindow: string;
  peakRiskWindow: string;
  sensitiveGroupsGuidance: string;
  indoorAndCommuteActions: string[];
  activityRatings: ActivityRating[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export interface GeocodeResult {
  id: number;
  name: string;
  country: string;
  admin1?: string;
  latitude: number;
  longitude: number;
  timezone: string;
  population?: number;
}
