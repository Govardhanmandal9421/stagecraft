import { useState, type FormEvent } from "react";
import { Lock, Mail, Sparkles, Ticket, UserCheck, UserPlus } from "lucide-react";
import { authApi } from "../api/client";
import type { AuthResponse } from "../types/api";

interface AuthViewProps {
  onAuthenticated: (auth: AuthResponse) => void;
}

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response =
        mode === "login"
          ? await authApi.login({ email, password })
          : await authApi.register({ name, email, password });
      onAuthenticated(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemoCredentials(role: "user" | "admin") {
    setMode("login");
    setError(null);
    if (role === "admin") {
      setEmail("admin@stagecraft.dev");
      setPassword("Admin@123!");
    } else {
      setEmail("govardhan@stagecraft.dev");
      setPassword("User@123!");
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-stone-100 via-canvas to-rose-50/40 px-4 py-10">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-xl lg:grid-cols-12">
        <section className="flex flex-col justify-between bg-slate-950 p-8 text-white sm:p-10 lg:col-span-6">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-rose-200">
              <Sparkles className="h-3.5 w-3.5" />
              TDD Kata • Atomic Seat Inventory
            </div>

            <div className="mt-6 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-orange-500 shadow-lg">
                <Ticket className="h-6 w-6 text-white" />
              </div>
              <div>
                <h1 className="font-display text-3xl font-bold tracking-tight">StageCraft</h1>
                <p className="text-sm text-slate-300">Live Event Booking &amp; Demand Studio</p>
              </div>
            </div>

            <p className="mt-6 text-sm leading-relaxed text-slate-300">
              Discover concerts, engineering summits, workshops, and theatre shows with real-time
              seat locking, natural-language query search, and digital QR passes.
            </p>
          </div>

          <div className="mt-8 space-y-3 rounded-2xl border border-white/10 bg-white/5 p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Quick Demo Access
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => fillDemoCredentials("user")}
                className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                <UserCheck className="h-4 w-4 text-emerald-400" />
                Fill Demo Attendee
              </button>
              <button
                type="button"
                onClick={() => fillDemoCredentials("admin")}
                className="flex items-center justify-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/20 px-3 py-2.5 text-xs font-semibold text-rose-100 transition hover:bg-rose-500/30"
              >
                <Lock className="h-4 w-4 text-rose-300" />
                Fill Demo Admin
              </button>
            </div>
            <p className="font-mono text-[11px] text-slate-400">
              Attendee: govardhan@stagecraft.dev • Admin: admin@stagecraft.dev
            </p>
          </div>
        </section>

        <section className="p-8 sm:p-10 lg:col-span-6">
          <div className="inline-flex rounded-xl bg-stone-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                mode === "login"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                mode === "register"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <UserPlus className="h-4 w-4" />
              Create Account
            </button>
          </div>

          <h2 className="mt-6 font-display text-2xl font-bold text-slate-900">
            {mode === "login" ? "Welcome back" : "Create your StageCraft pass"}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {mode === "login"
              ? "Authenticate to browse upcoming events and manage your tickets."
              : "Register as an attendee to reserve seats and receive digital passes."}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === "register" && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-semibold text-slate-700">
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Govardhan Mandal"
                  className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700">
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-stone-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-semibold text-slate-700"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-xl border border-stone-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-rose-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? "Please wait..."
                : mode === "login"
                  ? "Sign In to StageCraft"
                  : "Register & Continue"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
