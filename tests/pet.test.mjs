import assert from "node:assert/strict";
import test from "node:test";

import { applyVote, computePetState, hasAlreadyCounted, PET_MAX_HP, PET_RULES } from "../src/lib/pet.ts";
import { eventMessage, normalizePersonality, PET_PERSONALITIES, petMessage } from "../src/lib/pet-personality.ts";

const HOUR = 60 * 60 * 1000;
const T0 = Date.parse("2026-11-06T12:00:00Z");
const vote = (minutesAgo, ms = 3000) => ({ at: T0 - minutesAgo * 60 * 1000, timeToVoteMs: ms });
const fresh = { adoptedAt: T0 - 1000, votes: [] };

/** `n` votes one second apart, starting just after `start`. */
const run = (start, n, ms, extra = {}) =>
  Array.from({ length: n }, (_, i) => ({ at: start + (i + 1) * 1000, timeToVoteMs: ms, ...extra }));

test("a newly adopted pet is full and happy", () => {
  const s = computePetState(fresh, T0);
  assert.equal(s.mood, "happy");
  assert.equal(s.fullness, PET_MAX_HP);
  assert.equal(s.deaths, 0);
});

test("hunger stages follow the hours since the last vote", () => {
  const at = (hours) =>
    computePetState({ adoptedAt: T0 - (hours + 1) * HOUR, votes: [{ at: T0 - hours * HOUR, timeToVoteMs: 3000 }] }, T0).mood;
  assert.equal(at(1), "happy");
  assert.equal(at(13), "peckish");
  assert.equal(at(25), "hungry");
  assert.equal(at(49), "starving");
  assert.equal(at(73), "gone");
});

test("going 72 hours without a caption starves the pet to 0 HP", () => {
  const s = computePetState({ adoptedAt: T0 - 200 * HOUR, votes: [] }, T0);
  assert.equal(s.isGone, true);
  assert.equal(s.fullness, 0);
  assert.equal(s.cause, "starved");
});

test("captions from before adoption do not feed the new pet", () => {
  const s = computePetState({ adoptedAt: T0 - 60 * 1000, votes: [{ at: T0 - 500 * HOUR, timeToVoteMs: 3000 }] }, T0);
  assert.equal(s.mood, "happy");
});

test("five rushed votes in a row make the pet sick", () => {
  const votes = [1, 2, 3, 4, 5].map((m) => vote(m, 200));
  const s = computePetState({ adoptedAt: T0 - HOUR, votes }, T0);
  assert.equal(s.mood, "sick");
  assert.equal(s.rushedVotes, 5);
  assert.equal(s.fullness, PET_MAX_HP - 5 * PET_RULES.rushedFullnessCost);
});

test("four rushed votes and one normal one is fine", () => {
  const votes = [vote(1, 200), vote(2, 200), vote(3, 200), vote(4, 200), vote(5, 4000)];
  assert.equal(computePetState({ adoptedAt: T0 - HOUR, votes }, T0).mood, "happy");
});

test("votes of unknown speed are never counted as rushed", () => {
  const votes = [1, 2, 3, 4, 5].map((m) => vote(m, null));
  assert.equal(computePetState({ adoptedAt: T0 - HOUR, votes }, T0).mood, "happy");
});

test("a vote exactly at the limit is not rushed", () => {
  const votes = [1, 2, 3, 4, 5].map((m) => vote(m, PET_RULES.fastVoteMs));
  assert.equal(computePetState({ adoptedAt: T0 - HOUR, votes }, T0).isSick, false);
});

test("sickness wears off after ten minutes", () => {
  const votes = [1, 2, 3, 4, 5].map((m) => vote(m, 200));
  const later = T0 + 11 * 60 * 1000;
  const s = computePetState({ adoptedAt: T0 - HOUR, votes }, later);
  assert.equal(s.isSick, false);
  assert.equal(s.fullness, PET_MAX_HP);
});

test("ten rushed captions in a row kill the pet and HP really reaches 0", () => {
  const start = T0 - HOUR;
  const votes = run(start, 10, 200);
  const s = computePetState({ adoptedAt: start - 1000, votes }, start + 11_000);
  assert.equal(s.isGone, true);
  assert.equal(s.fullness, 0);
  assert.equal(s.cause, "rushed");
  assert.equal(s.deaths, 1);
});

test("nine rushed captions leave the pet alive at 10 HP", () => {
  const start = T0 - HOUR;
  const s = computePetState({ adoptedAt: start - 1000, votes: run(start, 9, 200) }, start + 10_000);
  assert.equal(s.isGone, false);
  assert.equal(s.fullness, 10);
});

