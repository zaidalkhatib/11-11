"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Shell } from "../components/Shell";
import { AdminApiError, PersonRow, adminFetch, getAdminKey } from "../lib/api";
import { useRouter } from "next/navigation";

export default function PeoplePage() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState<PersonRow[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!getAdminKey()) {
      router.replace("/admin");
      return;
    }
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (status) params.set("status", status);
    setLoading(true);
    adminFetch<PersonRow[]>(`people?${params.toString()}`)
      .then(setRows)
      .catch((err) => setError(err instanceof AdminApiError ? err.code : "Failed to load"))
      .finally(() => setLoading(false));
  }, [q, status, router]);

  return (
    <Shell>
      <h1 className="admin-h1">People</h1>
      <p className="admin-lead">Who registered, who’s incomplete, who’s suspended — with photos and phones when available.</p>
      <div className="admin-toolbar">
        <input className="admin-input" placeholder="Search name, phone, or id" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="admin-select" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option>
          <option value="complete">Fully registered</option>
          <option value="incomplete">Incomplete</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>
      {error && <p className="admin-error">{error}</p>}
      <div className="admin-panel" style={{ padding: 0, overflow: "hidden" }}>
        <table className="admin-table">
          <thead>
            <tr>
              <th>Person</th>
              <th>Phone</th>
              <th>Status</th>
              <th>Interests</th>
              <th>Matches</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={5} className="admin-muted">Loading…</td></tr>
            )}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={5} className="admin-muted">No people yet.</td></tr>
            )}
            {rows.map((p) => (
              <tr key={p.ownerId}>
                <td>
                  <Link href={`/admin/people/${encodeURIComponent(p.ownerId)}`} className="admin-person">
                    {p.photoUrl
                      ? <img className="admin-avatar" src={p.photoUrl} alt="" />
                      : <div className="admin-avatar" />}
                    <span>
                      <strong>{p.displayName}</strong>
                      <div className="admin-muted" style={{ fontSize: 12 }}>{p.ownerId.slice(0, 10)}…</div>
                    </span>
                  </Link>
                </td>
                <td>{p.phoneE164 || <span className="admin-muted">—</span>}</td>
                <td>
                  {p.suspended
                    ? <span className="admin-pill danger">Suspended</span>
                    : p.registeredComplete
                      ? <span className="admin-pill ok">Registered</span>
                      : <span className="admin-pill warn">Incomplete</span>}
                </td>
                <td>{p.interestCount}</td>
                <td>{p.matchCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}
