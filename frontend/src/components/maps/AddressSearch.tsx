import {
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import {
  Search,
  MapPin,
  LoaderCircle,
  AlertCircle,
  ChevronRight,
} from 'lucide-react';

import {
  searchLocations,
} from '../../services/location.service';

import {
  getApiErrorMessage,
} from '../../utils/apiError';

import type {
  GeocodedLocation,
} from '../../types/location.types';

interface AddressSearchProps {
  label: string;

  token: string;

  onSelect: (
    location: GeocodedLocation,
  ) => void;

  disabled?: boolean;

  placeholder?: string;
}

export default function AddressSearch({
  label,
  token,
  onSelect,
  disabled = false,
  placeholder = 'Search a public location',
}: AddressSearchProps) {
  const inputId = useId();

  const [query, setQuery] = useState('');

  const [results, setResults] = useState<
    GeocodedLocation[]
  >([]);

  const [isLoading, setIsLoading] =
    useState(false);

  const [error, setError] = useState('');

  const [hasSearched, setHasSearched] =
    useState(false);

  const requestRef =
    useRef<AbortController | null>(null);

  // Cancel requests when the component
  // unmounts or authentication changes.
  useEffect(() => {
    return () => {
      requestRef.current?.abort();
      requestRef.current = null;
    };
  }, [token]);

  function handleQueryChange(value: string) {
    requestRef.current?.abort();
    requestRef.current = null;

    setQuery(value);
    setResults([]);
    setError('');
    setHasSearched(false);
    setIsLoading(false);
  }

  async function handleSearch() {
    if (disabled || isLoading) {
      return;
    }

    const normalizedQuery = query
      .trim()
      .replace(/\s+/g, ' ');

    setError('');
    setResults([]);
    setHasSearched(false);

    if (normalizedQuery.length < 3) {
      setError(
        'Enter at least 3 characters to search.',
      );

      return;
    }

    if (normalizedQuery.length > 200) {
      setError(
        'Search must not exceed 200 characters.',
      );

      return;
    }

    if (!token) {
      setError(
        'Please sign in to search locations.',
      );

      return;
    }

    requestRef.current?.abort();

    const controller = new AbortController();

    requestRef.current = controller;

    setIsLoading(true);

    try {
      const response = await searchLocations(
        normalizedQuery,
        token,
        controller.signal,
      );

      if (
        controller.signal.aborted ||
        requestRef.current !== controller
      ) {
        return;
      }

      setResults(response.data.locations);
      setHasSearched(true);

    } catch (requestError) {
      if (
        controller.signal.aborted ||
        requestRef.current !== controller
      ) {
        return;
      }

      setError(
        getApiErrorMessage(requestError),
      );

    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setIsLoading(false);
      }
    }
  }

  function handleSelect(
    location: GeocodedLocation,
  ) {
    if (disabled) {
      return;
    }

    onSelect(location);

    setQuery('');
    setResults([]);
    setError('');
    setHasSearched(false);
  }

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <label
        htmlFor={inputId}
        className="block text-sm font-medium text-heading"
      >
        {label}
      </label>

      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

          <input
            id={inputId}
            type="text"
            value={query}
            disabled={disabled}
            maxLength={200}
            autoComplete="off"
            placeholder={placeholder}
            onChange={(event) =>
              handleQueryChange(
                event.target.value,
              )
            }
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();

                void handleSearch();
              }
            }}
            className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-green-100 disabled:bg-slate-100"
          />
        </div>

        <button
          type="button"
          disabled={disabled || isLoading}
          onClick={() => void handleSearch()}
          className="flex shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLoading ? (
            <LoaderCircle className="h-4 w-4 animate-spin" />
          ) : (
            <Search className="h-4 w-4" />
          )}

          Search
        </button>
      </div>

      {isLoading && (
        <p
          role="status"
          className="text-sm text-muted"
        >
          Searching for locations...
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />

          <div>
            <p>{error}</p>

            <p className="mt-1 text-xs">
              You can enter an address manually
              or select a point on the map.
            </p>
          </div>
        </div>
      )}

      {hasSearched &&
        !isLoading &&
        results.length === 0 && (
          <p
            role="status"
            className="rounded-lg bg-slate-50 p-3 text-sm text-muted"
          >
            No matching locations found.
            Try another public landmark or
            select a point on the map.
          </p>
        )}

      {results.length > 0 && (
        <div className="space-y-2">
          <p
            aria-live="polite"
            className="text-xs font-medium text-muted"
          >
            {results.length} matching location(s)
          </p>

          <ul className="max-h-64 space-y-2 overflow-y-auto">
            {results.map((location, index) => (
              <li
                key={`${location.latitude}-${location.longitude}-${index}`}
              >
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    handleSelect(location)
                  }
                  className="flex w-full items-start gap-3 rounded-lg border border-slate-200 p-3 text-left transition-colors hover:border-primary hover:bg-green-50 disabled:opacity-50"
                >
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />

                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-medium text-heading">
                      {location.address}
                    </span>

                    <span className="mt-1 block text-xs text-muted">
                      {location.latitude.toFixed(6)},
                      {' '}
                      {location.longitude.toFixed(6)}
                    </span>
                  </span>

                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-xs leading-relaxed text-muted">
        Search using public landmarks, bus stops
        or junctions. Avoid entering private home
        addresses.
      </p>
    </div>
  );
}