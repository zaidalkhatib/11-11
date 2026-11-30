"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "../components/Shell";
import { AdminApiError, EventRow, adminFetch, getAdminKey } from "../lib/api";

export default function EventsPage() {
  const router = useRouter();
  const [rows, setRows] = useState<EventRow[]>([]);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("Dinner");
  const [neighborhood, setNeighborhood] = useState("");
  const [cityCode, setCityCode] = useState("san-diego");
  const [timeZone, setTimeZone] = useState("America/Los_Angeles");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");

  async function load() {
    if (!getAdminKey()) {
      router.replace("/admin");
      return;
    }
    try {
      setRows(await adminFetch<EventRow[]>("events"));
    } catch (err) {
      setError(err instanceof AdminApiError ? err.code : "Failed to load");
    }
  }

  useEffect(() => { void load(); }, [router]);

  async function createEvent(e: FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const created = await adminFetch<{ id: string }>("events", {
        method: "POST",
        body: JSON.stringify({
          title,
          cityCode,
          neighborhood,
          timeZone,
          startsAt: new Date(startsAt).toISOString(),
          endsAt: new Date(endsAt).toISOString(),
          interestOpen: true,
        }),
      });
      router.push(`/admin/events/${created.id}`);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.code : "Create failed");
    }
  }

  return (
    <Shell>
      <div className="admin-toolbar">
        <div style={{ flex: 1 }}>
          <h1 className="admin-h1">Events & matches</h1>
          <p className="admin-lead">Dinners, waitlists, pairings, venue notes, and OpenTable confirmation refs.</p>
        </div>
        <button type="button" className="admin-btn" onClick={() => setShowCreate((v) => !v)}>
          {showCreate ? "Close" : "New dinner"}
        </button>
      </div>
      {error && <p className="admin-error">{error}</p>}
      {showCreate && (
        <form className="admin-panel" onSubmit={createEvent}>
          <h2>Schedule a dinner</h2>
          <div className="admin-toolbar">
            <input className="admin-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" required />
            <input className="admin-input" value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} placeholder="Neighborhood" required />
          </div>
          <div className="admin-toolbar">
            <input className="admin-input" value={cityCode} onChange={(e) => setCityCode(e.target.value)} placeholder="City code" />
            <input className="admin-input" value={timeZone} onChange={(e) => setTimeZone(e.target.value)} placeholder="Time zone" />
          </div>
          <div className="admin-toolbar">
            <input className="admin-input" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} required />
            <input className="admin-input" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} required />
            <button className="admin-btn" type="submit">Create</button>
          </div>
        </form>
      )}
      <div className="admin-panel" style={{ padding: 0, overflow: "hidden" }}>
        <table className="admin-table">
          <thead>
            <tr>
              <th>Dinner</th>
              <th>When</th>
              <th>Waitlist</th>
              <th>Match</th>
              <th>Booking</th>
              <th>Venue</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id}>
                <td>
                  <Link href={`/admin/events/${e.id}`}>
                    <strong>{e.title}</strong>
                    <div className="admin-muted" style={{ fontSize: 12 }}>{e.neighborhood} · {e.cityCode}</div>
                  </Link>
                </td>
                <td style={{ whiteSpace: "nowrap" }}>{new Date(e.startsAt).toLocaleString()}</td>
                <td>{e.interestCount}{e.interestOpen ? "" : " · closed"}</td>
                <td>{e.arrangementState || <span className="admin-muted">—</span>}</td>
                <td>{e.bookingState || <span className="admin-muted">—</span>}</td>
                <td>{e.venueName || <span className="admin-muted">—</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}
