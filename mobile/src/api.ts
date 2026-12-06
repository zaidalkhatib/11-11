/** API session: Firebase ID token in production; local-dev JWT only on loopback. */
import {
  ApiError,
  createClient,
  createLocalDevSession,
  runLocalDevMatcher,
  type Event,
  type Invitation,
} from "./contracts/client";
import {
  failure,
  prepareAnswers,
  prepareProfile,
  savePreparedAnswers,
  saveProfile,
  selectScheduledEvent,
  type Client,
} from "./contracts/preview-adapter";
import { clearAuthSession, deleteFirebaseAccount, getAuthIdToken, refreshAuthIdToken, signOutSession } from "./auth";
import { isFirebaseConfigured } from "./firebase";
import { isAdultDob, isValidUsPhone, type Answers } from "./onboarding";
import { hydrateAnswersFromServer } from "./answers-hydrate.ts";
import { Platform } from "react-native";

export type { Event, Client, Invitation };
export { failure, prepareAnswers, prepareProfile, savePreparedAnswers, saveProfile, selectScheduledEvent, runLocalDevMatcher };
export { hydrateAnswersFromServer };

const DEFAULT_BASE = "http://127.0.0.1:8080";

let accessToken: string | null = null;
let client: Client | null = null;

export function apiBaseUrl(): string {
  return (process.env.EXPO_PUBLIC_API_BASE_URL ?? DEFAULT_BASE).replace(/\/$/, "");
}

function isLoopbackApi(): boolean {
  const base = apiBaseUrl();
  return base.includes("127.0.0.1") || base.includes("localhost");
}

async function tokenProvider(): Promise<string> {
  if (isFirebaseConfigured()) {
    const fresh = (await refreshAuthIdToken()) ?? getAuthIdToken();
    if (fresh) {
      accessToken = fresh;
      return fresh;
    }
  }
  return accessToken ?? "";
}

function buildClient(token: string): Client {
  accessToken = token;
  client = createClient(apiBaseUrl(), tokenProvider, fetch, {
    allowInsecureLocalhost: isLoopbackApi(),
  });
  return client;
}

/** Use after Firebase phone sign-in. */
export async function ensureFirebaseSession(): Promise<Client> {
  const token = (await refreshAuthIdToken()) ?? getAuthIdToken();
  if (!token) throw new Error("FIREBASE_SESSION_EMPTY");
  return buildClient(token);
}

export async function ensureSession(subject?: string): Promise<Client> {
  if (client && accessToken) return client;

  if (isFirebaseConfigured() && (getAuthIdToken() || (await refreshAuthIdToken()))) {
    return ensureFirebaseSession();
  }

  // Production Railway has no local-dev routes — require Firebase.
  if (!isLoopbackApi()) {
    throw new Error("FIREBASE_SIGN_IN_REQUIRED");
  }

  const session = await createLocalDevSession(apiBaseUrl(), fetch, subject ? { subject } : {});
  if (!session.accessToken) throw new Error("LOCAL_DEV_SESSION_EMPTY");
  return buildClient(session.accessToken);
}

export function clearSession(): void {
  accessToken = null;
  client = null;
  clearAuthSession();
}

/** Clear API session and sign out of Firebase Auth. */
export async function logoutSession(): Promise<void> {
  accessToken = null;
  client = null;
  await signOutSession();
}

/** Erase Railway profile/answers (if any), then delete the Firebase Auth user. */
export async function deleteAccount(): Promise<void> {
  // Server wipe first while the bearer token is still valid.
  if (getAuthIdToken() || (await refreshAuthIdToken()) || accessToken) {
    const api = await ensureSession();
    await api.deleteAccount();
  }
  await deleteFirebaseAccount();
  accessToken = null;
  client = null;
}

/** Old production catalogs used a left–right spectrum; map party labels when needed. */
const POLITICAL_LEGACY: Record<string, string> = {
  Democrat: "Left-leaning",
  Republican: "Right-leaning",
  Independent: "Independent or mixed",
  Libertarian: "Independent or mixed",
  Other: "Not politically engaged",
  "Prefer not to say": "Prefer not to say",
};

