"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { getMyProfile, saveMyProfile } from "@/lib/backend";
import type { Place, Profile } from "@/lib/types";

type PlacesResponse = { source: "location" | "fallback"; places: Place[] };

/** Twilio needs E.164: accept "98765 43210" / "+91 98765-43210", store "+919876543210". */
function normalizePhone(raw: string): string {
  const s = raw.replace(/[\s\-()]/g, "");
  if (/^\d{10}$/.test(s)) return `+91${s}`;
  if (/^0\d{10}$/.test(s)) return `+91${s.slice(1)}`;
  return s;
}
const isPhone = (s: string) => /^\+\d{8,15}$/.test(s);

function Switch({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <label className="flex items-start gap-3 py-2">
      <input
        type="checkbox"
        role="switch"
        className="mt-1 h-5 w-5 shrink-0"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="block">{label}</span>
        {hint && <span className="block text-sm text-gray-500">{hint}</span>}
      </span>
    </label>
  );
}

export default function ProfilePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // home search
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [source, setSource] = useState<PlacesResponse["source"] | null>(null);
  const [searching, setSearching] = useState(false);
  const searchAbort = useRef<AbortController | null>(null);

  useEffect(() => {
    getMyProfile()
      .then(({ user, profile }) => {
        if (!user) {
          router.replace("/login");
          return;
        }
        setProfile(
          profile ?? {
            userId: user.id,
            name: user.name,
            email: user.email,
            phone: "",
            consentLocation: false,
            consentEmergencySms: false,
            safetyMode: false,
          },
        );
        setLoading(false);
      })
      .catch((e: Error) => {
        setError(e.message);
        setLoading(false);
      });
  }, [router]);

  // Debounced place search.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    const t = setTimeout(async () => {
      searchAbort.current?.abort();
      const ac = new AbortController();
      searchAbort.current = ac;
      setSearching(true);
      try {
        const res = await fetch(`/api/places?q=${encodeURIComponent(q)}`, { signal: ac.signal });
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error?.message ?? `Search failed (${res.status})`);
        setResults((body as PlacesResponse).places);
        setSource((body as PlacesResponse).source);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError((e as Error).message);
      } finally {
        if (searchAbort.current === ac) setSearching(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  function update(patch: Partial<Profile>) {
    setProfile((p) => (p ? { ...p, ...patch } : p));
    setSaved(false);
  }

  function pickHome(place: Place) {
    update({ home: place });
    setQuery("");
    setResults([]);
  }

  async function onSave(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setError(null);
    setSaved(false);

    const phone = normalizePhone(profile.phone);
    const ec = profile.emergencyContact;
    const ecPhone = ec?.phone ? normalizePhone(ec.phone) : "";
    if (!profile.name.trim()) return setError("Add your name.");
    if (phone && !isPhone(phone)) return setError("Your phone number doesn't look right. Use +91 98765 43210.");
    if (!profile.home) return setError("Search for your home and pick it from the list.");
    if (ecPhone && !isPhone(ecPhone)) return setError("Emergency contact phone doesn't look right.");
    if (profile.consentEmergencySms && !ecPhone)
      return setError("Add an emergency contact phone to allow emergency SMS/calls.");

    const next: Profile = {
      ...profile,
      name: profile.name.trim(),
      phone,
      emergencyContact: ec?.name || ecPhone ? { name: ec?.name?.trim() ?? "", phone: ecPhone } : undefined,
    };
    setSaving(true);
    try {
      await saveMyProfile(next);
      setProfile(next);
      setSaved(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <main className="p-4">Loading…</main>;
  if (!profile)
    return (
      <main className="p-4">
        <p className="text-red-600">{error ?? "Couldn't load your profile."}</p>
      </main>
    );

  const input = "w-full rounded border p-2";

  return (
    <main className="mx-auto max-w-md p-4">
      <h1 className="text-xl font-semibold">Profile setup</h1>
      <p className="text-sm text-gray-500">{profile.email}</p>

      <form onSubmit={onSave} className="mt-4 flex flex-col gap-4">
        <label className="block">
          <span className="text-sm font-medium">Name</span>
          <input className={input} value={profile.name} onChange={(e) => update({ name: e.target.value })} />
        </label>

        <label className="block">
          <span className="text-sm font-medium">Phone</span>
          <input
            className={input}
            type="tel"
            inputMode="tel"
            placeholder="+91 98765 43210"
            value={profile.phone}
            onChange={(e) => update({ phone: e.target.value })}
          />
        </label>

        <div>
          <span className="text-sm font-medium">Home</span>
          {profile.home && (
            <p className="rounded border bg-gray-50 p-2 text-sm">
              ✓ {profile.home.label}{" "}
              <span className="text-gray-500">
                ({profile.home.lat.toFixed(4)}, {profile.home.lng.toFixed(4)})
              </span>
            </p>
          )}
          <input
            className={`${input} mt-1`}
            placeholder={profile.home ? "Search to change your home" : "Search: Dwarka, Saket, Noida Sec 18…"}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {searching && <p className="text-sm text-gray-500">Searching…</p>}
          {results.length > 0 && (
            <ul className="mt-1 divide-y rounded border">
              {results.map((p) => (
                <li key={`${p.label}-${p.lat}-${p.lng}`}>
                  <button type="button" className="w-full p-2 text-left" onClick={() => pickHome(p)}>
                    {p.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!searching && query.trim().length >= 2 && results.length === 0 && (
            <p className="text-sm text-gray-500">No places found.</p>
          )}
          {source && results.length > 0 && (
            <p className="text-xs text-gray-400">
              via {source === "location" ? "Amazon Location" : "offline Delhi list"}
            </p>
          )}
        </div>

        <fieldset className="rounded border p-3">
          <legend className="px-1 text-sm font-medium">Emergency contact</legend>
          <input
            className={input}
            placeholder="Name (e.g. Mummy)"
            value={profile.emergencyContact?.name ?? ""}
            onChange={(e) =>
              update({ emergencyContact: { name: e.target.value, phone: profile.emergencyContact?.phone ?? "" } })
            }
          />
          <input
            className={`${input} mt-2`}
            type="tel"
            inputMode="tel"
            placeholder="Phone"
            value={profile.emergencyContact?.phone ?? ""}
            onChange={(e) =>
              update({ emergencyContact: { name: profile.emergencyContact?.name ?? "", phone: e.target.value } })
            }
          />
        </fieldset>

        <div className="divide-y">
          <Switch
            checked={profile.consentLocation}
            onChange={(v) => update({ consentLocation: v })}
            label="Share live location with my group"
            hint="Only during the night, until you tap Reached."
          />
          <Switch
            checked={profile.consentEmergencySms}
            onChange={(v) => update({ consentEmergencySms: v })}
            label="Allow emergency SMS/call"
            hint="If you don't check in and don't respond, we text and call your emergency contact."
          />
          <Switch
            checked={profile.safetyMode}
            onChange={(v) => update({ safetyMode: v })}
            label={<b>Safety mode</b>}
            hint="Extra protection when I travel home: never alone, faster alerts, share my cab details. Private — never shown to your group."
          />
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}
        {saved && <p className="font-semibold text-green-700">Saved ✓</p>}

        <button type="submit" disabled={saving} className="rounded bg-black p-3 text-white disabled:opacity-50">
          {saving ? "Saving…" : "Save"}
        </button>
        {saved && (
          <Link href="/" className="text-center underline">
            Go to my groups →
          </Link>
        )}
      </form>
    </main>
  );
}
