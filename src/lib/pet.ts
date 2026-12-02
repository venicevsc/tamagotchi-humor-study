// Study pet rules. Pure functions only (no React, no database), so they are easy
// to test and the same code decides the mood on the server and in the browser.
//
// Nothing about the pet's health is stored. It is worked out by replaying the
// participant's recent captions (study_caption_navigation_events) in order:
//
//   * Feed it by doing studies. Every caption you move past is a meal. Go 72 hours
//     without one and the pet starves.
//   * Don't skip too fast. A caption skipped in under a second without a like or
//     dislike costs 10 HP straight away, and a careful one wins 10 back. Five
//     skipped in a row and it throws up. Ten in a row and it dies. Liking or
//     disliking a caption is an answer, not a skip, so it never costs HP.
//   * A dead pet is not gone for good, but it is not one caption away either: it
//     needs 10 careful captions in a row, and a rushed one starts the count again.
//   * Each caption counts once. Seeing one again after it has fed the pet, or after
//     rating it earlier, changes nothing: no HP, no food, no revival progress.
//
// The one-second line comes from the real navigation events in the course copy of
// the database (51,576 of them). The median time on a caption there is over two
// seconds, so ordinary rating stays clear of it.
//
// In the types below a "vote" means one of these caption meals.

/** Fullness is shown to the player as HP out of this many. */
export const PET_MAX_HP = 100;

export const PET_RULES = {
  /** Hours without a vote before each stage. */
  peckishAfterHours: 12,
  hungryAfterHours: 24,
  starvingAfterHours: 48,
  /** At this point the pet has starved. */
  goneAfterHours: 72,
  /** A vote faster than this was rushed. */
  fastVoteMs: 1000,
  /** The pet is sick when this many of its last `windowSize` votes were rushed. */
  windowSize: 5,
  sickFastCount: 5,
  /** Rush damage and sickness are forgotten after this long without a vote. */
  sickMemoryMs: 10 * 60 * 1000,
  /** HP lost for each rushed vote and won back by each careful one. 10 rushed in a row = dead. */
  rushedFullnessCost: 10,
  /** How many careful votes in a row a dead pet needs to come back. */
  reviveNeeded: 10,
  /** How many recent votes the page loads and the rules replay. */
  historyLimit: 300,
  /** From this many rushed votes the pet looks queasy, a warning before it throws up. */
  queasyFastCount: 3,
} as const;

export type PetMood = "happy" | "peckish" | "hungry" | "starving" | "sick" | "gone";
export type PetDeathCause = "starved" | "rushed";

export type PetVote = {
  /** When the vote was cast (ISO string or epoch ms). */
  at: string | number;
  /** How long the participant looked before voting. null when unknown. */
  timeToVoteMs: number | null;
  /**
   * The participant liked or disliked this caption before moving on. That is a real
   * answer, so it is never rushed however quickly they gave it. Only skipping
   * through without reacting can make the pet sick.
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
};

export type PetState = {
  mood: PetMood;
  /** HP: 100 = just fed, 0 = dead. */
  fullness: number;
  hoursSinceFed: number;
  /** True while the pet is dead. */
  isGone: boolean;
  isSick: boolean;
  /** How many of the latest votes were rushed. */
  rushedVotes: number;
  /** Why the pet is dead, or null while it is alive. */
  cause: PetDeathCause | null;
  /** While dead: careful votes so far and how many are needed. */
  revival: { progress: number; needed: number } | null;
  /** Times this pet has died in the history that was replayed. */
  deaths: number;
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

/** A caption is rushed when it was skipped past quickly without a like or dislike. */
export function isRushedVote(vote: { timeToVoteMs: number | null; rated?: boolean }): boolean {
  return vote.rated !== true && isRushed(vote.timeToVoteMs);
}

/**
 * Has this caption already had its one turn? True when it was rated before the
 * loaded history, or already fed the pet within it.
 */
export function hasAlreadyCounted(input: PetInput, captionId: string): boolean {
  if (input.settledCaptionIds?.includes(captionId)) return true;
  return sortedVotes(input).some((vote) => vote.captionId === captionId && !isRushedVote(vote));
}

export function computePetState(input: PetInput, now: string | number | Date = Date.now()): PetState {
  const nowMs = now instanceof Date ? now.getTime() : toMs(now);
  const goneMs = PET_RULES.goneAfterHours * HOUR_MS;

  let alive = true;
  let lastFedMs = toMs(input.adoptedAt);
  let lastVoteMs: number | null = null;
  let debt = 0;
  let deaths = 0;
  let cause: PetDeathCause | null = null;
  let progress = 0;
  // Votes since the pet last came to life, for the sickness check.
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
    if (vote.captionId) {
      if (counted.has(vote.captionId)) continue;
      // A skipped caption has not had its turn yet: reading it later still counts.
      if (!isRushedVote(vote)) counted.add(vote.captionId);
    }

    if (alive && vote.at - lastFedMs >= goneMs) die("starved");

    if (alive) {
      if (lastVoteMs !== null && vote.at - lastVoteMs > PET_RULES.sickMemoryMs) debt = 0;
      debt = Math.max(0, debt + (isRushedVote(vote) ? 1 : -1) * PET_RULES.rushedFullnessCost);
      lastFedMs = vote.at;
      lastVoteMs = vote.at;
      lifeVotes.push(vote);
      if (PET_MAX_HP - debt <= 0) die("rushed");
    } else {
      // A dead pet needs careful captions in a row. A rushed one starts over.
      progress = isRushedVote(vote) ? 0 : progress + 1;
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
    };
  }

  const fedFullness = Math.max(0, Math.round(PET_MAX_HP * (1 - hoursSinceFed / PET_RULES.goneAfterHours)));
  const rushDebt = lastVoteMs !== null && nowMs - lastVoteMs > PET_RULES.sickMemoryMs ? 0 : debt;
  const fullness = Math.max(0, fedFullness - rushDebt);

  // A rushed vote only counts for `sickMemoryMs` after it was cast.
  const recent = lifeVotes.slice(-PET_RULES.windowSize);
  const rushedVotes = recent.filter((vote) => isRushedVote(vote) && nowMs - vote.at <= PET_RULES.sickMemoryMs).length;
  const isSick = recent.length >= PET_RULES.windowSize && rushedVotes >= PET_RULES.sickFastCount;

  let mood: PetMood;
  if (isSick) mood = "sick";
  else if (hoursSinceFed >= PET_RULES.starvingAfterHours) mood = "starving";
  else if (hoursSinceFed >= PET_RULES.hungryAfterHours) mood = "hungry";
  else if (hoursSinceFed >= PET_RULES.peckishAfterHours) mood = "peckish";
  else mood = "happy";

  return { mood, fullness, hoursSinceFed, isGone: false, isSick, rushedVotes, cause: null, revival: null, deaths };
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
