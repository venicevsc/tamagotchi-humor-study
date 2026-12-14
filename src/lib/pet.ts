// Study pet rules. Pure functions only (no React, no database), so they are easy
// to test and the same code decides the mood on the server and in the browser.
//
// Nothing about the pet's health is stored. It is worked out by replaying the
// participant's recent captions (study_caption_navigation_events) in order. Every
// caption you move past is one of three things:
//
//   * RATED: you took at least a second on a caption and liked or disliked it, and
//     it had not been rated before. This is the only thing that helps the pet: it
//     wins back 10 HP and counts as a meal. Go 72 hours without one and it starves.
//   * RUSHED: you moved past a caption in under a second, rated or not. Tapping
//     like and next without reading is not a real answer. It costs 10 HP. Five in a
//     row and the pet throws up. Ten in a row and it dies.
//   * NEITHER: you skipped a caption slowly without rating it, or came back to one
//     that was already rated. Nothing happens: no HP gained, none lost.
//
// A dead pet is not gone for good, but it is not one caption away either: it needs
// 10 newly rated captions in a row. A rushed one starts the count again; a slow
// skip neither helps nor resets it.
//
// Each caption can feed the pet once. And if every caption in the open studies has
// been rated there is nothing left to do, so the pet rests: it cannot starve or die.
//
// The one-second line comes from the real navigation events in the course copy of
// the database (51,576 of them). The median time on a caption there is over two
// seconds, so ordinary reading stays clear of it.
//
// In the types below a "vote" means one caption the participant moved past.

/** Fullness is shown to the player as HP out of this many. */
export const PET_MAX_HP = 100;

export const PET_RULES = {
  /** Hours without a new rating before each stage. */
  peckishAfterHours: 12,
  hungryAfterHours: 24,
  starvingAfterHours: 48,
  /** At this point the pet has starved. */
  goneAfterHours: 72,
  /** Moving past a caption faster than this is rushing, rated or not. */
  fastVoteMs: 1000,
  /** The pet is sick when this many of its last `windowSize` counted votes were rushed. */
  windowSize: 5,
  sickFastCount: 5,
  /** Rush damage and sickness are forgotten after this long without a counted vote. */
  sickMemoryMs: 10 * 60 * 1000,
  /** HP lost for each rushed skip and won back by each new rating. 10 rushed in a row = dead. */
  rushedFullnessCost: 10,
  /** How many newly rated captions in a row a dead pet needs to come back. */
  reviveNeeded: 10,
  /** How many recent votes the page loads and the rules replay. */
  historyLimit: 300,
  /** From this many rushed skips the pet looks queasy, a warning before it throws up. */
  queasyFastCount: 3,
  /** At or below this much HP (while alive) the pet is in danger and the page says so. */
  lowHp: 30,
} as const;

export type PetMood = "happy" | "peckish" | "hungry" | "starving" | "sick" | "gone";
export type PetDeathCause = "starved" | "rushed";

export type PetVote = {
  /** When the participant moved past the caption (ISO string or epoch ms). */
  at: string | number;
  /** How long they looked before moving on. null when unknown. */
  timeToVoteMs: number | null;
  /**
   * The participant had liked or disliked this caption when they moved on. Only a
   * rating helps the pet, and a rated caption can never count as rushed.
   */
  rated?: boolean;
  /** Which caption it was, so the same one is not counted twice. */
  captionId?: string;
};

export type PetInput = {
  adoptedAt: string | number;
  /** Recent votes in any order. */
  votes: readonly PetVote[];
  /** Captions rated before the loaded history began; they never count again. */
  settledCaptionIds?: readonly string[];
  /** Every caption in the open studies is rated: nothing left to do, so the pet rests. */
  resting?: boolean;
};

/** The pieces of a page snapshot the rules need. */
export function petInputFrom(snapshot: {
  adoptedAt: string | number;
  votes: readonly PetVote[];
  settledCaptionIds?: readonly string[];
  resting?: boolean;
}): PetInput {
  return {
    adoptedAt: snapshot.adoptedAt,
    votes: snapshot.votes,
    settledCaptionIds: snapshot.settledCaptionIds,
    resting: snapshot.resting,
  };
}

