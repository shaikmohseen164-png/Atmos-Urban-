import { useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw, Send } from 'lucide-react';
import type {
  AirQualitySnapshot,
  AssistantBriefing,
  ChatMessage,
  SensitivityProfile,
} from '../types/airQuality';
import { SENSITIVITY_PROFILES } from '../utils/aqi';

interface GeminiAdvisorPanelProps {
  snapshot: AirQualitySnapshot;
  sensitivityProfile: SensitivityProfile;
  onChangeProfile: (profile: SensitivityProfile) => void;
}

const STARTER_PROMPTS = [
  'When is the cleanest 2-hour window for an outdoor run today?',
  'Should I keep apartment windows open or closed tonight?',
  'What is driving the dominant pollutant in this city right now?',
  'Do commuters or children need extra protection today?',
];

export function GeminiAdvisorPanel({
  snapshot,
  sensitivityProfile,
  onChangeProfile,
}: GeminiAdvisorPanelProps) {
  const [briefing, setBriefing] = useState<AssistantBriefing | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const fetchBriefing = async (
    targetSnapshot: AirQualitySnapshot,
    profile: SensitivityProfile
  ) => {
    setBriefingLoading(true);
    setBriefingError(null);
    try {
      const res = await fetch('/api/assistant/briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          snapshot: targetSnapshot,
          sensitivityProfile: profile,
        }),
      });
      const data = (await res.json()) as { briefing?: AssistantBriefing; error?: string };
      if (!res.ok || !data.briefing) {
        throw new Error(data.error || 'Failed to generate AI exposure briefing.');
      }
      setBriefing(data.briefing);
    } catch (err: unknown) {
      setBriefingError(err instanceof Error ? err.message : 'Unable to reach AI advisor.');
    } finally {
      setBriefingLoading(false);
    }
  };

  useEffect(() => {
    setMessages([]);
    setChatError(null);
    void fetchBriefing(snapshot, sensitivityProfile);
  }, [snapshot.location.latitude, snapshot.location.longitude, snapshot.fetchedAt, sensitivityProfile]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, isStreaming]);

  const sendMessage = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || isStreaming) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    const assistantId = `assistant-${Date.now()}`;
    const nextHistory = [...messages, userMsg];

    setMessages([...nextHistory, { id: assistantId, role: 'assistant', content: '' }]);
    setInput('');
    setChatError(null);
    setIsStreaming(true);

    try {
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          snapshot,
          sensitivityProfile,
          messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      if (!res.ok) {
        const errPayload = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errPayload.error || `Advisor request failed (${res.status})`);
      }

      const reader = res.body?.getReader();
      if (!reader) {
        throw new Error('Streaming response unavailable.');
      }

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const payload = JSON.parse(line.slice(6)) as {
            delta?: string;
            done?: boolean;
            error?: string;
          };
          if (payload.error) {
            throw new Error(payload.error);
          }
          if (payload.delta) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: m.content + payload.delta } : m
              )
            );
          }
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to stream advisor reply.';
      setChatError(msg);
      setMessages((prev) => prev.filter((m) => m.id !== assistantId || m.content.length > 0));
    } finally {
      setIsStreaming(false);
    }
  };

  const getStatusStyle = (status: string) => {
    if (status === 'Recommended') {
      return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    }
    if (status === 'Avoid') {
      return 'text-rose-700 bg-rose-50 border-rose-200';
    }
    return 'text-amber-700 bg-amber-50 border-amber-200';
  };

  return (
    <section id="advisor" className="scroll-mt-20 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            Personal Air Quality &amp; Exposure Advisor
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Calibrated guidance generated from {snapshot.location.name}&rsquo;s live atmospheric telemetry and 24-hour dispersion model.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1" role="group" aria-label="Sensitivity profile">
          {SENSITIVITY_PROFILES.map((profile) => {
            const active = sensitivityProfile === profile.id;
            return (
              <button
                key={profile.id}
                type="button"
                onClick={() => onChangeProfile(profile.id)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {profile.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Structured Daily Briefing */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div>
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Daily Exposure Briefing</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Profile: {SENSITIVITY_PROFILES.find((p) => p.id === sensitivityProfile)?.label}
                </p>
              </div>
              <button
                type="button"
                disabled={briefingLoading}
                onClick={() => void fetchBriefing(snapshot, sensitivityProfile)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${briefingLoading ? 'animate-spin' : ''}`} />
                Refresh Briefing
              </button>
            </div>

            {briefingLoading && !briefing ? (
              <div className="space-y-4 py-6">
                <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" />
                <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
                <div className="grid grid-cols-2 gap-4 pt-2">
                  <div className="h-16 animate-pulse rounded-lg bg-slate-100" />
                  <div className="h-16 animate-pulse rounded-lg bg-slate-100" />
                </div>
                <div className="h-24 animate-pulse rounded-lg bg-slate-100" />
              </div>
            ) : briefingError ? (
              <div className="my-6 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
                <p className="font-medium">Unable to generate advisor briefing</p>
                <p className="mt-1 text-xs text-rose-700">{briefingError}</p>
              </div>
            ) : briefing ? (
              <div className={`space-y-5 pt-4 ${briefingLoading ? 'opacity-60 transition-opacity' : ''}`}>
                <div className="space-y-2">
                  <p className="text-sm leading-relaxed text-slate-800">{briefing.executiveSummary}</p>
                  <p className="text-xs leading-relaxed text-slate-500">
                    Atmospheric mechanism: {briefing.atmosphericDriver}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 border-y border-slate-100 py-4 sm:grid-cols-2">
                  <div>
                    <div className="text-xs font-medium text-slate-500">Cleanest Outdoor Window</div>
                    <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-emerald-700">
                      {briefing.bestOutdoorWindow}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500">Peak Pollutant Risk Window</div>
                    <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-amber-700">
                      {briefing.peakRiskWindow}
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Activity Guidance Matrix
                  </h4>
                  <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {briefing.activityRatings.map((item) => (
                      <div
                        key={item.activity}
                        className="flex flex-col justify-between rounded-lg border border-slate-200/80 bg-slate-50/50 p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900">{item.activity}</span>
                          <span
                            className={`whitespace-nowrap rounded border px-2 py-0.5 text-[11px] font-medium ${getStatusStyle(
                              item.status
                            )}`}
                          >
                            {item.status}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.note}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
                  <div>
                    <h4 className="text-xs font-semibold text-slate-900">Sensitive Groups Note</h4>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {briefing.sensitiveGroupsGuidance}
                    </p>
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-slate-900">Indoor &amp; Commute Actions</h4>
                    <ul className="mt-1 space-y-1 text-xs leading-relaxed text-slate-600">
                      {briefing.indoorAndCommuteActions.map((action, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="font-mono text-slate-400">0{idx + 1}.</span>
                          <span>{action}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {/* Right: Multi-Turn Streaming Advisor Chat */}
        <div className="flex h-[520px] flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Ask Atmos Urban</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Grounded in {snapshot.location.name} live sensors &amp; forecast
              </p>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                Clear
              </button>
            )}
          </div>

          <div className="my-3 flex-1 space-y-3 overflow-y-auto pr-1">
            {messages.length === 0 ? (
              <div className="space-y-3 py-2">
                <p className="text-xs leading-relaxed text-slate-600">
                  Ask about workout timing, commute route exposure, window ventilation, mask ratings, or why specific pollutants are rising today.
                </p>
                <div className="space-y-1.5">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="block w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-left text-xs text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100/80 focus-visible:outline-2 focus-visible:outline-blue-600"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-lg px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'ml-8 bg-slate-900 text-white'
                      : 'mr-4 border border-slate-200 bg-slate-50 text-slate-800 whitespace-pre-line'
                  }`}
                >
                  {msg.content || (
                    <span className="inline-flex items-center gap-1.5 text-slate-500">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Analyzing local forecast...
                    </span>
                  )}
                </div>
              ))
            )}
            {chatError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {chatError}
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="flex items-center gap-2 border-t border-slate-100 pt-3"
          >
            <label htmlFor="advisor-chat-input" className="sr-only">
              Ask a question about air quality in {snapshot.location.name}
            </label>
            <input
              id="advisor-chat-input"
              type="text"
              value={input}
              disabled={isStreaming}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask about ${snapshot.location.name} air quality...`}
              className="flex-1 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
            />
            <button
              type="submit"
              disabled={isStreaming || input.trim().length === 0}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              {isStreaming ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Send
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
