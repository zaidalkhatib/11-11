/** Pure preview rules: no account, persistence, or network behavior. */
/** Launch scope (D-017): Dinner only. */
import { allConditionsAccepted, emptyConditionAcceptances, requiredConditionIds } from "./conditions.ts";
export const experiences = ["Dinner"] as const;
export const conversations = [
  "Big ideas",
  "Music & culture",
  "Travel stories",
  "Everyday things",
  "Food",
  "Books & stories",
  "Humor and banter",
  "Work and ambition",
  "Faith and meaning",
  "Sports & games",
  "Art and design",
  "Science & discovery",
] as const;
/** Launch cities — San Diego only for now. */
export const cityOptions = ["San Diego"] as const;
export type Answers = {
  name: string;
  phone: string;
  city: string;
  experiences: string[];
  /** ISO date YYYY-MM-DD. Required; must be 18+. */
  dateOfBirth: string | null;
  energy: number | null;
  conversations: string[];
  note: string;
  traits: Record<string, string[]>;
  photoUri: string;
};
export const emptyAnswers = (): Answers => ({
  name: "",
  phone: "",
  city: "",
  experiences: [],
  dateOfBirth: null,
  energy: null,
  conversations: [],
  note: "",
  traits: {},
  photoUri: "",
});

/** Adult check for onboarding DOB (local calendar date, not identity verification). */
export function ageFromDob(iso: string | null | undefined): number | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const dob = new Date(y, m - 1, d);
  if (dob.getFullYear() !== y || dob.getMonth() !== m - 1 || dob.getDate() !== d) return null;
  const today = new Date();
  let age = today.getFullYear() - y;
  const beforeBirthday =
    today.getMonth() < m - 1 || (today.getMonth() === m - 1 && today.getDate() < d);
  if (beforeBirthday) age -= 1;
  return age;
}

export function isAdultDob(iso: string | null | undefined): boolean {
  const age = ageFromDob(iso);
  return age !== null && age >= 18 && age <= 120;
}

export function formatDobDisplay(iso: string | null | undefined): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const months = [
    "january", "february", "march", "april", "may", "june",
    "july", "august", "september", "october", "november", "december",
  ];
  return `${months[m - 1]} ${d}, ${y}`;
}

