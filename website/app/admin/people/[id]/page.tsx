"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Shell } from "../../components/Shell";
import { AdminApiError, adminFetch, getAdminKey } from "../../lib/api";

type Detail = {
  person: {
    ownerId: string;
    displayName: string;
    phoneE164: string | null;
    photoUrl: string | null;
    dateOfBirth: string | null;
    suspended: boolean;
    identityVerified: boolean;
    registeredComplete: boolean;
    interestCount: number;
    matchCount: number;
  };
  answers: Record<string, { version: number; status: string; choices: string[]; sensitiveConsent: boolean }>;
  interests: Array<Record<string, unknown>>;
  arrangements: Array<Record<string, unknown>>;
};

export default function PersonDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const ownerId = decodeURIComponent(id);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    if (!getAdminKey()) {
      router.replace("/admin");
      return;
    }
    adminFetch<Detail>(`people/${encodeURIComponent(ownerId)}`)
      .then(setDetail)
      .catch((err) => setError(err instanceof AdminApiError ? err.code : "Failed to load"));
  }, [ownerId, router]);

  useEffect(() => { load(); }, [load]);

  async function act(path: string, method: string, confirmMsg?: string) {
    if (confirmMsg && !window.confirm(confirmMsg)) return;
    setBusy(true);
    setError("");
    try {
      await adminFetch(path, { method });
      if (method === "DELETE" && path.startsWith("people/")) {
        router.push("/admin/people");
        return;
      }
      load();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.code : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  if (!detail && !error) {
    return <Shell><p className="admin-muted">Loading…</p></Shell>;
  }
  if (!detail) {
    return <Shell><p className="admin-error">{error}</p><Link href="/admin/people">Back</Link></Shell>;
  }

  const p = detail.person;
  return (
    <Shell>
      <p className="admin-muted" style={{ marginBottom: 8 }}>
        <Link href="/admin/people">← People</Link>
      </p>
      <div className="admin-toolbar" style={{ alignItems: "flex-start" }}>
        {p.photoUrl
          ? <img className="admin-avatar lg" src={p.photoUrl} alt="" />
          : <div className="admin-avatar lg" />}
        <div style={{ flex: 1 }}>
          <h1 className="admin-h1" style={{ marginBottom: 4 }}>{p.displayName}</h1>
          <p className="admin-lead" style={{ marginBottom: 12 }}>
            {p.phoneE164 || "No phone on file"} · DOB {p.dateOfBirth || "—"}
          </p>
          <div className="admin-toolbar">
            {p.suspended
              ? <span className="admin-pill danger">Suspended</span>
              : <span className="admin-pill ok">Active</span>}
            {p.registeredComplete
              ? <span className="admin-pill ok">Registered</span>
              : <span className="admin-pill warn">Incomplete</span>}
            {p.identityVerified
              ? <span className="admin-pill ok">Verified</span>
              : <span className="admin-pill">Unverified</span>}
          </div>
        </div>
      </div>
      {error && <p className="admin-error">{error}</p>}
      <div className="admin-toolbar">
        {p.suspended
          ? <button type="button" className="admin-btn" disabled={busy} onClick={() => act(`people/${encodeURIComponent(ownerId)}/unsuspend`, "POST")}>Unsuspend</button>
          : <button type="button" className="admin-btn ghost" disabled={busy} onClick={() => act(`people/${encodeURIComponent(ownerId)}/suspend`, "POST")}>Suspend</button>}
        {p.phoneE164 && (
          <button
            type="button"
            className="admin-btn danger"
            disabled={busy}
            onClick={async () => {
              if (!window.confirm(`Ban ${p.phoneE164} and suspend this profile?`)) return;
              setBusy(true);
              try {
                await adminFetch("phone-bans", {
                  method: "POST",
                  body: JSON.stringify({ phoneE164: p.phoneE164, reason: `Banned from profile ${p.displayName}` }),
                });
                load();
              } catch (err) {
                setError(err instanceof AdminApiError ? err.code : "Ban failed");
              } finally {
                setBusy(false);
              }
            }}
          >
            Ban phone number
          </button>
        )}
        <button
          type="button"
          className="admin-btn danger"
          disabled={busy}
          onClick={() => act(`people/${encodeURIComponent(ownerId)}`, "DELETE", `Permanently delete ${p.displayName}?`)}
        >
          Delete account
        </button>
      </div>

      <div className="admin-split">
        <div className="admin-panel">
          <h2>Answers</h2>
          {Object.keys(detail.answers).length === 0 && <p className="admin-muted">No answers yet.</p>}
          {Object.entries(detail.answers).map(([qid, answer]) => (
            <div className="admin-answer" key={qid}>
              <strong>{qid}</strong>
              {answer.status} · {answer.choices.join(", ") || "—"}
            </div>
          ))}
        </div>
        <div>
          <div className="admin-panel">
            <h2>Events interested</h2>
            {detail.interests.length === 0 && <p className="admin-muted">None</p>}
            {detail.interests.map((i) => (
              <div key={String(i.event_id)} style={{ marginBottom: 10 }}>
                <Link href={`/admin/events/${i.event_id}`}>{String(i.title)}</Link>
                <div className="admin-muted" style={{ fontSize: 13 }}>
                  {String(i.neighborhood)} · {String(i.starts_at)}
                </div>
              </div>
            ))}
          </div>
          <div className="admin-panel">
            <h2>Matches</h2>
            {detail.arrangements.length === 0 && <p className="admin-muted">None</p>}
            {detail.arrangements.map((a) => (
              <div key={String(a.arrangement_id)} style={{ marginBottom: 10 }}>
                <Link href={`/admin/events/${a.event_id}`}>{String(a.title)}</Link>
                <div className="admin-muted" style={{ fontSize: 13 }}>
                  {String(a.state)} · with {String(a.partner_names || "—")} · reveal {String(a.disclosure_override)}
                </div>
              </div>
            ))}
          </div>
          <div className="admin-panel">
            <h2>Ids</h2>
            <dl className="admin-kv">
              <div><dt>Owner</dt><dd style={{ wordBreak: "break-all" }}>{p.ownerId}</dd></div>
            </dl>
          </div>
        </div>
      </div>
    </Shell>
  );
}
