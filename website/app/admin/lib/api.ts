"use client";

const KEY = "eleven_admin_key";

export function getAdminKey(): string {
  if (typeof window === "undefined") return "";
  return sessionStorage.getItem(KEY) || "";
}

export function setAdminKey(key: string) {
  sessionStorage.setItem(KEY, key.trim());
}

export function clearAdminKey() {
  sessionStorage.removeItem(KEY);
}

export class AdminApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export async function adminFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const key = getAdminKey();
  if (!key) throw new AdminApiError(401, "ADMIN_UNAUTHORIZED");
  const res = await fetch(`/api/ops/${path.replace(/^\//, "")}`, {
    ...init,
    headers: {
      Accept: "application/json",
      "X-Admin-Key": key,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers || {}),
    },
    cache: "no-store",
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { code: text || "UNKNOWN" };
  }
  if (!res.ok) {
    const code = typeof data === "object" && data && "code" in data
      ? String((data as { code: unknown }).code)
      : `HTTP_${res.status}`;
    throw new AdminApiError(res.status, code);
  }
  return data as T;
}

export type Overview = {
  people: number;
  registeredComplete: number;
  incomplete: number;
  openEvents: number;
  activeMatches: number;
  phoneBans: number;
};

export type PersonRow = {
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

export type EventRow = {
  id: string;
  title: string;
  cityCode: string;
  neighborhood: string;
  timeZone: string;
  startsAt: string;
  endsAt: string;
  interestOpen: boolean;
  interestCount: number;
  arrangementState: string | null;
  bookingState: string | null;
  venueName: string | null;
};
