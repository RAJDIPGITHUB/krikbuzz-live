"use client";

import { useState, FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { login } from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [destination, setDestination] = useState("/");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const result = await login(email.trim(), password);

setDestination(
  result.user.role === "ADMIN" ? "/admin" : "/"
);

setSuccess(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to log in."
      );
    } finally {
      setLoading(false);
    }
  }

  function continueToHome() {
  setSuccess(false);
  router.push(destination);
  router.refresh();
}

  const inputClass =
    "w-full rounded-lg border border-[#30413f] bg-[#0b1218] px-4 py-3.5 text-sm text-white outline-none transition placeholder:text-[#61716c] focus:border-[#b9f36b]";

  return (
    <main className="site-shell min-h-screen">
      <header className="navbar">
        <div className="container nav-inner">
          <Link href="/" className="brand">
            <span className="brand-mark">K</span>
            <span>
              Krikbuzz<span className="brand-accent">LIVE</span>
            </span>
          </Link>

          <Link href="/" className="sign-in">
            BACK TO HOME <span>↗</span>
          </Link>
        </div>
      </header>

      <section className="container flex min-h-[calc(100vh-110px)] items-center justify-center py-12">
        <div className="w-full max-w-[440px] rounded-2xl border border-[#293a3c] bg-[#101820] p-7 shadow-2xl sm:p-10">
          <div className="mb-8 text-center">
            <div className="eyebrow mb-4">WELCOME BACK, FAN</div>

            <h1 className="text-3xl font-black tracking-tight">
              Sign in to <span className="text-[#b9f36b]">Krikbuzz.</span>
            </h1>

            <p className="mt-3 text-sm leading-6 text-[#91a19e]">
              Your match. Your moments. Your cricket community.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-xs font-bold tracking-wider text-[#b8c5bf]"
              >
                EMAIL ADDRESS
              </label>

              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                maxLength={255}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-xs font-bold tracking-wider text-[#b8c5bf]"
              >
                PASSWORD
              </label>

              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  maxLength={72}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  className={`${inputClass} pr-16`}
                />

                <button
  type="button"
  onClick={() => setShowPassword((value) => !value)}
  aria-label={showPassword ? "Hide password" : "Show password"}
  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#91a19e] transition hover:text-[#b9f36b]"
>
  {showPassword ? (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ) : (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 3l18 18" />
      <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
      <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5 0 9 7 9 7a15.5 15.5 0 0 1-3 3.7" />
      <path d="M6.6 6.6C4.1 8.1 3 12 3 12s4 7 9 7a10 10 0 0 0 4-.8" />
    </svg>
  )}
</button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !email.trim() || !password}
              className="w-full rounded-lg bg-[#b9f36b] px-5 py-4 text-xs font-black tracking-widest text-[#111a0d] transition hover:bg-[#d1ff91] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "SIGNING IN..." : "SIGN IN TO KRIKBUZZ →"}
            </button>
          </form>

          <div className="my-7 border-t border-[#293740]" />

          <p className="text-center text-sm text-[#91a19e]">
            New to Krikbuzz?{" "}
            <Link
              href="/register"
              className="font-bold text-[#b9f36b] hover:underline"
            >
              Create an account
            </Link>
          </p>

          <p className="mt-8 text-center text-[9px] font-bold tracking-[2px] text-[#61716c]">
            EVERY BALL. EVERY MOMENT.
          </p>
        </div>
      </section>

      {success && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/75 px-5 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="login-success-title"
        >
          <div className="w-full max-w-[390px] rounded-2xl border border-[#40543b] bg-[#101820] p-8 text-center shadow-2xl">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full border border-[#b9f36b]/40 bg-[#b9f36b]/10 text-3xl text-[#b9f36b]">
              ✓
            </div>

            <h2
              id="login-success-title"
              className="text-2xl font-black text-white"
            >
              Welcome back!
            </h2>

            <p className="mt-3 text-sm leading-6 text-[#91a19e]">
              You have successfully signed in to Krikbuzz Live.
            </p>

            <button
              type="button"
              onClick={continueToHome}
              className="mt-7 w-full rounded-lg bg-[#b9f36b] px-5 py-4 text-xs font-black tracking-widest text-[#111a0d] transition hover:bg-[#d1ff91]"
            >
              ENTER KRIKBUZZ LIVE →
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
