"use client";

import { FormEvent, useEffect, useState } from "react";
import { Shell } from "./components/Shell";
import {
  AdminApiError,
  Overview,
  adminFetch,
  getAdminKey,
  setAdminKey,
} from "./lib/api";

export default function AdminHomePage() {
  const [ready, setReady] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [busy, setBusy] = useState(false);
  const [matcherMsg, setMatcherMsg] = useState("");

  useEffect(() => {
    const existing = getAdminKey();
    if (!existing) {
      setReady(true);
      return;
    }
    adminFetch<Overview>("overview")
      .then((data) => {
        setOverview(data);
        setAuthed(true);
      })
      .catch(() => setAuthed(false))
      .finally(() => setReady(true));
  }, []);

  async function login(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    setAdminKey(key);
    try {
      const data = await adminFetch<Overview>("overview");
      setOverview(data);
      setAuthed(true);
    } catch (err) {
      setAuthed(false);
      setError(err instanceof AdminApiError ? err.code : "Could not sign in");
    } finally {
      setBusy(false);
    }
  }

  async function runMatcher() {
    setMatcherMsg("");
    setBusy(true);
    try {
      const result = await adminFetch<{ eventsScanned: number; pairsCreated: number; candidatesConsidered: number }>(
        "matcher/run",
        { method: "POST" },
      );
      setMatcherMsg(
        `Scanned ${result.eventsScanned} events · ${result.candidatesConsidered} candidates · ${result.pairsCreated} pairs created`,
      );
      setOverview(await adminFetch<Overview>("overview"));
    } catch (err) {
      setMatcherMsg(err instanceof AdminApiError ? err.code : "Matcher failed");
    } finally {
      setBusy(false);
    }
  }

  if (!ready) {
    return <div className="admin-login"><p className="admin-muted">Loading…</p></div>;
  }

  if (!authed) {
    return (
      <div className="admin-login">
        <form className="admin-login-card" onSubmit={login}>
          <h1>11:11 Ops</h1>
          <p className="admin-muted">Enter the admin API key from Railway (`ADMIN_API_KEY`).</p>
          {error && <p className="admin-error">{error}</p>}
          <div className="admin-form">
            <label htmlFor="admin-key">Admin key</label>
            <input
              id="admin-key"
              className="admin-input"
              type="password"
              autoComplete="current-password"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="Paste ADMIN_API_KEY"
              required
            />
            <button className="admin-btn" type="submit" disabled={busy || !key.trim()}>
              {busy ? "Checking…" : "Enter portal"}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <Shell>
      <h1 className="admin-h1">Tonight’s desk</h1>
      <p className="admin-lead">
        Call OpenTable yourself, then record the venue and confirmation here. Match people, reveal names and places when you’re ready.
      </p>
      <div className="admin-grid">
        <div className="admin-stat"><div className="label">People</div><div className="value">{overview?.people ?? "—"}</div></div>
        <div className="admin-stat"><div className="label">Fully registered</div><div className="value">{overview?.registeredComplete ?? "—"}</div></div>
        <div className="admin-stat"><div className="label">Incomplete</div><div className="value">{overview?.incomplete ?? "—"}</div></div>
        <div className="admin-stat"><div className="label">Open events</div><div className="value">{overview?.openEvents ?? "—"}</div></div>
        <div className="admin-stat"><div className="label">Active matches</div><div className="value">{overview?.activeMatches ?? "—"}</div></div>
        <div className="admin-stat"><div className="label">Phone bans</div><div className="value">{overview?.phoneBans ?? "—"}</div></div>
      </div>
      <div className="admin-panel">
        <h2>Matching engine</h2>
        <p className="admin-muted" style={{ marginTop: 0 }}>
          Runs the automatic reciprocal scorer across open dinners. You can still match or unmatch manually on an event.
        </p>
        <div className="admin-toolbar">
          <button type="button" className="admin-btn" onClick={runMatcher} disabled={busy}>
            Run matcher now
          </button>
          {matcherMsg && <span className="admin-muted">{matcherMsg}</span>}
        </div>
      </div>
    </Shell>
  );
}