export function isoFromParts(year: number, month: number, day: number): string | null {
  const dob = new Date(year, month - 1, day);
  if (dob.getFullYear() !== year || dob.getMonth() !== month - 1 || dob.getDate() !== day) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Scoring / matching keep list. Labels must match questionnaire catalog options.
 * Competitor-inspired items (locality, outing, group role, values scales) map to catalog IDs.
 */
export const personalityQuestions = [
  { key: "gender", section: "The basics", title: "What is your gender?", options: ["Male", "Female", "Non-binary", "Another identity", "Prefer not to say"], helper: "So we can introduce you thoughtfully." },
  { key: "interestedIn", section: "The basics", title: "Who are you open to meeting?", options: ["Men", "Women", "Men and women", "Non-binary people", "Everyone", "Prefer not to say"], helper: "So we know who to introduce you to." },
  { key: "locality", section: "The basics", title: "How local are you to your area?", options: ["Native (from here)", "Local (lived here 7+ years)", "Resident (lived here 0.5–7 years)", "Newcomer (lived here under 6 months)", "Temporary resident (intern, study abroad)", "Traveler"], helper: "Helps us invite you to experiences that fit your roots in the city." },
  { key: "work", section: "The basics", title: "What fills your workday?", options: ["Technology", "Healthcare", "Education", "Business & finance", "Creative work", "Science & engineering", "Law & public service", "Hospitality & service", "Skilled trade", "Entrepreneur", "Student", "Between chapters", "Another field", "Prefer not to say"], helper: "Skip nuance if you’re a student or between chapters — pick the closest fit." },
  { key: "ambition", section: "The basics", title: "What does ambition look like for you?", options: ["Growing in my career", "Creating something of my own", "Learning and personal growth", "Building a balanced life", "Making a difference for others"], max: 2, helper: "Used for soft career fit — not a résumé." },

  { key: "planning", section: "Personality", title: "A plan or a little spontaneity?", options: ["I love a detailed plan", "A loose plan feels right", "I like to decide in the moment", "It depends on the day"], helper: "Think about how you like a day together to unfold." },
  { key: "humor", section: "Personality", title: "What makes you laugh?", options: ["Playful banter", "Dry wit", "Silly, absurd moments", "Clever wordplay", "Relatable everyday stories", "Gentle, wholesome humor"], max: 2, helper: "The kind of laughter you would love to share." },
  { key: "groupRole", section: "Personality", title: "In a group conversation, you usually…", options: ["Keep the conversation moving", "Listen and join when something clicks", "Draw quieter people in", "Switch roles with the group"], helper: "Think about dinner with a few new people." },
  { key: "outingPreference", section: "Personality", title: "Would you rather go out dancing or have a daytime picnic?", options: ["Out dancing / nightlife", "A daytime picnic", "Happy with either"], helper: "A quick read on evening energy vs daytime ease." },
  { key: "socialSetting", section: "Personality", title: "What kind of setting brings you to life?", options: ["A quiet corner", "A small lively table", "A buzzing room", "A dance floor", "It depends on my mood"], helper: "Imagine a place where conversation feels easy." },
  { key: "changeComfort", section: "Personality", title: "How important to you is change?", options: ["I value a steady foundation", "Small changes keep life interesting", "I welcome a new direction", "I like a balance of both"], helper: "Comfort with new chapters — used for soft compatibility." },
  { key: "values", section: "Personality", title: "What do you value most in a partner?", options: ["Kindness", "Honesty", "Curiosity", "Reliability", "Ambition", "Emotional openness", "Independence", "Generosity", "Family connection"], max: 3, helper: "Pick up to three." },

  // Soft-fit Likert statements (1–7). Used for personality distance in matching.
  { key: "likertPurpose", section: "Personality", title: "Humans are born with an innate purpose.", options: ["1", "2", "3", "4", "5", "6", "7"], scale: 7 as const, helper: "How much do you agree? Closer answers help a first dinner feel familiar." },
  { key: "likertEdgyHumor", section: "Personality", title: "I enjoy humor that pushes boundaries.", options: ["1", "2", "3", "4", "5", "6", "7"], scale: 7 as const, helper: "How much do you agree? We match people with a similar sense of edge." },
  { key: "likertFollowRules", section: "Personality", title: "I generally follow the rules.", options: ["1", "2", "3", "4", "5", "6", "7"], scale: 7 as const, helper: "How much do you agree?" },
  { key: "likertDesignerBrands", section: "Personality", title: "Wearing designer brands matters to me.", options: ["1", "2", "3", "4", "5", "6", "7"], scale: 7 as const, helper: "How much do you agree?" },
  { key: "likertHardTalks", section: "Personality", title: "I’m willing to have uncomfortable conversations with people I care about.", options: ["1", "2", "3", "4", "5", "6", "7"], scale: 7 as const, helper: "How much do you agree?" },
  { key: "likertAdventureRisk", section: "Personality", title: "Taking risks in pursuit of adventure is a fundamental part of who I am.", options: ["1", "2", "3", "4", "5", "6", "7"], scale: 7 as const, helper: "How much do you agree?" },

  // Self-portrait scales (1–5). Used for soft personality fit.
  { key: "traitImagination", section: "Personality", title: "has an active imagination", prompt: "I see myself as someone who…", options: ["1", "2", "3", "4", "5"], scale: 5 as const, helper: "How true does this feel?" },
  { key: "traitOutgoing", section: "Personality", title: "is outgoing and sociable", prompt: "I see myself as someone who…", options: ["1", "2", "3", "4", "5"], scale: 5 as const, helper: "How true does this feel?" },
  { key: "traitComposed", section: "Personality", title: "is relaxed and handles stress well", prompt: "I see myself as someone who…", options: ["1", "2", "3", "4", "5"], scale: 5 as const, helper: "How true does this feel?" },
  { key: "traitTrusting", section: "Personality", title: "is trusting", prompt: "I see myself as someone who…", options: ["1", "2", "3", "4", "5"], scale: 5 as const, helper: "How true does this feel?" },
  { key: "traitReserved", section: "Personality", title: "is reserved", prompt: "I see myself as someone who…", options: ["1", "2", "3", "4", "5"], scale: 5 as const, helper: "How true does this feel?" },
  { key: "traitCritical", section: "Personality", title: "tends to find fault with others", prompt: "I see myself as someone who…", options: ["1", "2", "3", "4", "5"], scale: 5 as const, helper: "How true does this feel? Honesty helps us introduce the right people." },

  { key: "religion", section: "Beliefs & values", title: "What do you believe?", options: ["Christian", "Muslim", "Jewish", "Hindu", "Buddhist", "Sikh", "Spiritual", "Agnostic", "Atheist", "Another belief", "Prefer not to say"], helper: "The belief or tradition that feels closest to you today." },
  { key: "faithImportance", section: "Beliefs & values", title: "How important is faith in your life?", options: ["Not important", "A small part", "Somewhat important", "Very important", "Central to my life", "Prefer not to say"], helper: "Think about the place faith has in your everyday choices." },
  { key: "sharedFaith", section: "Beliefs & values", title: "Does sharing a belief matter?", options: ["Open to any belief", "Similar values matter more", "I prefer a shared belief", "A shared belief is essential", "Prefer not to say"], helper: "Think about the beliefs you would want to share with a partner." },
  { key: "ethnicity", section: "Beliefs & values", title: "How do you describe your ethnic background?", options: ["Black or African heritage", "East Asian", "South Asian", "Southeast Asian", "Middle Eastern or North African", "Hispanic or Latino", "White or European heritage", "Indigenous or Native heritage", "Pacific Islander", "Mixed heritage", "Another background", "Prefer not to say"], max: 3, helper: "Your identity is yours to describe." },
  { key: "sharedBackground", section: "Beliefs & values", title: "Does a shared ethnic background matter to you?", options: ["Open to any ethnic background", "Shared culture matters more than ethnicity", "I prefer a shared ethnic background", "A shared ethnic background is important to me", "Prefer not to say"], helper: "A personal preference, not a ranking of anyone’s worth." },
  { key: "politicalOutlook", section: "Beliefs & values", title: "How would you describe your political outlook?", options: ["Democrat", "Republican", "Independent", "Libertarian", "Other", "Prefer not to say"], helper: "Pick the closest fit, or prefer not to say." },
  { key: "politicalFit", section: "Beliefs & values", title: "How much do shared political views matter?", options: ["Very important", "Some common ground matters", "Respectful differences are welcome", "Politics is not central for me", "Prefer not to say"], helper: "Think about how much common ground you need with a partner." },
  { key: "financialStabilityImportance", section: "Beliefs & values", title: "How much does financial stability matter in a partner?", options: ["Not important", "A little", "Somewhat important", "Very important", "Essential"], helper: "About the steadiness you hope for — not anyone’s net worth." },

  { key: "movies", section: "Your world", title: "What’s on movie night?", options: ["Comedy", "Romance", "Drama", "Thriller", "Horror", "Sci-fi & fantasy", "Action", "Documentaries", "Animation", "Not really a movie person"], max: 3, helper: "The genres you would happily put on together." },
  { key: "music", section: "Your world", title: "What’s on your playlist?", options: ["Pop", "Hip-hop & rap", "R&B & soul", "Rock & indie", "Electronic & dance", "Jazz & blues", "Classical", "Country & folk", "Latin", "Arabic", "A little of everything", "I prefer quiet"], max: 3, helper: "The sounds you keep coming back to." },
  { key: "smokingOwn", section: "Your world", title: "Do you smoke or vape?", options: ["No, never", "I used to, not anymore", "Occasionally", "Regularly"], helper: "Your own habits help pair people thoughtfully — not a judgment of worth." },
  { key: "drinkingOwn", section: "Your world", title: "How do you usually drink?", options: ["I do not drink", "Rarely", "Socially now and then", "Regularly with friends", "Most days"], helper: "Think about a typical week, not a special occasion." },
  { key: "pets", section: "Your world", title: "Which animals would you happily share life with?", options: ["Dogs", "Cats", "Small pets", "Birds", "Horses", "Reptiles", "No pets for me", "Open to discovering"], max: 3, helper: "Think about everyday life with animals, not just a cute photo." },

  { key: "selfRating", section: "Attraction", title: "How would you rate your own looks?", options: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "I’d rather not rate myself"], helper: "Be honest — for now this is self-reported." },
  { key: "looksImportance", section: "Attraction", title: "How much do looks matter to you in a partner?", options: ["Personality comes first", "A little", "Personality and looks equally", "Physical attraction matters a lot", "An initial spark is essential"], helper: "If this is high, pairing prefers someone at your rating or higher." },
  { key: "partnerAgeRange", section: "Attraction", title: "What partner ages are you open to?", options: ["Within 2 years of me", "Within 5 years of me", "Within 10 years of me", "Younger than me", "Older than me", "A wide range is fine"], max: 2, helper: "Used with your date of birth so we only introduce people in the ages you’re open to." },

  { key: "relationship", section: "Love & connection", title: "What are you looking for?", options: ["A life partner", "A serious relationship", "Dating with intention", "Something casual", "Exploring what feels right"], helper: "Your intention right now, not a promise about the future." },
  { key: "relationshipStructure", section: "Love & connection", title: "What kind of relationship fits you?", helper: "Think about the agreement you would want to build with a partner.", options: ["Monogamous", "Ethically non-monogamous", "Open to discussing it", "Still exploring", "Prefer not to say"] },
  { key: "haveChildren", section: "Love & connection", title: "Do you have children?", options: ["No", "Yes — they live with me", "Yes — part of the time", "Yes — they don’t live with me", "Prefer not to say"], helper: "Your situation today, separate from what you hope for later." },
  { key: "children", section: "Love & connection", title: "How do children fit into your future?", options: ["I want children", "I may want children", "I do not want children", "I have children and am open to more", "I have children and do not want more", "Still figuring it out", "Prefer not to say"], helper: "Your hopes for family life can change over time." },
  { key: "childrenAlignment", section: "Love & connection", title: "How closely should your family plans align?", helper: "Separate your own hopes from how much flexibility you have with a partner.", options: ["We need to want the same future", "Some flexibility, with an honest conversation", "I am still figuring this out", "Prefer not to say"] },
  { key: "pace", section: "Love & connection", title: "What pace feels good?", options: ["A slow build", "Let it unfold naturally", "I’m intentional from the start", "Follow the spark"], helper: "Imagine the first few weeks of getting to know someone." },
  { key: "communication", section: "Love & connection", title: "When something feels off, you…", options: ["Talk it through right away", "Take time, then talk", "Prefer a gentle check-in", "Find it easier to write first"], helper: "Think about a small misunderstanding with someone you care about." },
  { key: "independence", section: "Love & connection", title: "Together time and your own space?", options: ["Lots of shared time", "A close bond with regular solo time", "Plenty of independence", "Find a rhythm together"], helper: "Imagine a relationship with room for both of you." },
  { key: "smokingFit", section: "Love & connection", title: "How do you feel about a partner smoking or vaping?", helper: "Think about what would feel comfortable in everyday life together.", options: ["I need a smoke-free and vape-free partner", "Occasional use would be okay", "No strong preference", "Prefer not to say"] },
  { key: "drinkingFit", section: "Love & connection", title: "What would feel right around alcohol?", helper: "Think about your comfort with a partner’s drinking, not their worth.", options: ["I want an alcohol-free partner", "Occasional drinking is fine", "Regular social drinking is fine", "No strong preference", "Prefer not to say"] },
  { key: "dealbreakers", section: "Love & connection", title: "What must match?", options: ["Same plans about children", "Smoke- and vape-free", "Alcohol-free", "Same faith", "Monogamous", "Pet-free home", "No children already", "Similar politics", "None of these"], max: 3, helper: "Pick up to three. We’ll never pair you with someone who doesn’t fit them." },
];

