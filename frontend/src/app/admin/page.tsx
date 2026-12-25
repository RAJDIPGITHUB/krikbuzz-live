
"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  clearToken,
  getProfile,
  getToken,
  type User
} from "@/lib/auth";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

const PAGE_SIZE = 10;

type Fan = {
  id: string;
  name: string;
  email: string;
  role: "FAN";
  createdAt: string;
};

type FanResponse = {
  total: number;
  fans: Fan[];
};

export default function AdminPage() {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [fans, setFans] = useState<Fan[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [creating, setCreating] = useState(false);

  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  async function loadFans(token: string) {
    const response = await fetch(`${API_URL}/api/admin/fans`, {
      headers: {
        Authorization: `Bearer ${token}`
      },
      cache: "no-store"
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to load fan accounts.");
    }

    const result = data as FanResponse;
    setFans(result.fans);
  }

  useEffect(() => {
    let active = true;

    async function initialize() {
      const token = getToken();

      if (!token) {
        router.replace("/login");
        return;
      }

      try {
        const profile = await getProfile();

        if (!active) return;

        if (profile.role !== "ADMIN") {
          router.replace("/");
          return;
        }

        setUser(profile);
        await loadFans(token);
      } catch (err) {
        if (!active) return;

        setError(
          err instanceof Error
            ? err.message
            : "Unable to verify administrator access."
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    initialize();

    return () => {
      active = false;
    };
  }, [router]);

  async function refreshFans() {
    const token = getToken();

    if (!token) {
      router.replace("/login");
      return;
    }

    setRefreshing(true);
    setError("");

    try {
      await loadFans(token);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to refresh fan list."
      );
    } finally {
      setRefreshing(false);
    }
  }

  async function handleCreateFan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const token = getToken();

    if (!token) {
      router.replace("/login");
      return;
    }

    setCreating(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(`${API_URL}/api/admin/fans`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to create fan account.");
      }

      setName("");
      setEmail("");
      setPassword("");
      setSearch("");
      setCurrentPage(1);
      setSuccess("Fan account created successfully.");

      await loadFans(token);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create fan account."
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteFan(fan: Fan) {
    const confirmed = window.confirm(
      `Delete the fan account for ${fan.name} (${fan.email})?\n\nTheir predictions and chat messages will also be deleted. This action cannot be undone.`
    );

    if (!confirmed) return;

    const token = getToken();

    if (!token) {
      router.replace("/login");
      return;
    }

    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `${API_URL}/api/admin/fans/${encodeURIComponent(fan.id)}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to delete fan account.");
      }

      setSuccess(`Fan account ${fan.email} deleted successfully.`);
      setFans((current) =>
        current.filter((item) => item.id !== fan.id)
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete fan account."
      );
    }
  }

  function handleSignOut() {
    clearToken();
    router.replace("/login");
  }

  const filteredFans = fans.filter((fan) => {
    const query = search.trim().toLowerCase();

    return (
      fan.name.toLowerCase().includes(query) ||
      fan.email.toLowerCase().includes(query) ||
      fan.id.toLowerCase().includes(query)
    );
  });

  const totalPages = Math.max(
    1,
    Math.ceil(filteredFans.length / PAGE_SIZE)
  );

  const safePage = Math.min(currentPage, totalPages);

  const paginatedFans = filteredFans.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  if (loading) {
    return (
      <main className="site-shell flex min-h-screen items-center justify-center">
        <p className="text-sm font-bold tracking-widest text-[#b9f36b]">
          VERIFYING ADMINISTRATOR ACCESS...
        </p>
      </main>
    );
  }

  if (!user || user.role !== "ADMIN") {
    return (
      <main className="site-shell flex min-h-screen items-center justify-center">
        <p className="text-sm text-[#91a19e]">
          Verifying access or redirecting...
        </p>
      </main>
    );
  }

  const inputClass =
    "w-full rounded-lg border border-[#30413f] bg-[#0b1218] px-4 py-3 text-sm text-white outline-none transition placeholder:text-[#61716c] focus:border-[#b9f36b]";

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

          <div className="flex items-center gap-4">
            <span className="hidden text-xs font-bold text-[#b9f36b] sm:block">
              ADMINISTRATOR
            </span>

            <button
              type="button"
              onClick={handleSignOut}
              className="sign-in"
            >
              SIGN OUT ↗
            </button>
          </div>
        </div>
      </header>

      <section className="container py-10 sm:py-14">
        <div className="mb-10 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <div className="eyebrow mb-3">
              KRIKBUZZ LIVE / CONTROL CENTRE
            </div>

            <h1 className="text-3xl font-black tracking-tight text-white sm:text-5xl">
              Admin <span className="text-[#b9f36b]">Dashboard.</span>
            </h1>

            <p className="mt-3 text-sm text-[#91a19e]">
              Welcome, {user.name}. Manage your fan community.
            </p>
          </div>

          <button
            type="button"
            onClick={refreshFans}
            disabled={refreshing}
            className="rounded-lg border border-[#40543b] px-5 py-3 text-xs font-black tracking-widest text-[#b9f36b] transition hover:bg-[#b9f36b]/10 disabled:opacity-50"
          >
            {refreshing ? "REFRESHING..." : "↻ REFRESH DATA"}
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mb-6 rounded-lg border border-[#b9f36b]/30 bg-[#b9f36b]/10 px-4 py-3 text-sm text-[#b9f36b]"
          >
            {success}
          </div>
        )}

        <div className="mb-8 grid gap-5 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#293a3c] bg-[#101820] p-6">
            <p className="text-xs font-bold tracking-widest text-[#91a19e]">
              TOTAL FAN ACCOUNTS
            </p>

            <p className="mt-4 text-4xl font-black text-[#b9f36b]">
              {fans.length}
            </p>

            <p className="mt-2 text-xs text-[#61716c]">
              Registered community members
            </p>
          </div>

          <div className="rounded-2xl border border-[#293a3c] bg-[#101820] p-6">
            <p className="text-xs font-bold tracking-widest text-[#91a19e]">
              ACCOUNT TYPE
            </p>

            <p className="mt-4 text-3xl font-black text-white">FAN</p>

            <p className="mt-2 text-xs text-[#61716c]">
              Managed through this dashboard
            </p>
          </div>

          <div className="rounded-2xl border border-[#293a3c] bg-[#101820] p-6">
            <p className="text-xs font-bold tracking-widest text-[#91a19e]">
              SIGNED IN AS
            </p>

            <p className="mt-4 truncate text-xl font-black text-white">
              {user.name}
            </p>

            <p className="mt-2 text-xs text-[#61716c]">
              Administrator account
            </p>
          </div>
        </div>

        <div className="mb-8 rounded-2xl border border-[#293a3c] bg-[#101820] p-6 sm:p-8">
          <div className="mb-6">
            <div className="eyebrow mb-2">
              COMMUNITY MANAGEMENT
            </div>

            <h2 className="text-2xl font-black text-white">
              Create a fan account
            </h2>

            <p className="mt-2 text-sm text-[#91a19e]">
              New accounts are always created with the FAN role.
            </p>
          </div>

          <form
            onSubmit={handleCreateFan}
            className="grid gap-5 sm:grid-cols-2"
          >
            <div>
              <label className="mb-2 block text-xs font-bold tracking-wider text-[#b8c5bf]">
                FULL NAME
              </label>

              <input
                className={inputClass}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Enter fan name"
                minLength={2}
                maxLength={50}
                required
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold tracking-wider text-[#b8c5bf]">
                EMAIL ADDRESS
              </label>

              <input
                className={inputClass}
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="fan@example.com"
                maxLength={255}
                required
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold tracking-wider text-[#b8c5bf]">
                TEMPORARY PASSWORD
              </label>

              <input
                className={inputClass}
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Minimum 8 characters"
                minLength={8}
                maxLength={72}
                required
              />

              <p className="mt-2 text-xs text-[#61716c]">
                Include uppercase, lowercase, number and special character.
              </p>
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={creating}
                className="w-full rounded-lg bg-[#b9f36b] px-5 py-3.5 text-xs font-black tracking-widest text-[#111a0d] transition hover:bg-[#d1ff91] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {creating
                  ? "CREATING ACCOUNT..."
                  : "+ CREATE FAN ACCOUNT"}
              </button>
            </div>
          </form>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#293a3c] bg-[#101820]">
          <div className="flex flex-col justify-between gap-4 border-b border-[#293a3c] p-6 sm:flex-row sm:items-center">
            <div>
              <div className="eyebrow mb-2">
                REGISTERED USERS
              </div>

              <h2 className="text-2xl font-black text-white">
                Fan accounts
              </h2>

              <span className="mt-2 block text-xs font-bold text-[#91a19e]">
                {fans.length} ACCOUNT{fans.length === 1 ? "" : "S"}
              </span>
            </div>

            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search name, email or ID..."
              aria-label="Search fan accounts"
              className="w-full rounded-lg border border-[#30413f] bg-[#0b1218] px-4 py-3 text-sm text-white outline-none focus:border-[#b9f36b] sm:w-72"
            />
          </div>

          {filteredFans.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#91a19e]">
              {fans.length === 0
                ? "No fan accounts found."
                : "No accounts match your search."}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] text-left text-sm">
                  <thead className="bg-[#0b1218] text-[10px] font-black tracking-widest text-[#91a19e]">
                    <tr>
                      <th className="px-5 py-4">FAN DETAILS</th>
                      <th className="px-5 py-4">ACCOUNT ID</th>
                      <th className="px-5 py-4">ROLE</th>
                      <th className="px-5 py-4">REGISTERED</th>
                      <th className="px-5 py-4 text-right">ACTION</th>
                    </tr>
                  </thead>

                  <tbody>
                    {paginatedFans.map((fan) => (
                      <tr
                        key={fan.id}
                        className="border-t border-[#293a3c] transition hover:bg-white/[0.02]"
                      >
                        <td className="px-5 py-5">
                          <p className="font-bold text-white">
                            {fan.name}
                          </p>

                          <p className="mt-1 text-xs text-[#91a19e]">
                            {fan.email}
                          </p>
                        </td>

                        <td className="px-5 py-5 font-mono text-xs text-[#91a19e]">
                          {fan.id}
                        </td>

                        <td className="px-5 py-5">
                          <span className="rounded-full border border-[#40543b] bg-[#b9f36b]/10 px-3 py-1 text-[10px] font-black text-[#b9f36b]">
                            FAN
                          </span>
                        </td>

                        <td className="px-5 py-5 text-xs text-[#91a19e]">
                          {new Date(fan.createdAt).toLocaleDateString(
                            "en-IN",
                            {
                              day: "2-digit",
                              month: "short",
                              year: "numeric"
                            }
                          )}
                        </td>

                        <td className="px-5 py-5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteFan(fan)}
                            className="rounded-lg border border-red-500/30 px-3 py-2 text-xs font-bold text-red-300 transition hover:bg-red-500/10"
                          >
                            DELETE
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col items-center justify-between gap-4 border-t border-[#293a3c] p-5 sm:flex-row">
                <p className="text-xs text-[#91a19e]">
                  Showing {(safePage - 1) * PAGE_SIZE + 1}
                  {"–"}
                  {Math.min(
                    safePage * PAGE_SIZE,
                    filteredFans.length
                  )}
                  {" of "}
                  {filteredFans.length} accounts
                </p>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() =>
                      setCurrentPage((page) => Math.max(1, page - 1))
                    }
                    className="rounded-lg border border-[#40543b] px-4 py-2 text-xs font-bold text-[#b9f36b] disabled:opacity-30"
                  >
                    PREVIOUS
                  </button>

                  <span className="text-xs text-white">
                    Page {safePage} / {totalPages}
                  </span>

                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() =>
                      setCurrentPage((page) =>
                        Math.min(totalPages, page + 1)
                      )
                    }
                    className="rounded-lg border border-[#40543b] px-4 py-2 text-xs font-bold text-[#b9f36b] disabled:opacity-30"
                  >
                    NEXT
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-[#61716c]">
          Krikbuzz Live Admin Centre · Fan account management
        </p>
      </section>
    </main>
  );
}