test("careful captions between rushed ones keep the pet alive", () => {
  const start = T0 - HOUR;
  const votes = Array.from({ length: 30 }, (_, i) => ({ at: start + (i + 1) * 1000, timeToVoteMs: i % 2 ? 3000 : 200 }));
  assert.equal(computePetState({ adoptedAt: start - 1000, votes }, start + 31_000).isGone, false);
});

test("rated captions are never rushed, even when quick, so they can never kill the pet", () => {
  const start = T0 - HOUR;
  const s = computePetState({ adoptedAt: start - 1000, votes: run(start, 30, 100, { rated: true }) }, start + 31_000);
  assert.equal(s.isGone, false);
  assert.equal(s.rushedVotes, 0);
  assert.equal(s.fullness, PET_MAX_HP);
});

test("rush damage is forgotten after ten quiet minutes", () => {
  const start = T0 - HOUR;
  const s = computePetState({ adoptedAt: start - 1000, votes: run(start, 8, 200) }, start + 20 * 60 * 1000);
  assert.equal(s.fullness, PET_MAX_HP);
});

// --- death and revival -------------------------------------------------------

const deadByRushing = () => {
  const start = T0 - 2 * HOUR;
  return { start, input: { adoptedAt: start - 1000, votes: run(start, 10, 200) }, at: start + 11_000 };
};

test("one careful caption does not bring a dead pet back", () => {
  const { input, at } = deadByRushing();
  const r = applyVote(input, { at: at + 5000, timeToVoteMs: 4000 }, at + 5000);
  assert.equal(r.state.isGone, true);
  assert.equal(r.event, "reviving");
  assert.deepEqual(r.state.revival, { progress: 1, needed: PET_RULES.reviveNeeded });
});

test("ten careful captions in a row revive the pet", () => {
  const { input: first, at } = deadByRushing();
  let input = first;
  let t = at;
  let event;
  for (let i = 0; i < PET_RULES.reviveNeeded; i++) {
    t += 5000;
    const r = applyVote(input, { at: t, timeToVoteMs: 4000 }, t);
    input = r.input;
    event = r.event;
  }
  assert.equal(event, "revived");
  const s = computePetState(input, t);
  assert.equal(s.isGone, false);
  assert.equal(s.fullness, PET_MAX_HP);
  assert.equal(s.deaths, 1);
});

test("a rushed caption while dead starts the revival count over", () => {
  const { input: first, at } = deadByRushing();
  let input = first;
  let t = at;
  for (let i = 0; i < 6; i++) {
    t += 5000;
    input = applyVote(input, { at: t, timeToVoteMs: 4000 }, t).input;
  }
  t += 5000;
  const r = applyVote(input, { at: t, timeToVoteMs: 200 }, t);
  assert.equal(r.event, "setback");
  assert.equal(r.state.revival.progress, 0);
});

test("liking or disliking counts as careful when reviving, however fast", () => {
  const { input: first, at } = deadByRushing();
  let input = first;
  let t = at;
  for (let i = 0; i < PET_RULES.reviveNeeded; i++) {
    t += 500;
    input = applyVote(input, { at: t, timeToVoteMs: 100, rated: true }, t).input;
  }
  assert.equal(computePetState(input, t).isGone, false);
});

test("a starved pet is revived the same way", () => {
  const input = { adoptedAt: T0 - 300 * HOUR, votes: [{ at: T0 - 100 * HOUR, timeToVoteMs: 3000 }] };
  assert.equal(computePetState(input, T0).cause, "starved");
  let cur = input;
  let t = T0;
  for (let i = 0; i < PET_RULES.reviveNeeded; i++) {
    t += 5000;
    cur = applyVote(cur, { at: t, timeToVoteMs: 3000 }, t).input;
  }
  const s = computePetState(cur, t);
  assert.equal(s.isGone, false);
  assert.equal(s.mood, "happy");
});

test("the tenth rushed caption makes the pet die, with an event", () => {
  let input = { adoptedAt: T0 - HOUR, votes: [] };
  let t = T0;
  const events = [];
  for (let i = 0; i < 10; i++) {
    t += 400;
    const r = applyVote(input, { at: t, timeToVoteMs: 200 }, t);
    input = r.input;
    events.push(r.event);
  }
  assert.equal(events[4], "threw-up");
  assert.equal(events[9], "died");
  assert.equal(events.filter((e) => e === "died").length, 1);
});

test("recovering from being sick still works", () => {
  let input = fresh;
  let t = T0;
  const events = [];
  for (let i = 0; i < 5; i++) {
    t += 400;
    const r = applyVote(input, { at: t, timeToVoteMs: 200 }, t);
    input = r.input;
    events.push(r.event);
  }
  assert.deepEqual(events, ["none", "none", "none", "none", "threw-up"]);
  const calm = [];
  for (let i = 0; i < 2; i++) {
    t += 4000;
    const r = applyVote(input, { at: t, timeToVoteMs: 4000 }, t);
    input = r.input;
    calm.push(r.event);
  }
  assert.deepEqual(calm, ["recovered", "none"]);
});