export function questionHelper(question: typeof personalityQuestions[number]): string {
  if ("scale" in question && question.scale) {
    return `${question.helper} Tap 1 (strongly disagree) through ${question.scale} (strongly agree).`;
  }
  const max = "max" in question ? question.max : 1;
  const min = "min" in question ? question.min : 1;
  const limit =
    max === 1
      ? "One selection."
      : min === max
        ? `Choose ${max}.`
        : `Up to ${max} selections.`;
  return `${question.helper} ${limit}`;
}
/** Indices 0–6: phone, name, city, code, dob, energy, conversations. */
export const TRAIT_OFFSET = 7;
export const PHOTO_STEP = TRAIT_OFFSET + personalityQuestions.length;
export const QUESTION_COUNT = PHOTO_STEP + 1;
export const onboardingSections = ["The basics", "Personality", "Beliefs & values", "Your world", "Attraction", "Love & connection"] as const;
export function questionSection(index: number): string {
  if (index === PHOTO_STEP) return "Love & connection";
  if (index <= 4) return "The basics";
  if (index === 5 || index === 6) return "Personality";
  return personalityQuestions[index - TRAIT_OFFSET]?.section ?? "The basics";
}
export const onboardingOrder = onboardingSections.flatMap(section => Array.from({length:QUESTION_COUNT},(_,i)=>i).filter(i=>questionSection(i)===section));
export const nextQuestion = (question: number) => onboardingOrder[onboardingOrder.indexOf(question)+1];
export const previousQuestion = (question: number) => onboardingOrder[onboardingOrder.indexOf(question)-1];
/** Format US phone as the user types: (415) 555-0100 or 1 (415) 555-0100. */
export function formatUsPhoneInput(value: string): string {
  const raw = value.replace(/\D/g, "");
  const withCountry = raw.length > 10 && raw.startsWith("1");
  const digits = withCountry ? raw.slice(0, 11) : raw.slice(0, 10);
  const national = withCountry ? digits.slice(1) : digits;
  const prefix = withCountry || digits === "1" ? "1" : "";

  if (!national.length) return prefix;

  let body = "";
  if (national.length < 4) body = `(${national}`;
  else if (national.length < 7) body = `(${national.slice(0, 3)}) ${national.slice(3)}`;
  else body = `(${national.slice(0, 3)}) ${national.slice(3, 6)}-${national.slice(6)}`;

  return prefix ? `${prefix} ${body}` : body;
}

