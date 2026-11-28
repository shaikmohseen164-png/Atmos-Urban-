import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getDominantPollutant(pollutants: {
  pm2_5: number | null;
  pm10: number | null;
  nitrogen_dioxide: number | null;
  ozone: number | null;
  sulphur_dioxide: number | null;
  carbon_monoxide: number | null;
}): string {
  // Normalize against WHO 2021 short-term / 24h benchmark ratios to identify dominant driver
  const ratios: Array<{ label: string; ratio: number }> = [
    { label: 'PM2.5', ratio: (pollutants.pm2_5 ?? 0) / 15 },
    { label: 'PM10', ratio: (pollutants.pm10 ?? 0) / 45 },
    { label: 'NO₂', ratio: (pollutants.nitrogen_dioxide ?? 0) / 25 },
    { label: 'O₃', ratio: (pollutants.ozone ?? 0) / 100 },
    { label: 'SO₂', ratio: (pollutants.sulphur_dioxide ?? 0) / 40 },
    { label: 'CO', ratio: (pollutants.carbon_monoxide ?? 0) / 4000 },
  ];
  ratios.sort((a, b) => b.ratio - a.ratio);
  return ratios[0]?.ratio > 0 ? ratios[0].label : 'PM2.5';
}

function summarizeProfile(profile: string): string {
  switch (profile) {
    case 'respiratory':
      return 'Asthma or chronic respiratory sensitivity (lower threshold for fine particulates PM2.5, NO2, and ozone airway irritation).';
    case 'athlete':
      return 'High-ventilation outdoor athlete (running/cycling; significantly higher minute ventilation increases inhaled pollutant dose).';
    case 'vulnerable':
      return 'Children, older adults, or cardiovascular sensitivity (heightened susceptibility to sustained PM2.5 and traffic-corridor NO2).';
    default:
      return 'General healthy urban resident seeking practical commute, ventilation, and outdoor activity planning.';
  }
}

