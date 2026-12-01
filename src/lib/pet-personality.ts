// A personality changes how the pet talks, nothing else, so it can never make the
// pet easier or harder to keep alive. Pure data and strings.
//
// Only type imports from ./pet (erased at runtime) so this file can be tested directly.

import type { PetEvent, PetState } from "./pet";

export const PET_PERSONALITIES = [
  { id: "cheerful", label: "Cheerful", blurb: "Upbeat about everything" },
  { id: "sassy", label: "Sassy", blurb: "Has opinions, shares them" },
  { id: "sleepy", label: "Sleepy", blurb: "Yawns through it all" },
] as const;

export type PetPersonalityId = (typeof PET_PERSONALITIES)[number]["id"];

export const DEFAULT_PERSONALITY: PetPersonalityId = "cheerful";

export function normalizePersonality(value: unknown): PetPersonalityId {
  return PET_PERSONALITIES.find((p) => p.id === value)?.id ?? DEFAULT_PERSONALITY;
}

export type PetVoice = {
  happy: (n: string) => string;
  peckish: (n: string) => string;
  hungry: (n: string) => string;
  starving: (n: string) => string;
  sick: (n: string) => string;
  /** `rev` reads like "3 / 10". */
  deadStarved: (n: string, rev: string) => string;
  deadRushed: (n: string, rev: string) => string;
  like: (n: string) => string;
  dislike: (n: string) => string;
  /** `why` is a short reason such as "you skipped that caption (0.2s)". */
  loss: (n: string, hp: number, why: string) => string;
  threwUp: (n: string, hp: number) => string;
  recovered: (n: string) => string;
  diedStarved: (n: string, need: number) => string;
  diedRushed: (n: string, need: number) => string;
  reviving: (n: string, rev: string) => string;
  setback: (n: string, need: number) => string;
  revived: (n: string) => string;
};

