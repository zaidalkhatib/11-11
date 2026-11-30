"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Shell } from "../../components/Shell";
import { AdminApiError, adminFetch, getAdminKey } from "../../lib/api";

type EventDetail = {
  event: {
    id: string;
    title: string;
    neighborhood: string;
    cityCode: string;
    timeZone: string;
    startsAt: string;
    endsAt: string;
    interestOpen: boolean;
    interestCount: number;
  };
  waiters: Array<{
    owner_id: string;
    display_name: string;
    phone_e164: string | null;
    photo_url: string | null;
    suspended: boolean;
    matched: boolean;
  }>;
  arrangement: {
    id?: string;
    state?: string;
    disclosure_override?: string;
    participants?: Array<{ owner_id: string; display_name: string; phone_e164: string | null; photo_url: string | null; seat: number }>;
  };
  venue: { venue_name?: string; venue_address?: string };
  booking: { id?: string; state?: string; confirmation_reference?: string; version?: number };
};

export default function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [detail, setDetail] = useState<EventDetail | null>(null);
  const [error, setError] = useState("");
  const [ownerA, setOwnerA] = useState("");
  const [ownerB, setOwnerB] = useState("");
  const [score, setScore] = useState<Record<string, unknown> | null>(null);
  const [venueName, setVenueName] = useState("");
  const [venueAddress, setVenueAddress] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!getAdminKey()) {
      router.replace("/admin");
      return;
    }
    try {
      const data = await adminFetch<EventDetail>(`events/${id}`);
      setDetail(data);
      setVenueName(data.venue.venue_name || "");
      setVenueAddress(data.venue.venue_address || "");
      setConfirmation(data.booking.confirmation_reference || "");
      const parts = data.arrangement.participants || [];
      if (parts.length >= 2) {
        setOwnerA(parts[0].owner_id);
        setOwnerB(parts[1].owner_id);
      }
    } catch (err) {
      setError(err instanceof AdminApiError ? err.code : "Failed to load");
    }
  }, [id, router]);

  useEffect(() => { void load(); }, [load]);

  async function saveVenue(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await adminFetch(`events/${id}/venue`, {
        method: "PUT",
        body: JSON.stringify({ venueName, venueAddress }),
      });
      await load();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.code : "Venue save failed");
    } finally {
      setBusy(false);
    }
  }

  async function confirmBooking(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await adminFetch(`events/${id}/booking/confirm`, {
        method: "POST",
        body: JSON.stringify({ confirmationReference: confirmation }),
      });
      await load();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.code : "Booking confirm failed");
    } finally {
      setBusy(false);
    }
  }

  async function runScore() {
    if (!ownerA || !ownerB) return;
    setBusy(true);
    setError("");
    try {
      setScore(await adminFetch(`events/${id}/score?a=${encodeURIComponent(ownerA)}&b=${encodeURIComponent(ownerB)}`));
    } catch (err) {
      setError(err instanceof AdminApiError ? err.code : "Score failed");
    } finally {
      setBusy(false);
    }
  }

  async function matchPair() {
    if (!ownerA || !ownerB) return;
    if (!window.confirm("Match these two people for this dinner?")) return;
    setBusy(true);
    setError("");
    try {
      await adminFetch(`events/${id}/match`, {
        method: "POST",
        body: JSON.stringify({ ownerA, ownerB }),
      });
      await load();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.code : "Match failed");
    } finally {
      setBusy(false);
    }
  }

  async function unmatch() {
    const arrangementId = detail?.arrangement.id;
    if (!arrangementId) return;
    if (!window.confirm("Unmatch this pair and reopen the event?")) return;
    setBusy(true);
    try {
      await adminFetch(`arrangements/${arrangementId}/unmatch`, { method: "POST" });
      await load();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.code : "Unmatch failed");
    } finally {
      setBusy(false);
    }
  }

  async function setDisclosure(mode: string) {
    const arrangementId = detail?.arrangement.id;
    if (!arrangementId) return;
    setBusy(true);
    try {
      await adminFetch(`arrangements/${arrangementId}/disclosure`, {
        method: "PUT",
        body: JSON.stringify({ mode }),
      });
      await load();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.code : "Disclosure update failed");
    } finally {
      setBusy(false);
    }
  }

  if (!detail && !error) return <Shell><p className="admin-muted">Loading…</p></Shell>;
  if (!detail) return <Shell><p className="admin-error">{error}</p></Shell>;

  const e = detail.event;
  const waiters = detail.waiters;

  return (
    <Shell>
      <p className="admin-muted" style={{ marginBottom: 8 }}>
        <Link href="/admin/events">← Events</Link>
      </p>
      <h1 className="admin-h1">{e.title}</h1>
      <p className="admin-lead">
        {e.neighborhood} · {new Date(e.startsAt).toLocaleString()} → {new Date(e.endsAt).toLocaleTimeString()} · {e.timeZone}
      </p>
      {error && <p className="admin-error">{error}</p>}

      <div className="admin-split">
        <div className="admin-panel">
          <h2>Waitlist ({waiters.length})</h2>
          <table className="admin-table">
            <thead>
              <tr><th>Person</th><th>Phone</th><th></th></tr>
            </thead>
            <tbody>
              {waiters.map((w) => (
                <tr key={w.owner_id}>
                  <td>
                    <Link href={`/admin/people/${encodeURIComponent(w.owner_id)}`} className="admin-person">
                      {w.photo_url ? <img className="admin-avatar" src={w.photo_url} alt="" /> : <div className="admin-avatar" />}
                      <span>
                        <strong>{w.display_name}</strong>
                        {w.matched && <div className="admin-muted" style={{ fontSize: 12 }}>Matched</div>}
                        {w.suspended && <div className="admin-pill danger">Suspended</div>}
                      </span>
                    </Link>
                  </td>
                  <td>{w.phone_e164 || "—"}</td>
                  <td>
                    <div className="admin-toolbar" style={{ margin: 0 }}>
                      <button type="button" className="admin-btn ghost" onClick={() => setOwnerA(w.owner_id)}>A</button>
                      <button type="button" className="admin-btn ghost" onClick={() => setOwnerB(w.owner_id)}>B</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div>
          <div className="admin-panel">
            <h2>Match desk</h2>
            <div className="admin-toolbar">
              <select className="admin-select" value={ownerA} onChange={(ev) => setOwnerA(ev.target.value)}>
                <option value="">Person A</option>
                {waiters.map((w) => <option key={`a-${w.owner_id}`} value={w.owner_id}>{w.display_name}</option>)}
              </select>
              <select className="admin-select" value={ownerB} onChange={(ev) => setOwnerB(ev.target.value)}>
                <option value="">Person B</option>
                {waiters.map((w) => <option key={`b-${w.owner_id}`} value={w.owner_id}>{w.display_name}</option>)}
              </select>
            </div>
            <div className="admin-toolbar">
              <button type="button" className="admin-btn ghost" disabled={busy || !ownerA || !ownerB} onClick={runScore}>Score pair</button>
              <button type="button" className="admin-btn" disabled={busy || !ownerA || !ownerB || !!detail.arrangement.id} onClick={matchPair}>Match together</button>
              {detail.arrangement.id && (
                <button type="button" className="admin-btn danger" disabled={busy} onClick={unmatch}>Unmatch</button>
              )}
            </div>
            {detail.arrangement.id && (
              <>
                <p className="admin-muted">
                  Arrangement {detail.arrangement.state} · reveal mode {detail.arrangement.disclosure_override || "AUTO"}
                </p>
                <div className="admin-toolbar">
                  <button type="button" className="admin-btn ghost" disabled={busy} onClick={() => setDisclosure("AUTO")}>Auto reveal</button>
                  <button type="button" className="admin-btn" disabled={busy} onClick={() => setDisclosure("FORCE_REVEAL")}>Show name & venue</button>
                  <button type="button" className="admin-btn danger" disabled={busy} onClick={() => setDisclosure("FORCE_HIDE")}>Hide name & venue</button>
                </div>
                <div className="admin-toolbar">
                  {(detail.arrangement.participants || []).map((p) => (
                    <Link key={p.owner_id} href={`/admin/people/${encodeURIComponent(p.owner_id)}`} className="admin-person">
                      {p.photo_url ? <img className="admin-avatar" src={p.photo_url} alt="" /> : <div className="admin-avatar" />}
                      <span>{p.display_name}<div className="admin-muted" style={{ fontSize: 12 }}>Seat {p.seat}</div></span>
                    </Link>
                  ))}
                </div>
              </>
            )}
            {score && (
              <pre style={{ whiteSpace: "pre-wrap", fontSize: 12, background: "var(--bg)", padding: 12, borderRadius: 12, overflow: "auto" }}>
                {JSON.stringify(score, null, 2)}
              </pre>
            )}
          </div>

          <form className="admin-panel" onSubmit={saveVenue}>
            <h2>Venue (after you call OpenTable)</h2>
            <div className="admin-form">
              <label>Restaurant name</label>
              <input className="admin-input" value={venueName} onChange={(ev) => setVenueName(ev.target.value)} required />
              <label>Address</label>
              <textarea className="admin-textarea" value={venueAddress} onChange={(ev) => setVenueAddress(ev.target.value)} required />
              <button className="admin-btn" type="submit" disabled={busy}>Save venue</button>
            </div>
          </form>

          <form className="admin-panel" onSubmit={confirmBooking}>
            <h2>Reservation confirmation</h2>
            <p className="admin-muted" style={{ marginTop: 0 }}>
              Paste the OpenTable confirmation number after you book for two.
            </p>
            <div className="admin-form">
              <label>Confirmation reference</label>
              <input className="admin-input" value={confirmation} onChange={(ev) => setConfirmation(ev.target.value)} required />
              <button className="admin-btn" type="submit" disabled={busy}>
                Mark booking confirmed
              </button>
              {detail.booking.state && (
                <p className="admin-muted">Current booking: {detail.booking.state}</p>
              )}
            </div>
          </form>
        </div>
      </div>
    </Shell>
  );
}