function adaptTraitsForCatalog(
  catalog: { questions: { id: string; options: { label: string }[] }[] },
  traits: Record<string, string[]>,
): Record<string, string[]> {
  const byId = new Map(catalog.questions.map((q) => [q.id, q]));
  const out: Record<string, string[]> = {};
  for (const [id, labels] of Object.entries(traits)) {
    const q = byId.get(id);
    if (!q || !labels.length) continue;
    const optionLabels = new Set(q.options.map((o) => o.label));
    const mapped = labels.map((label) => {
      if (optionLabels.has(label)) return label;
      if (id === "politicalOutlook" && POLITICAL_LEGACY[label] && optionLabels.has(POLITICAL_LEGACY[label])) {
        return POLITICAL_LEGACY[label];
      }
      return null;
    });
    if (mapped.every((m) => m !== null)) out[id] = mapped as string[];
  }
  return out;
}

export function previewFromAnswers(answers: Answers) {
  return {
    name: answers.name,
    energy: answers.energy,
    conversations: answers.conversations,
    chemistry: "",
    traits: answers.traits,
  };
}

function remotePhotoUrl(answers: Answers): string | null {
  const uri = answers.photoUri.trim();
  if (uri.startsWith("https://") || uri.startsWith("http://")) return uri;
  return null;
}

export async function createProfileAndAnswers(answers: Answers) {
  const api = await ensureSession(
    isFirebaseConfigured() ? undefined : `mobile-${answers.phone.replace(/\D/g, "").slice(-10) || "anon"}`,
  );
  const catalog = await api.questionnaire();
  const dob = isAdultDob(answers.dateOfBirth) ? answers.dateOfBirth : null;
  if (!dob) return { state: "blocked" as const, code: "AGE_REQUIRED" };
  let expectedVersion: number | null = null;
  try {
    expectedVersion = (await api.profile()).version;
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) return failure(error);
  }
  const digits = answers.phone.replace(/\D/g, "");
  const national = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  const phoneE164 = national.length === 10 ? `+1${national}` : null;
  const profileUpdate = prepareProfile(
    previewFromAnswers(answers),
    dob,
    expectedVersion,
    remotePhotoUrl(answers),
    phoneE164,
  );
  const saved = await saveProfile(api, profileUpdate);
  if (saved.state !== "acknowledged") return saved;
  const snapshot = await api.answers();
  const consented = new Set(catalog.questions.filter((q) => q.sensitive).map((q) => q.id));
  const preview = previewFromAnswers(answers);
  preview.traits = adaptTraitsForCatalog(catalog, answers.traits);
  const plan = prepareAnswers(catalog, preview, consented);
  const batch = await savePreparedAnswers(api, plan, snapshot);
  return batch;
}

/** Persist You-tab edits to the same profile + answers endpoints. */
export async function updateProfileAndAnswers(answers: Answers) {
  return createProfileAndAnswers(answers);
}

export async function registerPushToken(token: string): Promise<void> {
  if (!token.trim()) return;
  const api = await ensureSession();
  await api.savePushToken({
    token: token.trim(),
    platform: Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : "web",
  });
}

export async function fetchDinnerEvents(): Promise<Event[]> {
  const api = await ensureSession();
  return api.events();
}

export async function joinEvent(eventId: string): Promise<{ state: "INTEREST_RECORDED"; bookingConfirmed: false }> {
  const api = await ensureSession();
  const events = await api.events();
  selectScheduledEvent(events, eventId);
  return api.join(eventId);
}

export async function leaveEvent(eventId: string): Promise<void> {
  const api = await ensureSession();
  await api.leave(eventId);
}

export async function fetchInterests(): Promise<string[]> {
  const api = await ensureSession();
  return api.interests();
}

export async function fetchInvitations(): Promise<Invitation[]> {
  const api = await ensureSession();
  return api.invitations();
}

export async function triggerMatcher(): Promise<{ pairsCreated: number }> {
  if (!isLoopbackApi()) return { pairsCreated: 0 };
  return runLocalDevMatcher(apiBaseUrl());
}

/** After Firebase sign-in (or local-dev), load profile + answers if they already exist. */
export async function tryReturningLogin(
  phone: string,
): Promise<{ name: string; answers: Answers } | null> {
  if (!isValidUsPhone(phone)) return null;
  const digits = phone.replace(/\D/g, "");
  const national = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  try {
    const api = isFirebaseConfigured() && getAuthIdToken()
      ? await ensureFirebaseSession()
      : await ensureSession(`mobile-${national}`);
    const profile = await api.profile();
    if (!profile?.displayName?.trim()) return null;
    const [catalog, snapshot] = await Promise.all([api.questionnaire(), api.answers()]);
    const answers = hydrateAnswersFromServer(catalog, profile, snapshot, phone);
    return { name: profile.displayName.trim(), answers };
  } catch {
    return null;
  }
}
