import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Lock, Mail, Sparkles, Ticket, UserCheck, UserPlus } from "lucide-react";
import { authApi } from "../api/client";
import type { AuthResponse } from "../types/api";
import { Button } from "./ui/Button";

interface AuthViewProps {
  onAuthenticated: (auth: AuthResponse) => void;
}

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
    <main
      className="flex min-h-screen items-center justify-center bg-[#000000] bg-cover bg-center px-4 py-10 text-stage-text"
      style={{
        backgroundImage:
          'radial-gradient(90% 70% at 68% 35%, rgba(169, 180, 196, 0.22) 0%, rgba(10, 11, 14, 0.82) 55%, rgba(0, 0, 0, 0.96) 100%), url("/images/stage-backdrop.jpg")',
      }}
    >
      <div className="grid w-full max-w-5xl items-center gap-8 lg:grid-cols-12">
        <section className="space-y-6 lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/40 px-3.5 py-1.5 text-xs font-medium text-accent backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5" />
            Real-Time Seat Locking &amp; Live Events
          </div>

          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-accent-ink shadow-lg">
              <Ticket className="h-5 w-5" />
            </div>
            <span className="text-xl font-semibold tracking-tight text-white">StageCraft</span>
          </div>

          <h1 className="text-[clamp(36px,5.5vw,68px)] font-semibold leading-[1.06] tracking-[-0.025em] text-white">
            Every night,
            <br />
            front and centre.
          </h1>

          <p className="max-w-[34ch] text-base leading-relaxed text-[#e2e5ea]">
            Concerts, conferences, workshops, sports and theatre. Real seat counts and the exact
            price you will pay.
          </p>

          <div className="max-w-md space-y-3 rounded-[22px] border border-white/15 bg-black/50 p-5 backdrop-blur-md">
            <p className="text-xs font-semibold uppercase tracking-wider text-stage-muted">
              Quick Demo Access
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Button
                variant="quiet"
                onClick={() => fillDemoCredentials("user")}
                className="justify-center text-xs"
              >
                <UserCheck className="h-4 w-4 text-emerald-400" />
                Fill Demo Attendee
              </Button>
              <Button
                variant="secondary"
                onClick={() => fillDemoCredentials("admin")}
                className="justify-center border-amber-400/35 bg-amber-400/10 text-xs text-amber-200 hover:bg-amber-400/20"
              >
                <Lock className="h-4 w-4 text-accent" />
                Fill Demo Admin
              </Button>
            </div>
            <p className="font-mono text-[11px] text-stage-muted">
              Attendee: govardhan@stagecraft.dev • Admin: admin@stagecraft.dev
            </p>
          </div>
        </section>

        <section className="rounded-modal border border-white/15 bg-stage-surface/95 p-6 shadow-2xl backdrop-blur-xl sm:p-8 lg:col-span-6">
          <div className="inline-flex rounded-[12px] bg-white/10 p-1">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`min-h-[38px] rounded-[9px] px-4 text-sm font-semibold transition duration-300 ease-stage ${
                mode === "login"
                  ? "bg-white text-black shadow-sm"
                  : "text-stage-muted hover:text-white"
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
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-[9px] px-4 text-sm font-semibold transition duration-300 ease-stage ${
                mode === "register"
                  ? "bg-white text-black shadow-sm"
                  : "text-stage-muted hover:text-white"
              }`}
            >
              <UserPlus className="h-4 w-4" />
              Create Account
            </button>
          </div>

          <h2 className="mt-6 text-2xl font-semibold tracking-tight text-white">
            {mode === "login" ? "Welcome back" : "Create your account"}
          </h2>
          <p className="mt-1 text-sm text-stage-muted">
            {mode === "login"
              ? "Sign in to explore live events and manage your bookings."
              : "Register as an attendee to reserve seats and access digital e-tickets."}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-400/40 bg-red-500/15 px-4 py-3 text-sm font-medium text-red-200"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === "register" && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-semibold text-stage-text">
                  Full Name
                </label>
                <input
                  id="auth-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Govardhan Mandal"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/20 bg-white/5 px-3.5 py-2.5 text-sm text-white placeholder:text-stage-muted/60"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-semibold text-stage-text">
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-stage-muted" />
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="min-h-[44px] w-full rounded-xl border border-white/20 bg-white/5 py-2.5 pl-10 pr-3.5 text-sm text-white placeholder:text-stage-muted/60"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-semibold text-stage-text"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-stage-muted" />
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="min-h-[44px] w-full rounded-xl border border-white/20 bg-white/5 py-2.5 pl-10 pr-12 text-sm text-white placeholder:text-stage-muted/60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-1 top-0.5 flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg text-stage-muted hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button type="submit" size="lg" loading={submitting} className="mt-2">
              {submitting
                ? "Please wait..."
                : mode === "login"
                  ? "Sign In to StageCraft"
                  : "Register & Continue"}
            </Button>
          </form>
        </section>
      </div>
    </main>
  );
}