/** US / NANP format check for UI preview — not carrier verification. */
export function isValidUsPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, "");
  const national = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  if (national.length !== 10) return false;
  if (national[0] < "2" || national[3] < "2") return false;
  return true;
}
export function usPhoneWarning(phone: string): string | null {
  if (!phone.trim()) return "Enter a valid US phone number.";
  if (!isValidUsPhone(phone)) return "That doesn’t look like a valid US number. Use 10 digits (or 1 + 10 digits).";
  return null;
}
export function isStepValid(step: number, answers: Answers): boolean {
  switch (step) {
    case 0:
      return isValidUsPhone(answers.phone);
    case 1:
      return (
        answers.name.trim().length >= 1 && answers.name.trim().length <= 30
      );
    case 2:
      return (cityOptions as readonly string[]).includes(answers.city);
    case 3:
      // Code length checked in UI before advance; step stays open for Firebase confirm.
      return true;
    case 4:
      return isAdultDob(answers.dateOfBirth);
    case 5:
      return (
        Number.isInteger(answers.energy) &&
        answers.energy !== null &&
        answers.energy >= 1 &&
        answers.energy <= 5
      );
    case 6:
      return (
        answers.conversations.length >= 2 &&
        answers.conversations.length <= 3 &&
        answers.conversations.every((x) =>
          (conversations as readonly string[]).includes(x),
        )
      );
    default: {
      if (step === PHOTO_STEP) return answers.photoUri.trim().length > 0;
      const q = personalityQuestions[step - TRAIT_OFFSET];
      if (!q) return false;
      const values = answers.traits?.[q.key] ?? [];
      const max = "max" in q ? q.max : 1;
      const min = "min" in q ? q.min : 1;
      return values.length >= min && values.length <= max && new Set(values).size === values.length && values.every(value => (q.options as readonly string[]).includes(value));
    }
  }
}
export const isComplete = (answers: Answers) =>
  Array.from({ length: QUESTION_COUNT }, (_, i) =>
    isStepValid(i, answers),
  ).every(Boolean);
