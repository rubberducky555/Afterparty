"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { backend, getMyProfile, needsProfileSetup } from "@/lib/backend";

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
      // No name or home yet → profile setup; otherwise home.
      const { profile } = await getMyProfile();
      router.push(needsProfileSetup(profile) ? "/profile" : "/");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await backend().auth.signOut();
    setSignedInAs(null);
  }

  return (
    <main className="p-4 max-w-sm mx-auto">
      <h1 className="text-xl font-semibold">Login</h1>

      {signedInAs !== null && (
        <div className="mt-4 rounded border p-3 text-sm">
          Signed in as <b>{signedInAs}</b>.{" "}
          <button type="button" className="underline" onClick={signOut}>
            Sign out
          </button>
        </div>
      )}

      <div className="mt-4 flex border-b">
        {(["signIn", "signUp"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`flex-1 py-2 ${mode === m ? "border-b-2 border-black font-semibold" : "text-gray-500"}`}
          >
            {m === "signIn" ? "Sign in" : "Sign up"}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-3">
        {mode === "signUp" && (
          <input
            className="rounded border p-2"
            placeholder="Name"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
        <input
          className="rounded border p-2"
          type="email"
          placeholder="Email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          className="rounded border p-2"
          type="password"
          placeholder="Password (8+ characters)"
          autoComplete={mode === "signUp" ? "new-password" : "current-password"}
          minLength={8}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={busy} className="rounded bg-black p-2 text-white disabled:opacity-50">
          {busy ? "…" : mode === "signIn" ? "Sign in" : "Create account"}
        </button>
      </form>
    </main>
  );
}