export type PetState = {
  mood: PetMood;
  /** HP: 100 = just fed, 0 = dead. */
  fullness: number;
  hoursSinceFed: number;
  /** True while the pet is dead. */
  isGone: boolean;
  isSick: boolean;
  /** How many of the latest counted votes were rushed. */
  rushedVotes: number;
  /** Why the pet is dead, or null while it is alive. */
  cause: PetDeathCause | null;
  /** While dead: new ratings so far and how many are needed. */
  revival: { progress: number; needed: number } | null;
  /** Times this pet has died in the history that was replayed. */
  deaths: number;
  /** True when there is nothing left to rate, so the pet cannot starve or die. */
  resting: boolean;
  /** Alive but at or below the low-HP line. */
  isLow: boolean;
};

const HOUR_MS = 60 * 60 * 1000;

function toMs(value: string | number): number {
  return typeof value === "number" ? value : Date.parse(value);
}

type ReplayVote = { at: number; timeToVoteMs: number | null; rated: boolean; captionId?: string };

function sortedVotes(input: PetInput): ReplayVote[] {
  const adoptedMs = toMs(input.adoptedAt);
  return input.votes
    .map((vote) => ({
      at: toMs(vote.at),
      timeToVoteMs: vote.timeToVoteMs,
      rated: vote.rated === true,
      captionId: vote.captionId,
    }))
    // Captions from before adoption can neither feed nor hurt this pet.
    .filter((vote) => Number.isFinite(vote.at) && vote.at >= adoptedMs)
    .sort((a, b) => a.at - b.at)
    .slice(-PET_RULES.historyLimit);
}

export function isRushed(timeToVoteMs: number | null): boolean {
  return timeToVoteMs !== null && Number.isFinite(timeToVoteMs) && timeToVoteMs < PET_RULES.fastVoteMs;
}

/** Moving past a caption too fast is rushing, whether or not it was rated on the way. */
export function isRushedVote(vote: { timeToVoteMs: number | null }): boolean {
  return isRushed(vote.timeToVoteMs);
}

/** What moving past a caption does to the pet. */
export type PassKind = "rated" | "rushed" | "neither";

export function passKind(vote: { timeToVoteMs: number | null; rated?: boolean }): PassKind {
  if (isRushed(vote.timeToVoteMs)) return "rushed";
  return vote.rated === true ? "rated" : "neither";
}

/**
 * Has this caption already had its one turn? True when it was rated before the
 * loaded history, or already fed the pet within it.
 */
export function hasAlreadyCounted(input: PetInput, captionId: string): boolean {
  if (input.settledCaptionIds?.includes(captionId)) return true;
  return sortedVotes(input).some((vote) => vote.captionId === captionId && vote.rated);
}