const VOICES: Record<PetPersonalityId, PetVoice> = {
  cheerful: {
    happy: (n) => `${n} is full and happy.`,
    peckish: (n) => `${n} is getting peckish. A few captions would hit the spot.`,
    hungry: (n) => `${n} is hungry! Rate some captions to feed them.`,
    starving: (n) => `${n} is starving and starting to fade. Do a study soon!`,
    sick: (n) => `Blegh! You fed ${n} too fast and they threw up. Take your time with the next few captions.`,
    deadStarved: (n, rev) => `${n} faded away from hunger. Rate 10 captions carefully to bring them back (${rev}).`,
    deadRushed: (n, rev) => `${n} was fed too fast and didn't make it. Rate 10 captions carefully to bring them back (${rev}).`,
    like: (n) => `${n} loves that one! Liking never costs HP.`,
    dislike: (n) => `${n} heard you: not a fan. Disliking never costs HP either.`,
    loss: (n, hp, why) => `${n} lost ${hp} HP: ${why}.`,
    threwUp: (n, hp) => `Blegh! ${n} threw up. You're feeding them too fast. −${hp} HP.`,
    recovered: (n) => `${n} is feeling better. Thanks for slowing down!`,
    diedStarved: (n, need) => `${n} faded away. Rate ${need} captions carefully to bring them back.`,
    diedRushed: (n, need) => `${n} couldn't take any more rushing and died. Rate ${need} captions carefully to bring them back.`,
    reviving: (n, rev) => `${n} is stirring... ${rev}. Keep going!`,
    setback: (n, need) => `Too fast! ${n}'s recovery started over. ${need} careful captions needed.`,
    revived: (n) => `${n} is back! Thanks for the captions.`,
  },
  sassy: {
    happy: (n) => `${n} is thriving. Obviously.`,
    peckish: (n) => `${n} would like a snack. Any time now.`,
    hungry: (n) => `${n} is hungry and taking notes on your neglect.`,
    starving: (n) => `${n} is fading dramatically. Do a study. Please.`,
    sick: (n) => `${n} threw up. That's what skimming gets you.`,
    deadStarved: (n, rev) => `${n} faded away from hunger. Rude. Rate 10 captions carefully to fix it (${rev}).`,
    deadRushed: (n, rev) => `${n} died of being rushed. Rate 10 captions carefully to undo that (${rev}).`,
    like: (n) => `${n}: "Fine, that one was good." Liking never costs HP.`,
    dislike: (n) => `${n}: "Honestly? Same." Disliking never costs HP either.`,
    loss: (n, hp, why) => `${n} lost ${hp} HP because ${why}. Noted.`,
    threwUp: (n, hp) => `${n} threw up. You scrolled. −${hp} HP.`,
    recovered: (n) => `${n} is better now. Slowing down looks good on you.`,
    diedStarved: (n, need) => `${n} faded away. Do ${need} captions properly and they might return.`,
    diedRushed: (n, need) => `${n} is dead. You did that. ${need} careful captions to bring them back.`,
    reviving: (n, rev) => `${n} opened one eye... ${rev}.`,
    setback: (n, need) => `You rushed. Again. ${n}'s recovery restarts. ${need} careful captions.`,
    revived: (n) => `${n} is back and has thoughts about all of this.`,
  },
  sleepy: {
    happy: (n) => `${n} is full and cozy.`,
    peckish: (n) => `${n} yawns. Maybe a snack soon?`,
    hungry: (n) => `${n} is hungry, but also sleepy. Rate a few captions?`,
    starving: (n) => `${n} is drifting off... please do a study soon.`,
    sick: (n) => `${n} feels woozy. Go a little slower.`,
    deadStarved: (n, rev) => `${n} drifted away from hunger. Rate 10 captions slowly to wake them (${rev}).`,
    deadRushed: (n, rev) => `${n} couldn't keep up and is out cold. Rate 10 captions slowly to wake them (${rev}).`,
    like: (n) => `${n} smiles sleepily. Liking never costs HP.`,
    dislike: (n) => `${n} shrugs with a yawn. Disliking never costs HP either.`,
    loss: (n, hp, why) => `${n} lost ${hp} HP: ${why}. Zzz.`,
    threwUp: (n, hp) => `${n} got dizzy and threw up. −${hp} HP.`,
    recovered: (n) => `${n} feels better. Thanks for the calm pace.`,
    diedStarved: (n, need) => `${n} drifted away. ${need} careful captions will wake them.`,
    diedRushed: (n, need) => `${n} is out cold from the rush. ${need} careful captions will wake them.`,
    reviving: (n, rev) => `${n} is stretching... ${rev}.`,
    setback: (n, need) => `Whoa, too fast. ${n} fell back asleep. ${need} careful captions needed.`,
    revived: (n) => `${n} is awake! *yawn* Thanks.`,
  },
};

export function voiceFor(personality: unknown): PetVoice {
  return VOICES[normalizePersonality(personality)];
}

/** The pet's status line for its current mood. */
export function petMessage(name: string, state: PetState, personality?: unknown): string {
  const voice = voiceFor(personality);
  if (state.isGone) {
    const rev = `${state.revival?.progress ?? 0} / ${state.revival?.needed ?? 0}`;
    return state.cause === "rushed" ? voice.deadRushed(name, rev) : voice.deadStarved(name, rev);
  }
  switch (state.mood) {
    case "peckish":
      return voice.peckish(name);
    case "hungry":
      return voice.hungry(name);
    case "starving":
      return voice.starving(name);
    case "sick":
      return voice.sick(name);
    default:
      return voice.happy(name);
  }
}

/** What to announce when something just happened to the pet, or null for nothing. */
export function eventMessage(
  name: string,
  event: PetEvent,
  state: PetState,
  personality?: unknown,
  hpLost = 0
): string | null {
  const voice = voiceFor(personality);
  const need = state.revival?.needed ?? 10;
  switch (event) {
    case "threw-up":
      return voice.threwUp(name, hpLost);
    case "recovered":
      return voice.recovered(name);
    case "died":
      return state.cause === "rushed" ? voice.diedRushed(name, need) : voice.diedStarved(name, need);
    case "reviving":
      return voice.reviving(name, `${state.revival?.progress ?? 0} / ${need}`);
    case "setback":
      return voice.setback(name, need);
    case "revived":
      return voice.revived(name);
    default:
      return null;
  }
}