function formatTelemetryContext(snapshot: Record<string, any>, sensitivityProfile: string): string {
  const loc = snapshot.location ?? {};
  const cur = snapshot.current ?? {};
  const pol = cur.pollutants ?? {};
  const wx = snapshot.weather ?? {};
  const hourly: Array<Record<string, any>> = Array.isArray(snapshot.hourly) ? snapshot.hourly : [];

  const next24h = hourly.slice(0, 24).map((h) => ({
    time: String(h.time ?? '').slice(11, 16),
    us_aqi: h.us_aqi,
    pm2_5: h.pm2_5,
    o3: h.ozone,
    no2: h.nitrogen_dioxide,
    wind_kmh: h.wind_speed_10m,
    temp_c: h.temperature_2m,
  }));

  return JSON.stringify(
    {
      city: `${loc.name ?? 'Unknown'}${loc.admin1 ? `, ${loc.admin1}` : ''}, ${loc.country ?? ''}`,
      coordinates: { lat: loc.latitude, lon: loc.longitude, timezone: loc.timezone },
      userProfile: summarizeProfile(sensitivityProfile),
      currentConditions: {
        localTime: cur.time,
        us_aqi: cur.us_aqi,
        european_aqi: cur.european_aqi,
        dominantPollutant: cur.dominantPollutant,
        uv_index: cur.uv_index,
        pollutants_ug_m3: pol,
        weather: {
          temp_c: wx.temperature_2m,
          feels_like_c: wx.apparent_temperature,
          humidity_pct: wx.relative_humidity_2m,
          wind_kmh: wx.wind_speed_10m,
          wind_deg: wx.wind_direction_10m,
          pressure_hpa: wx.surface_pressure,
        },
      },
      next24HoursForecast: next24h,
    },
    null,
    2
  );
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // 1. Geocode urban city search via Open-Meteo Geocoding API
  app.get('/api/geocode', async (req: Request, res: Response) => {
    const q = String(req.query.q ?? '').trim();
    if (q.length < 2) {
      res.json({ results: [] });
      return;
    }
    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`;
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Geocoding service responded with status ${response.status}`);
      }
      const data = (await response.json()) as { results?: Array<Record<string, any>> };
      const results = (data.results ?? []).map((item) => ({
        id: Number(item.id),
        name: String(item.name),
        country: String(item.country ?? ''),
        admin1: item.admin1 ? String(item.admin1) : undefined,
        latitude: Number(item.latitude),
        longitude: Number(item.longitude),
        timezone: String(item.timezone ?? 'auto'),
        population: typeof item.population === 'number' ? item.population : undefined,
      }));
      res.json({ results });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Geocoding lookup failed';
      res.status(502).json({ error: message });
    }
  });

  // 2. Reverse geocode coordinates for browser geolocation
  app.get('/api/reverse-geocode', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      res.status(400).json({ error: 'Valid lat and lon query parameters are required.' });
      return;
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=10`;
      const response = await fetch(url, {
        headers: { 'User-Agent': 'AtmosUrbanAirQualityAssistant/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!response.ok) {
        throw new Error('Reverse geocode unavailable');
      }
      const data = (await response.json()) as {
        address?: {
          city?: string;
          town?: string;
          village?: string;
          county?: string;
          state?: string;
          country?: string;
        };
      };
      const addr = data.address ?? {};
      const cityName = addr.city || addr.town || addr.village || addr.county || 'Current Location';
      res.json({
        name: cityName,
        admin1: addr.state,
        country: addr.country ?? '',
      });
    } catch {
      res.json({
        name: `Coordinates (${lat.toFixed(2)}, ${lon.toFixed(2)})`,
        country: '',
      });
    }
  });

  // 3. Live Air Quality & Meteorology Telemetry via Open-Meteo
  app.get('/api/air-quality', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const name = String(req.query.name ?? 'Selected City').trim();
    const country = String(req.query.country ?? '').trim();
    const admin1 = req.query.admin1 ? String(req.query.admin1).trim() : undefined;

    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
      return;
    }

    try {
      const aqUrl =
        `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
        `&current=us_aqi,european_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,dust,uv_index` +
        `&hourly=pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,us_aqi,european_aqi` +
        `&timezone=auto&forecast_days=2`;

      const wxUrl =
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
        `&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,wind_direction_10m,surface_pressure` +
        `&hourly=temperature_2m,wind_speed_10m,wind_direction_10m` +
        `&timezone=auto&forecast_days=2`;

      const [aqRes, wxRes] = await Promise.all([fetch(aqUrl), fetch(wxUrl)]);
      if (!aqRes.ok) {
        throw new Error(`Air quality telemetry failed (${aqRes.status})`);
      }
      if (!wxRes.ok) {
        throw new Error(`Weather telemetry failed (${wxRes.status})`);
      }

      const aq = (await aqRes.json()) as Record<string, any>;
      const wx = (await wxRes.json()) as Record<string, any>;

      const curAq = aq.current ?? {};
      const curWx = wx.current ?? {};
      const aqHourly = aq.hourly ?? {};
      const wxHourly = wx.hourly ?? {};

      const pollutants = {
        pm2_5: curAq.pm2_5 ?? null,
        pm10: curAq.pm10 ?? null,
        nitrogen_dioxide: curAq.nitrogen_dioxide ?? null,
        ozone: curAq.ozone ?? null,
        sulphur_dioxide: curAq.sulphur_dioxide ?? null,
        carbon_monoxide: curAq.carbon_monoxide ?? null,
        dust: curAq.dust ?? null,
      };

      const times: string[] = Array.isArray(aqHourly.time) ? aqHourly.time : [];
      const currentTimePrefix = String(curAq.time ?? '').slice(0, 13);
      const startIndex = Math.max(
        0,
        times.findIndex((t) => String(t).slice(0, 13) >= currentTimePrefix)
      );

      const hourly = times.slice(startIndex, startIndex + 36).map((time, offset) => {
        const idx = startIndex + offset;
        return {
          time,
          us_aqi: aqHourly.us_aqi?.[idx] ?? null,
          european_aqi: aqHourly.european_aqi?.[idx] ?? null,
          pm2_5: aqHourly.pm2_5?.[idx] ?? null,
          pm10: aqHourly.pm10?.[idx] ?? null,
          nitrogen_dioxide: aqHourly.nitrogen_dioxide?.[idx] ?? null,
          ozone: aqHourly.ozone?.[idx] ?? null,
          sulphur_dioxide: aqHourly.sulphur_dioxide?.[idx] ?? null,
          carbon_monoxide: aqHourly.carbon_monoxide?.[idx] ?? null,
          temperature_2m: wxHourly.temperature_2m?.[idx] ?? null,
          wind_speed_10m: wxHourly.wind_speed_10m?.[idx] ?? null,
        };
      });

      res.json({
        location: {
          name,
          country,
          admin1,
          latitude: Number(aq.latitude ?? lat),
          longitude: Number(aq.longitude ?? lon),
          timezone: String(aq.timezone ?? 'UTC'),
        },
        fetchedAt: new Date().toISOString(),
        current: {
          time: String(curAq.time ?? new Date().toISOString()),
          us_aqi: Number(curAq.us_aqi ?? 0),
          european_aqi: Number(curAq.european_aqi ?? 0),
          uv_index: curAq.uv_index ?? null,
          pollutants,
          dominantPollutant: getDominantPollutant(pollutants),
        },
        weather: {
          temperature_2m: curWx.temperature_2m ?? null,
          relative_humidity_2m: curWx.relative_humidity_2m ?? null,
          apparent_temperature: curWx.apparent_temperature ?? null,
          wind_speed_10m: curWx.wind_speed_10m ?? null,
          wind_direction_10m: curWx.wind_direction_10m ?? null,
          surface_pressure: curWx.surface_pressure ?? null,
        },
        hourly,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unable to fetch urban air quality telemetry';
      res.status(502).json({ error: message });
    }
  });

  // 4. Gemini Structured Urban Air Quality Exposure Briefing
  app.post('/api/assistant/briefing', async (req: Request, res: Response) => {
    const { snapshot, sensitivityProfile } = req.body ?? {};
    if (!snapshot || !snapshot.current || !snapshot.location) {
      res.status(400).json({ error: 'Valid air quality snapshot payload is required.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const context = formatTelemetryContext(snapshot, String(sensitivityProfile ?? 'general'));

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analyze this live urban air quality telemetry and 24-hour forecast, then generate a calibrated exposure and daily action briefing:\n\n${context}`,
        config: {
          systemInstruction:
            'You are an atmospheric health and urban air quality advisor. Base every claim strictly on the supplied telemetry and forecast timestamps. Keep guidance concrete, practical, and scientifically accurate without alarmism. Never invent sensor readings not present in the payload.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: {
                type: Type.STRING,
                description: 'Two concise sentences summarizing current urban air quality and what it means for the selected profile.',
              },
              atmosphericDriver: {
                type: Type.STRING,
                description: 'One sentence explaining the meteorological and pollutant mechanism (e.g., wind dispersion, traffic NO2, or afternoon ozone photochemistry).',
              },
              bestOutdoorWindow: {
                type: Type.STRING,
                description: 'Exact local time window from the 24-hour forecast with lowest AQI/particulate load (e.g., "06:00–09:00 (AQI 38–42)").',
              },
              peakRiskWindow: {
                type: Type.STRING,
                description: 'Exact local time window with highest forecast AQI or ozone/PM2.5 peak (e.g., "15:00–18:00 (AQI 94)").',
              },
              sensitiveGroupsGuidance: {
                type: Type.STRING,
                description: 'Targeted protective guidance for sensitive individuals and the selected user profile.',
              },
              indoorAndCommuteActions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Three concrete actions covering ventilation timing, indoor filtration, or commute choices.',
              },
              activityRatings: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    activity: { type: Type.STRING },
                    status: { type: Type.STRING, description: 'Must be exactly one of: Recommended, Caution, Avoid' },
                    note: { type: Type.STRING },
                  },
                  required: ['activity', 'status', 'note'],
                },
                description: 'Exactly 4 activity ratings: Running & Cycling, Window Ventilation, Outdoor Dining, School & Playground.',
              },
            },
            required: [
              'executiveSummary',
              'atmosphericDriver',
              'bestOutdoorWindow',
              'peakRiskWindow',
              'sensitiveGroupsGuidance',
              'indoorAndCommuteActions',
              'activityRatings',
            ],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw);
      res.json({ briefing: parsed });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to generate AI exposure briefing';
      res.status(500).json({ error: message });
    }
  });

  // 5. Gemini Streaming Multi-Turn Urban Air Quality Advisor Chat (SSE)
  app.post('/api/assistant/chat', async (req: Request, res: Response) => {
    const { snapshot, sensitivityProfile, messages } = req.body ?? {};
    if (!snapshot || !Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'Snapshot and conversation messages are required.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    try {
      const ai = getGeminiClient();
      const context = formatTelemetryContext(snapshot, String(sensitivityProfile ?? 'general'));

      const conversationTranscript = messages
        .slice(-10)
        .map((m: { role: string; content: string }) => `${m.role === 'user' ? 'User' : 'Advisor'}: ${m.content}`)
        .join('\n\n');

      const stream = await ai.models.generateContentStream({
        model: 'gemini-4-hydrogen',
        contents: `Live Urban Telemetry Context:\n${context}\n\nConversation:\n${conversationTranscript}\n\nProvide a clear, practical response to the user's latest question.`,
        config: {
          systemInstruction:
            'You are Atmos Urban, an empirical urban air quality assistant. Answer questions about outdoor exercise, commute timing, window ventilation, mask selection (e.g., N95/FFP2 when PM2.5 warrants it), HEPA filtration, and pollutant behavior using ONLY the live telemetry and 24-hour forecast provided. Keep responses concise (2–4 short paragraphs or crisp bullets), cite exact numbers and local hours from the data, and tailor advice to the user profile.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      for await (const chunk of stream) {
        if (chunk.text) {
          res.write(`data: ${JSON.stringify({ delta: chunk.text })}\n\n`);
        }
      }
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Assistant stream failed';
      res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
      res.end();
    }
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Atmos Urban server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