test("rating each caption saves a pet that skipping would have made sick", () => {
  let input = fresh;
  let t = T0;
  const events = [];
  for (let i = 0; i < 6; i++) {
    t += 300;
    const r = applyVote(input, { at: t, timeToVoteMs: 200, rated: i % 2 === 0 }, t);
    input = r.input;
    events.push(r.event);
  }
  assert.ok(!events.includes("threw-up"));
});

// --- personalities -----------------------------------------------------------

test("every personality has a distinct voice for each situation", () => {
  const dead = computePetState({ adoptedAt: T0 - 300 * HOUR, votes: [] }, T0);
  const alive = computePetState(fresh, T0);
  const seen = new Set();
  for (const { id } of PET_PERSONALITIES) {
    const line = petMessage("Pip", alive, id);
    assert.match(line, /Pip/);
    seen.add(line);
    assert.match(petMessage("Pip", dead, id), /10 captions/);
    assert.match(eventMessage("Pip", "revived", alive, id), /Pip/);
  }
  assert.equal(seen.size, PET_PERSONALITIES.length);
});

test("an unknown personality falls back to cheerful", () => {
  assert.equal(normalizePersonality("grumpy"), "cheerful");
  assert.equal(normalizePersonality(null), "cheerful");
  assert.equal(normalizePersonality("sassy"), "sassy");
});

test("event messages stay quiet for none and explain deaths and revival", () => {
  const dead = computePetState({ adoptedAt: T0 - 300 * HOUR, votes: [] }, T0);
  assert.equal(eventMessage("Pip", "none", dead), null);
  assert.match(eventMessage("Pip", "died", dead), /bring them back/);
  assert.match(eventMessage("Pip", "reviving", { ...dead, revival: { progress: 3, needed: 10 } }), /3 \/ 10/);
  assert.match(eventMessage("Pip", "threw-up", dead, "cheerful", 20), /20 HP/);
});

// --- each caption counts once -------------------------------------------------

test("seeing a caption again does not feed the pet or give HP back", () => {
  const start = T0 - HOUR;
  const adoptedAt = start - 1000;
  // One careful meal on caption "a", then four skips, then "a" again, slowly.
  const votes = [
    { at: start + 1000, timeToVoteMs: 3000, captionId: "a" },
    ...[2, 3, 4, 5].map((s) => ({ at: start + s * 1000, timeToVoteMs: 200, captionId: `s${s}` })),
    { at: start + 6000, timeToVoteMs: 3000, captionId: "a" },
  ];
  assert.equal(computePetState({ adoptedAt, votes }, start + 7000).fullness, PET_MAX_HP - 40);
});

test("a repeat does not reset the hunger clock", () => {
  const input = {
    adoptedAt: T0 - 31 * HOUR,
    votes: [
      { at: T0 - 30 * HOUR, timeToVoteMs: 3000, captionId: "a" },
      { at: T0 - 1000, timeToVoteMs: 3000, captionId: "a" },
    ],
  };
  assert.equal(computePetState(input, T0).mood, "hungry");
});

test("captions rated before the history never count", () => {
  const input = { adoptedAt: T0 - 30 * HOUR, votes: [], settledCaptionIds: ["old"] };
  assert.equal(hasAlreadyCounted(input, "old"), true);
  const r = applyVote(input, { at: T0, timeToVoteMs: 3000, rated: true, captionId: "old" }, T0);
  assert.equal(r.state.mood, "hungry");
});

test("a skipped caption read properly later still counts once", () => {
  const input = { adoptedAt: T0 - HOUR, votes: [{ at: T0 - 5000, timeToVoteMs: 200, captionId: "a" }] };
  assert.equal(hasAlreadyCounted(input, "a"), false);
  const r = applyVote(input, { at: T0, timeToVoteMs: 3000, captionId: "a" }, T0);
  assert.equal(r.state.fullness, PET_MAX_HP);
  assert.equal(hasAlreadyCounted(r.input, "a"), true);
});

test("one caption repeated cannot revive a dead pet", () => {
  const start = T0 - 2 * HOUR;
  let input = { adoptedAt: start - 1000, votes: run(start, 10, 200) };
  let t = start + 60_000;
  for (let i = 0; i < 20; i++) {
    t += 5000;
    input = applyVote(input, { at: t, timeToVoteMs: 4000, captionId: "same" }, t).input;
  }
  const s = computePetState(input, t);
  assert.equal(s.isGone, true);
  assert.equal(s.revival.progress, 1);
});
