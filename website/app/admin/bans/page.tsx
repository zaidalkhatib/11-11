"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "../components/Shell";
import { AdminApiError, adminFetch, getAdminKey } from "../lib/api";

type BanRow = { phoneE164: string; reason: string | null; createdAt: string };

export default function BansPage() {
  const router = useRouter();
  const [rows, setRows] = useState<BanRow[]>([]);
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    if (!getAdminKey()) {
      router.replace("/admin");
      return;
    }
    try {
      setRows(await adminFetch<BanRow[]>("phone-bans"));
    } catch (err) {
      setError(err instanceof AdminApiError ? err.code : "Failed to load");
    }
  }

  useEffect(() => { void load(); }, [router]);

  async function ban(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await adminFetch("phone-bans", {
        method: "POST",
        body: JSON.stringify({ phoneE164: phone, reason }),
      });
      setPhone("");
      setReason("");
      await load();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.code : "Ban failed");
    } finally {
      setBusy(false);
    }
  }

  async function unban(value: string) {
    if (!window.confirm(`Remove ban for ${value}?`)) return;
    setBusy(true);
    try {
      await adminFetch(`phone-bans?phone=${encodeURIComponent(value)}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.code : "Unban failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <h1 className="admin-h1">Phone bans</h1>
      <p className="admin-lead">Blocked numbers cannot create or update a profile. Existing profiles with that phone are suspended.</p>
      {error && <p className="admin-error">{error}</p>}
      <form className="admin-panel" onSubmit={ban}>
        <h2>Ban a number</h2>
        <div className="admin-toolbar">
          <input className="admin-input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 415 555 0100" required />
          <input className="admin-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (optional)" />
          <button className="admin-btn danger" type="submit" disabled={busy}>Ban</button>
        </div>
      </form>
      <div className="admin-panel" style={{ padding: 0, overflow: "hidden" }}>
        <table className="admin-table">
          <thead>
            <tr><th>Phone</th><th>Reason</th><th>When</th><th></th></tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={4} className="admin-muted">No bans.</td></tr>}
            {rows.map((row) => (
              <tr key={row.phoneE164}>
                <td>{row.phoneE164}</td>
                <td>{row.reason || <span className="admin-muted">—</span>}</td>
                <td>{row.createdAt ? new Date(row.createdAt).toLocaleString() : "—"}</td>
                <td>
                  <button type="button" className="admin-btn ghost" disabled={busy} onClick={() => unban(row.phoneE164)}>
                    Unban
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}
