import { useEffect, useRef, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import type { CityLocation, GeocodeResult } from '../types/airQuality';
import { PRESET_CITIES } from '../utils/aqi';

interface CitySearchBarProps {
  activeLocation: CityLocation;
  onSelectLocation: (loc: CityLocation) => void;
  isLoading: boolean;
}

export function CitySearchBar({ activeLocation, onSelectLocation, isLoading }: CitySearchBarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearchError(null);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error('Unable to search cities right now');
        }
        const data = (await res.json()) as { results?: GeocodeResult[] };
        setResults(data.results ?? []);
        setIsOpen(true);
      } catch (err: unknown) {
        if ((err as Error).name !== 'AbortError') {
          setSearchError(err instanceof Error ? err.message : 'Search failed');
          setResults([]);
        }
      } finally {
        setIsSearching(false);
      }
    }, 260);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handlePickResult = (item: GeocodeResult) => {
    onSelectLocation({
      name: item.name,
      admin1: item.admin1,
      country: item.country,
      latitude: item.latitude,
      longitude: item.longitude,
      timezone: item.timezone,
    });
    setQuery('');
    setResults([]);
    setIsOpen(false);
  };

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div ref={containerRef} className="relative w-full lg:max-w-md">
        <label htmlFor="city-search-input" className="sr-only">
          Search any city worldwide
        </label>
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" aria-hidden="true" />
          <input
            id="city-search-input"
            type="text"
            value={query}
            onFocus={() => {
              if (results.length > 0 || searchError) setIsOpen(true);
            }}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any city (e.g. Paris, Seoul, Chicago, Cairo)"
            className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          />
          {isSearching ? (
            <Loader2 className="absolute right-3 h-4 w-4 animate-spin text-slate-400" aria-label="Searching cities" />
          ) : query.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                setIsOpen(false);
              }}
              aria-label="Clear search"
              className="absolute right-2.5 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        {isOpen && (query.trim().length >= 2 || searchError) && (
          <div className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
            {searchError ? (
              <div className="px-4 py-3 text-xs text-rose-600">{searchError}</div>
            ) : results.length === 0 && !isSearching ? (
              <div className="px-4 py-3 text-xs text-slate-500">
                No matching cities found for &ldquo;{query.trim()}&rdquo;.
              </div>
            ) : (
              <ul role="listbox" className="divide-y divide-slate-100">
                {results.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handlePickResult(item)}
                      className="flex w-full items-center justify-between gap-4 px-4 py-2.5 text-left transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-slate-900">{item.name}</div>
                        <div className="truncate text-xs text-slate-500">
                          {[item.admin1, item.country].filter(Boolean).join(', ')}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-xs tabular-nums text-slate-400">
                        {item.latitude.toFixed(2)}, {item.longitude.toFixed(2)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick city presets">
        {PRESET_CITIES.map((city) => {
          const isActive =
            city.name === activeLocation.name &&
            Math.abs(city.latitude - activeLocation.latitude) < 0.05;
          return (
            <button
              key={city.name}
              type="button"
              disabled={isLoading}
              onClick={() => onSelectLocation(city)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                isActive
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
              }`}
            >
              {city.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
