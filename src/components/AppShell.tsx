"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { backend, getMyProfile } from "@/lib/backend";
import { currentLiveGroups } from "@/lib/sos";
import { NightSky } from "./FestiveEffects";
import { ShellContext } from "./shell";
import { SosButton } from "./SosButton";
import { cn, PenguinMark, SparkleIcon, UserIcon } from "./ui";

/** Public pages. Every other route gets the top bar, so a new page has SOS by default. */
const PUBLIC_ROUTE = /^\/(login|s|w)(\/|$)/;
const REFRESH_MS = 60_000;
const SHADOW_AFTER_PX = 8;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (PUBLIC_ROUTE.test(pathname)) return children;
  return <SignedInShell pathname={pathname}>{children}</SignedInShell>;
}

type SosSetup = { liveGroupIds: string[]; silentSosEnabled: boolean; consentLocation: boolean };

function SignedInShell({ pathname, children }: { pathname: string; children: ReactNode }) {
  const [sos, setSos] = useState<SosSetup>({ liveGroupIds: [], silentSosEnabled: false, consentLocation: false });
  const [silentSharing, setSilentSharing] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const latest = useRef(0); // a slow, older response must not overwrite a newer one

  const refresh = useCallback(async () => {
    const request = ++latest.current;
    try {
      const { user, profile } = await getMyProfile();
      if (!user) return;
      const { data, error } = await backend()
        .from("groups")
        .select("id, night_start")
        .eq("status", "live")
        .order("night_start", { ascending: false, nullsFirst: false });
      if (error || request !== latest.current) return;
      setSos({
        liveGroupIds: currentLiveGroups((data ?? []) as { id: string; night_start: string | null }[], Date.now()).map(
          (g) => g.id,
        ),
        silentSosEnabled: Boolean(profile?.silentSosEnabled),
        consentLocation: Boolean(profile?.consentLocation),
      });
    } catch {
      /* keep what we have: without a live group the pill still dials 112 */
    }
  }, []);

  // A friend can start the night while this page is open, so check again now and then.
  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    (async () => {
      await refresh();
    })();
    const timer = setInterval(refreshIfVisible, REFRESH_MS);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [pathname, refresh]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > SHADOW_AFTER_PX);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Only a current live group is ever alerted: this page's group if it's one, else my latest one.
  const pageGroupId = /^\/g\/([^/]+)/.exec(pathname)?.[1];
  const sosGroupId = sos.liveGroupIds.find((id) => id === pageGroupId) ?? sos.liveGroupIds[0] ?? null;

  const shell = useMemo(() => ({ refresh, silentSharing }), [refresh, silentSharing]);

  const navLink = (href: string) =>
    cn(
      "flex h-11 min-w-11 items-center justify-center gap-space-sm rounded-full bg-raised text-sm font-medium md:px-space-md",
      pathname === href ? "text-text" : "text-muted hover:text-text",
    );

  return (
    <ShellContext.Provider value={shell}>
      <NightSky />
      <header
        className={cn(
          "sticky top-0 z-30 h-header bg-header pt-[env(safe-area-inset-top)] backdrop-blur-[14px]",
          scrolled && "shadow-bar",
        )}
      >
        <div className="relative mx-auto flex h-full max-w-md items-center gap-space-sm px-space-md md:max-w-[1400px] md:px-space-lg">
          <Link href="/" className="mr-auto flex min-h-11 items-center gap-space-sm font-display font-semibold">
            <PenguinMark />
            <span className="max-[359px]:sr-only">AfterParty</span>
            <span className="sr-only">, my groups</span>
          </Link>
          <SosButton
            compact
            groupId={sosGroupId}
            silentSosEnabled={sos.silentSosEnabled}
            consentLocation={sos.consentLocation}
            onSilentLocationStart={() => setSilentSharing(true)}
            onSilentLocationStop={() => setSilentSharing(false)}
          />
          <nav aria-label="Main" className="flex gap-space-sm">
            <Link
              href="/plan"
              aria-label="Planner"
              aria-current={pathname === "/plan" ? "page" : undefined}
              className={navLink("/plan")}
            >
              <SparkleIcon />
              <span className="hidden md:inline">Planner</span>
            </Link>
            <Link
              href="/profile"
              aria-label="Profile"
              aria-current={pathname === "/profile" ? "page" : undefined}
              className={navLink("/profile")}
            >
              <UserIcon />
              <span className="hidden md:inline">Profile</span>
            </Link>
          </nav>
        </div>
      </header>
      {children}
    </ShellContext.Provider>
  );
}