export function toggleChoice(
  values: string[],
  choice: string,
  maximum: number,
): string[] {
  return values.includes(choice)
    ? values.filter((value) => value !== choice)
    : values.length < maximum
      ? [...values, choice]
      : values;
}
export type Stage = "intro" | "questions" | "section" | "review" | "conditions" | "home";
export type Flow = {
  stage: Stage;
  intro: number;
  question: number;
  answers: Answers;
  reviewAfterEdit: boolean;
  conditionsAccepted: Record<string, boolean>;
  /** OTP already confirmed — skip the code step when walking the question list. */
  phoneVerified: boolean;
};
export const initialFlow = (): Flow => ({
  stage: "intro",
  intro: 0,
  question: 0,
  answers: emptyAnswers(),
  reviewAfterEdit: false,
  conditionsAccepted: emptyConditionAcceptances(),
  phoneVerified: false,
});

function skipVerifiedCode(
  step: number | undefined,
  phoneVerified: boolean,
  direction: "next" | "back",
): number | undefined {
  if (step === undefined) return undefined;
  if (!(phoneVerified && step === 3)) return step;
  return direction === "next" ? nextQuestion(3) : previousQuestion(3);
}
export type Action =
  | { type: "next" }
  | { type: "back" }
  | { type: "answer"; patch: Partial<Answers> }
  | { type: "toggleCondition"; id: string }
  | { type: "edit"; question: number }
  | { type: "reset" }
  /** Known phone: skip name/city and land on the code step. */
  | { type: "phoneKnown"; name: string; phone: string }
  /** OTP sent — jump to confirmation code step. */
  | { type: "awaitCode"; phone: string }
  /** New user after OTP — continue at name. */
  | { type: "codeVerifiedNew" }
  /** Returning phone session: skip signup and open home with restored answers. */
  | { type: "returningHome"; name: string; phone: string; answers?: Answers };
