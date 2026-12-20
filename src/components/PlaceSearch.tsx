"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { Place } from "@/lib/types";
import { Card, Input } from "./ui";

type PlacesResponse = { source: "location" | "fallback"; places: Place[] };

/** Search box → pick a place (GET /api/places). Shows the picked place above the box. */
export function PlaceSearch({
  label,
  value,
  onPick,
  placeholder,
  changePlaceholder = "Search to change",
}: {
  label: string;
  value?: Place;
  onPick: (place: Place) => void;
  placeholder: string;
  changePlaceholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [source, setSource] = useState<PlacesResponse["source"] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    const t = setTimeout(async () => {
      abort.current?.abort();
      const ac = new AbortController();
      abort.current = ac;
      setSearching(true);
      setError(null);
      try {
        const body = await api<PlacesResponse>(`/api/places?q=${encodeURIComponent(q)}`, { signal: ac.signal });
        setResults(body.places);
        setSource(body.source);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError((e as Error).message);
      } finally {
        if (abort.current === ac) setSearching(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  function pick(place: Place) {
    onPick(place);
    setQuery("");
    setResults([]);
  }

  return (
    <div className="flex flex-col gap-space-xs">
      {value && (
        <Card className="p-space-sm text-sm">
          <span className="text-success">✓</span> {value.label}{" "}
          <span className="text-muted">
            ({value.lat.toFixed(4)}, {value.lng.toFixed(4)})
          </span>
        </Card>
      )}
      <Input
        label={label}
        placeholder={value ? changePlaceholder : placeholder}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {searching && <p className="text-sm text-muted">Searching…</p>}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {results.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-control bg-raised">
          {results.map((p) => (
            <li key={`${p.label}-${p.lat}-${p.lng}`}>
              <button type="button" className="min-h-11 w-full p-space-sm text-left" onClick={() => pick(p)}>
                {p.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      {!searching && !error && query.trim().length >= 2 && results.length === 0 && (
        <p className="text-sm text-muted">No places found.</p>
      )}
      {source && results.length > 0 && (
        <p className="text-xs text-muted">via {source === "location" ? "Amazon Location" : "offline Delhi list"}</p>
      )}
    </div>
  );
}
