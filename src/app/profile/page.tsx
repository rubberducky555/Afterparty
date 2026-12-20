"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { PlaceSearch } from "@/components/PlaceSearch";
import { useShell } from "@/components/shell";
import { Avatar, Button, Card, Input, ShieldIcon, Switch } from "@/components/ui";
import { getMyProfile, saveMyProfile } from "@/lib/backend";
import { currentNext } from "@/lib/nav";
import { getTheme, setTheme, subscribeTheme } from "@/lib/theme";
import type { Profile } from "@/lib/types";

/** Twilio needs E.164: accept "98765 43210" / "+91 98765-43210", store "+919876543210". */
function normalizePhone(raw: string): string {
  const s = raw.replace(/[\s\-()]/g, "");
  if (/^\d{10}$/.test(s)) return `+91${s}`;
  if (/^0\d{10}$/.test(s)) return `+91${s.slice(1)}`;
  return s;
}
const isPhone = (s: string) => /^\+\d{8,15}$/.test(s);

export default function ProfilePage() {
  const router = useRouter();
  const { refresh: refreshShell } = useShell();
  const theme = useSyncExternalStore(subscribeTheme, getTheme, () => "dark" as const);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getMyProfile()
      .then(({ user, profile }) => {
        if (!user) {
          router.replace(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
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
            silentSosEnabled: false,
            wrappedOptIn: false,
          },
        );
        setLoading(false);
      })
      .catch((e: Error) => {
        setError(e.message);
        setLoading(false);
      });
  }, [router]);

  function update(patch: Partial<Profile>) {
    setProfile((p) => (p ? { ...p, ...patch } : p));
    setSaved(false);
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
      refreshShell(); // the SOS pill uses the Silent SOS and location switches
      // Came here from an invite or another page: go back there.
      const back = currentNext();
      if (back) setTimeout(() => router.push(back), 800);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <main className="p-space-md text-muted">Loading…</main>;
  if (!profile)
    return (
      <main className="p-space-md">
        <p className="text-danger">{error ?? "Couldn't load your profile."}</p>
      </main>
    );

  return (
    <main className="page-enter mx-auto w-full max-w-md p-space-md">
      <header className="flex items-center gap-space-md">
        <Avatar name={profile.name || profile.email} className="h-12 w-12 text-lg" />
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold">Profile setup</h1>
          <p className="truncate text-sm text-muted">{profile.email}</p>
        </div>
      </header>

      <form onSubmit={onSave} className="mt-space-md flex flex-col gap-space-md">
        <Card className="flex flex-col gap-space-sm">
          <h2 className="font-display font-semibold">About you</h2>
          <Input label="Name" value={profile.name} onChange={(e) => update({ name: e.target.value })} />
          <Input
            label="Phone"
            type="tel"
            inputMode="tel"
            placeholder="+91 98765 43210"
            value={profile.phone}
            onChange={(e) => update({ phone: e.target.value })}
          />
          <PlaceSearch
            label="Home"
            value={profile.home}
            onPick={(home) => update({ home })}
            placeholder="Search: Dwarka, Saket, Noida Sec 18…"
            changePlaceholder="Search to change your home"
          />
        </Card>

        <Card className="flex flex-col gap-space-sm">
          <h2 className="font-display font-semibold">Emergency contact</h2>
          <Input
            placeholder="Name (e.g. Mummy)"
            aria-label="Emergency contact name"
            value={profile.emergencyContact?.name ?? ""}
            onChange={(e) =>
              update({ emergencyContact: { name: e.target.value, phone: profile.emergencyContact?.phone ?? "" } })
            }
          />
          <Input
            type="tel"
            inputMode="tel"
            placeholder="Phone"
            aria-label="Emergency contact phone"
            value={profile.emergencyContact?.phone ?? ""}
            onChange={(e) =>
              update({ emergencyContact: { name: profile.emergencyContact?.name ?? "", phone: e.target.value } })
            }
          />
        </Card>

        <Card className="flex flex-col gap-space-xs">
          <h2 className="font-display font-semibold">Sharing</h2>
          <div className="divide-y divide-border">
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
              checked={Boolean(profile.silentSosEnabled)}
              onChange={(v) => update({ silentSosEnabled: v })}
              label="Silent SOS (hold 3 s)"
              hint="Off by default. When on, press and hold the SOS button for 3 seconds to silently text your buddy and emergency contact with your share link and start location sharing. Does not dial 112 and shows no alert on your screen or event feed."
            />
            <Switch
              checked={Boolean(profile.wrappedOptIn)}
              onChange={(v) => update({ wrappedOptIn: v })}
              label="Appear in Night Wrapped"
              hint="Off by default. When on, your first name, arrival time, and buddy pair can appear on the morning recap card. Off: you're counted in totals only."
            />
          </div>
        </Card>

        <Card className="flex flex-col gap-space-xs border-info/40 bg-info/10">
          <div className="flex items-center justify-between gap-space-sm">
            <h2 className="font-display font-semibold">Just for you</h2>
            <span className="inline-flex items-center gap-1 rounded-full border border-info/50 px-space-sm py-[3px] text-xs font-semibold text-info">
              <ShieldIcon className="h-3.5 w-3.5" />
              Private
            </span>
          </div>
          <Switch
            checked={profile.safetyMode}
            onChange={(v) => update({ safetyMode: v })}
            label={<b>Safety mode</b>}
            hint="Extra protection when I travel home: never alone, faster alerts, share my cab details. Private — never shown to your group."
          />
        </Card>

        <Card className="flex flex-col gap-space-xs">
          <h2 className="font-display font-semibold">Appearance</h2>
          <Switch
            checked={theme === "light"}
            onChange={(light) => setTheme(light ? "light" : "dark")}
            label="Light mode"
            hint="Changes right away and is remembered on this device."
          />
        </Card>

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        {saved && (
          <p role="status" className="font-semibold text-success">
            Saved ✓
          </p>
        )}

        <Button type="submit" block disabled={saving} className="py-space-md">
          {saving ? "Saving…" : "Save"}
        </Button>
        {saved && (
          <Link href="/" className="inline-flex min-h-11 items-center justify-center underline">
            Go to my groups →
          </Link>
        )}
      </form>
    </main>
  );
}
