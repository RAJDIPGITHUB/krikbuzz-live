"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { clearToken, getProfile, getToken, type User } from "@/lib/auth";

export default function AuthNav() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadUser() {
      if (!getToken()) {
        if (active) setChecking(false);
        return;
      }

      try {
        const profile = await getProfile();
        if (active) setUser(profile);
      } catch {
        clearToken();
        if (active) setUser(null);
      } finally {
        if (active) setChecking(false);
      }
    }

    loadUser();

    return () => {
      active = false;
    };
  }, []);

  function handleSignOut() {
    clearToken();
    setUser(null);
    setMenuOpen(false);
    router.refresh();
    router.push("/");
  }

  if (checking) {
    return <span className="sign-in">Loading...</span>;
  }

  if (!user) {
    return (
      <Link className="sign-in" href="/login">
        Sign in <span>↗</span>
      </Link>
    );
  }

  return (
    <div className="auth-nav">
      <button
        type="button"
        className="sign-in"
        onClick={() => setMenuOpen((open) => !open)}
        aria-expanded={menuOpen}
      >
        {user.name} <span>⌄</span>
      </button>

      {menuOpen && (
        <div className="auth-dropdown">
          <div className="auth-dropdown-user">
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </div>

          {user.role === "ADMIN" && (
            <Link
              href="/admin"
              className="auth-dropdown-action"
              onClick={() => setMenuOpen(false)}
            >
              Admin Dashboard →
            </Link>
          )}

          <button
            type="button"
            className="auth-dropdown-action"
            onClick={handleSignOut}
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