export function flowReducer(state: Flow, action: Action): Flow {
  switch (action.type) {
    case "reset":
      return initialFlow();
    case "phoneKnown":
      return {
        ...state,
        stage: "questions",
        question: 3,
        reviewAfterEdit: false,
        answers: {
          ...state.answers,
          name: action.name,
          phone: action.phone,
        },
      };
    case "awaitCode":
      return {
        ...state,
        stage: "questions",
        question: 3,
        reviewAfterEdit: false,
        answers: { ...state.answers, phone: action.phone },
      };
    case "codeVerifiedNew":
      return {
        ...state,
        stage: "questions",
        question: 1,
        reviewAfterEdit: false,
        phoneVerified: true,
      };
    case "returningHome":
      return {
        ...initialFlow(),
        stage: "home",
        phoneVerified: true,
        answers: {
          ...(action.answers ?? emptyAnswers()),
          name: action.name,
          phone: action.phone,
        },
        conditionsAccepted: Object.fromEntries(requiredConditionIds.map((id) => [id, true])),
      };
    case "answer":
      return { ...state, answers: { ...state.answers, ...action.patch } };
    case "toggleCondition":
      return {
        ...state,
        conditionsAccepted: {
          ...state.conditionsAccepted,
          [action.id]: !state.conditionsAccepted[action.id],
        },
      };
    case "edit":
      return action.question >= 0 &&
        action.question < QUESTION_COUNT &&
        (state.stage === "review" || state.stage === "home" || state.stage === "conditions")
        ? {
            ...state,
            stage: "questions",
            question: action.question,
            reviewAfterEdit: true,
          }
        : state;
    case "next":
      if (state.stage === "intro")
        return state.intro < 3
          ? { ...state, intro: state.intro + 1 }
          : { ...state, stage: "questions" };
      if (
        state.stage === "questions" &&
        isStepValid(state.question, state.answers) &&
        state.reviewAfterEdit &&
        isComplete(state.answers)
      )
        return { ...state, stage: "review", reviewAfterEdit: false };
      if (
        state.stage === "questions" &&
        isStepValid(state.question, state.answers)
      ) {
        const upcoming = skipVerifiedCode(nextQuestion(state.question), state.phoneVerified, "next");
        return upcoming === undefined
          ? isComplete(state.answers) ? { ...state, stage: "section" } : state
          : questionSection(upcoming) !== questionSection(state.question)
            ? { ...state, stage: "section" }
            : { ...state, question: upcoming };
      }
      if (state.stage === "section") {
        const upcoming = skipVerifiedCode(nextQuestion(state.question), state.phoneVerified, "next");
        return upcoming === undefined
          ? { ...state, stage: "review" }
          : { ...state, stage: "questions", question: upcoming };
      }
      if (state.stage === "review" && isComplete(state.answers))
        return { ...state, stage: "conditions" };
      if (state.stage === "conditions" && allConditionsAccepted(state.conditionsAccepted))
        return { ...state, stage: "home" };
      return state;
    case "back":
      if (state.stage === "intro")
        return { ...state, intro: Math.max(0, state.intro - 1) };
      if(state.stage === "section") return { ...state, stage: "questions" };
      if (state.stage === "questions") {
        const prior = skipVerifiedCode(previousQuestion(state.question), state.phoneVerified, "back");
        return prior !== undefined
          ? { ...state, question: prior }
          : { ...state, stage: "intro", intro: 3 };
      }
      if (state.stage === "conditions")
        return { ...state, stage: "review" };
      if (state.stage === "review")
        return { ...state, stage: "questions", question: onboardingOrder[onboardingOrder.length - 1] };
      return state;
  }
}
