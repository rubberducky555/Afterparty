"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Moon, Snowfall } from "@/components/FestiveEffects";
import { Button, Card, Input, PenguinMark, Tabs } from "@/components/ui";
import { backend, getMyProfile, needsProfileSetup } from "@/lib/backend";
import { afterAuthPath, currentNext } from "@/lib/nav";

type Mode = "signIn" | "signUp";

// Messages for the error codes in backend-auth-password.md.
function describe(error: { code?: string; status?: number; message?: string }): string {
  if (error.status === 0) return "Can't reach the server.";
  switch (error.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "Wrong email or password.";
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "This email already has an account. Sign in instead.";
    case "PASSWORD_TOO_SHORT":
      return "Password must be at least 8 characters.";
    case "over_request_rate_limit":
      return "Too many attempts. Try again in a minute.";
    default:
      return error.message ?? "Something went wrong.";
  }
}

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signIn");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signedInAs, setSignedInAs] = useState<string | null>(null);

  useEffect(() => {
    try {
      backend()
        .auth.getSession()
        .then(({ data }) => setSignedInAs(data?.session ? (data.session.user?.email ?? "") : null))
        .catch(() => setSignedInAs(null));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const client = backend();
      if (mode === "signUp") {
        const { data, error } = await client.auth.signUp.email({
          email,
          password,
          name: name || undefined,
        });
        if (error) return setError(describe(error));
        // Create the user's own profile row (RLS: insert own row only). Profile page fills the rest.
        if (data?.user) {
          const { error: profileError } = await client
            .from("profiles")
            .insert({ id: data.user.id, name: name || null, email });
          if (profileError) console.warn("profile insert failed", profileError);
        }
      } else {
        const { error } = await client.auth.signIn.email({ email, password });
        if (error) return setError(describe(error));
      }
      // No name or home yet → profile setup first; then ?next= (e.g. an invite) or home.
      const { profile } = await getMyProfile();
      router.push(afterAuthPath(needsProfileSetup(profile), currentNext()));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setError(null);
    try {
      const { error } = await backend().auth.signOut();
      // The SDK drops this device's session even when the request fails; only the server copy may remain.
      setSignedInAs(null);
      if (error) setError(`Signed out on this device, but the server didn't confirm it. ${describe(error)}`);
    } catch (e) {
      setError(`Couldn't confirm you're signed out. ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page-enter relative mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-space-md overflow-x-clip p-space-md">
      <Snowfall count={14} className="-z-10" />
      <Moon className="absolute right-space-md top-space-md" />

      <header className="flex flex-col items-center gap-space-sm text-center">
        <PenguinMark pose="wave" className="h-24 w-24" />
        <h1 className="font-display text-3xl font-bold">AfterParty</h1>
        <p className="text-muted">Every plan ends when the last friend gets home.</p>
      </header>

      {signedInAs !== null && (
        <Card className="text-sm">
          Signed in as <b>{signedInAs}</b>.{" "}
          <Button variant="ghost" className="p-0" onClick={signOut} disabled={busy}>
            Sign out
          </Button>
        </Card>
      )}

      <Tabs
        label="Sign in or sign up"
        items={[
          { value: "signIn", label: "Sign in" },
          { value: "signUp", label: "Sign up" },
        ]}
        value={mode}
        onChange={setMode}
      />

      <form onSubmit={onSubmit} className="flex flex-col gap-space-sm">
        {mode === "signUp" && (
          <Input label="Name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        )}
        <Input
          type="email"
          label="Email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Input
          type="password"
          label="Password"
          hint="8+ characters"
          autoComplete={mode === "signUp" ? "new-password" : "current-password"}
          minLength={8}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" block disabled={busy}>
          {busy ? "…" : mode === "signIn" ? "Sign in" : "Create account"}
        </Button>
      </form>

      <p className="text-center text-sm text-muted">AfterParty supports, never replaces, 112.</p>
    </main>
  );
}