export function computePetState(input: PetInput, now: string | number | Date = Date.now()): PetState {
  const nowMs = now instanceof Date ? now.getTime() : toMs(now);
  const goneMs = PET_RULES.goneAfterHours * HOUR_MS;

  // Nothing left to rate: the pet rests, safe and full.
  if (input.resting) {
    return {
      mood: "happy",
      fullness: PET_MAX_HP,
      hoursSinceFed: 0,
      isGone: false,
      isSick: false,
      rushedVotes: 0,
      cause: null,
      revival: null,
      deaths: 0,
      resting: true,
      isLow: false,
    };
  }

  let alive = true;
  let lastFedMs = toMs(input.adoptedAt);
  let lastVoteMs: number | null = null;
  let debt = 0;
  let deaths = 0;
  let cause: PetDeathCause | null = null;
  let progress = 0;
  // Counted votes since the pet last came to life, for the sickness check.
  let lifeVotes: ReplayVote[] = [];

  const die = (why: PetDeathCause) => {
    alive = false;
    cause = why;
    deaths += 1;
    progress = 0;
    debt = 0;
    lifeVotes = [];
  };

  // Captions that have had their turn.
  const counted = new Set<string>(input.settledCaptionIds);

  for (const vote of sortedVotes(input)) {
    const kind = passKind(vote);

    // A caption that was already rated changes nothing, whichever way it is passed.
    if (vote.captionId && counted.has(vote.captionId)) continue;
    // A slow, unrated skip changes nothing either: it neither helps nor hurts.
    if (kind === "neither") continue;
    // A rating uses the caption up even when rushed, so it can't be redone for HP.
    if (vote.rated && vote.captionId) counted.add(vote.captionId);

    if (alive && vote.at - lastFedMs >= goneMs) die("starved");

    if (alive) {
      if (lastVoteMs !== null && vote.at - lastVoteMs > PET_RULES.sickMemoryMs) debt = 0;
      debt = Math.max(0, debt + (kind === "rushed" ? 1 : -1) * PET_RULES.rushedFullnessCost);
      // Only a new rating feeds the pet. Rushing does not.
      if (kind === "rated") lastFedMs = vote.at;
      lastVoteMs = vote.at;
      lifeVotes.push(vote);
      if (PET_MAX_HP - debt <= 0) die("rushed");
    } else {
      // A dead pet needs new ratings in a row. A rushed skip starts over.
      progress = kind === "rated" ? progress + 1 : 0;
      if (progress >= PET_RULES.reviveNeeded) {
        alive = true;
        cause = null;
        progress = 0;
        debt = 0;
        lastFedMs = vote.at;
        lastVoteMs = vote.at;
        lifeVotes = [];
      }
    }
  }

  if (alive && nowMs - lastFedMs >= goneMs) die("starved");

  const hoursSinceFed = Math.max(0, (nowMs - lastFedMs) / HOUR_MS);

  if (!alive) {
    return {
      mood: "gone",
      fullness: 0,
      hoursSinceFed,
      isGone: true,
      isSick: false,
      rushedVotes: 0,
      cause,
      revival: { progress, needed: PET_RULES.reviveNeeded },
      deaths,
      resting: false,
      isLow: false,
    };
  }

  const fedFullness = Math.max(0, Math.round(PET_MAX_HP * (1 - hoursSinceFed / PET_RULES.goneAfterHours)));
  const rushDebt = lastVoteMs !== null && nowMs - lastVoteMs > PET_RULES.sickMemoryMs ? 0 : debt;
  const fullness = Math.max(0, fedFullness - rushDebt);

  // A rushed skip only counts for `sickMemoryMs` after it happened.
  const recent = lifeVotes.slice(-PET_RULES.windowSize);
  const rushedVotes = recent.filter((vote) => isRushedVote(vote) && nowMs - vote.at <= PET_RULES.sickMemoryMs).length;
  const isSick = recent.length >= PET_RULES.windowSize && rushedVotes >= PET_RULES.sickFastCount;

  let mood: PetMood;
  if (isSick) mood = "sick";
  else if (hoursSinceFed >= PET_RULES.starvingAfterHours) mood = "starving";
  else if (hoursSinceFed >= PET_RULES.hungryAfterHours) mood = "hungry";
  else if (hoursSinceFed >= PET_RULES.peckishAfterHours) mood = "peckish";
  else mood = "happy";

  return {
    mood,
    fullness,
    hoursSinceFed,
    isGone: false,
    isSick,
    rushedVotes,
    cause: null,
    revival: null,
    deaths,
    resting: false,
    isLow: fullness <= PET_RULES.lowHp,
  };
}

export type PetEvent = "none" | "threw-up" | "recovered" | "died" | "reviving" | "setback" | "revived";

/**
 * Adds one new vote and says what just happened to the pet, so the page can play
 * the right animation. `now` is when the vote was cast.
 */
export function applyVote(
  input: PetInput,
  vote: PetVote,
  now: string | number | Date = Date.now()
): { input: PetInput; state: PetState; event: PetEvent } {
  const nowMs = now instanceof Date ? now.getTime() : toMs(now);
  const before = computePetState(input, nowMs);
  const next: PetInput = {
    adoptedAt: input.adoptedAt,
    settledCaptionIds: input.settledCaptionIds,
    resting: input.resting,
    votes: [...sortedVotes(input), vote].slice(-PET_RULES.historyLimit),
  };
  const state = computePetState(next, nowMs);

  let event: PetEvent = "none";
  if (!before.isGone && state.isGone) event = "died";
  else if (before.isGone && !state.isGone) event = "revived";
  else if (before.isGone && state.isGone) {
    const was = before.revival?.progress ?? 0;
    const is = state.revival?.progress ?? 0;
    if (is > was) event = "reviving";
    else if (is < was) event = "setback";
  } else if (!before.isSick && state.isSick) event = "threw-up";
  else if (before.isSick && !state.isSick) event = "recovered";

  return { input: next, state, event };
}
