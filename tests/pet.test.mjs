import assert from "node:assert/strict";
import test from "node:test";

import { applyVote, computePetState, hasAlreadyCounted, passKind, PET_MAX_HP, PET_RULES } from "../src/lib/pet.ts";
import { eventMessage, normalizePersonality, PET_PERSONALITIES, petMessage } from "../src/lib/pet-personality.ts";

const HOUR = 60 * 60 * 1000;
const T0 = Date.parse("2026-11-06T12:00:00Z");
const fresh = { adoptedAt: T0 - 1000, votes: [] };

// Three kinds of caption you can move past.
const rated = (at, captionId) => ({ at, timeToVoteMs: 3000, rated: true, captionId });
const rushed = (at, captionId) => ({ at, timeToVoteMs: 200, captionId });
const slow = (at, captionId) => ({ at, timeToVoteMs: 3000, captionId });

/** `n` rushed skips one second apart, starting just after `start`, each a different caption. */
const rush = (start, n) => Array.from({ length: n }, (_, i) => rushed(start + (i + 1) * 1000, `r${start}-${i}`));

test("a newly adopted pet is full and happy", () => {
  const s = computePetState(fresh, T0);
  assert.equal(s.mood, "happy");
  assert.equal(s.fullness, PET_MAX_HP);
  assert.equal(s.deaths, 0);
  assert.equal(s.isLow, false);
});

// --- the three kinds of pass --------------------------------------------------

test("passes are told apart: rated, rushed, or neither", () => {
  assert.equal(passKind({ timeToVoteMs: 100, rated: true }), "rushed");
  assert.equal(passKind({ timeToVoteMs: 3000, rated: true }), "rated");
  assert.equal(passKind({ timeToVoteMs: 100 }), "rushed");
  assert.equal(passKind({ timeToVoteMs: 2500 }), "neither");
  assert.equal(passKind({ timeToVoteMs: PET_RULES.fastVoteMs }), "neither");
  assert.equal(passKind({ timeToVoteMs: null }), "neither");
});

test("a slow skip without rating gives the pet nothing", () => {
  const start = T0 - HOUR;
  const damaged = [...rush(start, 4)];
  const before = computePetState({ adoptedAt: start - 1000, votes: damaged }, start + 5000);
  assert.equal(before.fullness, 60);
  // Three slow, unrated skips: HP must not move.
  const votes = [...damaged, slow(start + 6000, "a"), slow(start + 7000, "b"), slow(start + 8000, "c")];
  assert.equal(computePetState({ adoptedAt: start - 1000, votes }, start + 9000).fullness, 60);
});

test("a slow skip does not feed a hungry pet", () => {
  const input = {
    adoptedAt: T0 - 31 * HOUR,
    votes: [slow(T0 - 1000, "a"), slow(T0 - 2000, "b")],
  };
  assert.equal(computePetState(input, T0).mood, "hungry");
});

test("liking or disliking a new caption wins back 10 HP", () => {
  const start = T0 - HOUR;
  const votes = [...rush(start, 4), rated(start + 6000, "liked")];
  assert.equal(computePetState({ adoptedAt: start - 1000, votes }, start + 7000).fullness, 70);
});

test("tapping like and moving on in under a second is rushing, and ten in a row kill the pet", () => {
  const start = T0 - HOUR;
  const votes = Array.from({ length: 10 }, (_, i) => ({ at: start + (i + 1) * 1000, timeToVoteMs: 400, rated: true, captionId: `c${i}` }));
  const s = computePetState({ adoptedAt: start - 1000, votes }, start + 11_000);
  assert.equal(s.isGone, true);
  assert.equal(s.cause, "rushed");
});

test("a rating given a second or more of thought is never penalised", () => {
  const start = T0 - HOUR;
  const votes = Array.from({ length: 30 }, (_, i) => ({ at: start + (i + 1) * 1000, timeToVoteMs: 1200, rated: true, captionId: `c${i}` }));
  assert.equal(computePetState({ adoptedAt: start - 1000, votes }, start + 31_000).fullness, PET_MAX_HP);
});

test("a rushed rating can't be redone slowly to win the HP back", () => {
  const start = T0 - HOUR;
  const votes = [{ at: start + 1000, timeToVoteMs: 300, rated: true, captionId: "x" }, rated(start + 5000, "x")];
  assert.equal(computePetState({ adoptedAt: start - 1000, votes }, start + 6000).fullness, PET_MAX_HP - 10);
});

// --- consistency: every fast skip of an unrated caption costs exactly 10 -----------

test("every rushed skip of an unrated caption costs exactly 10 HP", () => {
  const start = T0 - HOUR;
  let input = { adoptedAt: start - 1000, votes: [] };
  let t = start;
  for (let i = 1; i <= 7; i++) {
    t += 1000;
    const r = applyVote(input, rushed(t, `n${i}`), t);
    assert.equal(r.state.fullness, PET_MAX_HP - i * PET_RULES.rushedFullnessCost, `skip ${i}`);
    input = r.input;
  }
});

test("a caption skimmed slowly once still costs 10 HP when rushed past later", () => {
  const start = T0 - HOUR;
  // Caption "x" was read slowly (no rating), then later rushed past: it must still cost.
  const input = { adoptedAt: start - 1000, votes: [slow(start + 1000, "x")] };
  const r = applyVote(input, rushed(start + 5000, "x"), start + 5000);
  assert.equal(r.state.fullness, PET_MAX_HP - 10);
});

test("rushing past the same unrated caption twice costs twice", () => {
  const start = T0 - HOUR;
  const input = { adoptedAt: start - 1000, votes: [rushed(start + 1000, "x")] };
  const r = applyVote(input, rushed(start + 4000, "x"), start + 4000);
  assert.equal(r.state.fullness, PET_MAX_HP - 20);
});

test("only a caption that was actually rated is exempt from the penalty", () => {
  const start = T0 - HOUR;
  const input = { adoptedAt: start - 1000, votes: [rated(start + 1000, "x")] };
  const r = applyVote(input, rushed(start + 4000, "x"), start + 4000);
  assert.equal(r.state.fullness, PET_MAX_HP);
});

// --- sickness, death ----------------------------------------------------------

test("five rushed skips in a row make the pet sick", () => {
  const start = T0 - HOUR;
  const s = computePetState({ adoptedAt: start - 1000, votes: rush(start, 5) }, start + 6000);
  assert.equal(s.mood, "sick");
  assert.equal(s.rushedVotes, 5);
  assert.equal(s.fullness, PET_MAX_HP - 5 * PET_RULES.rushedFullnessCost);
});

test("a rating in between breaks up the run", () => {
  const start = T0 - HOUR;
  const votes = [...rush(start, 4), rated(start + 5000, "r"), rushed(start + 6000, "z")];
  assert.equal(computePetState({ adoptedAt: start - 1000, votes }, start + 7000).isSick, false);
});

test("sickness and damage wear off after ten quiet minutes", () => {
  const start = T0 - HOUR;
  const s = computePetState({ adoptedAt: start - 1000, votes: rush(start, 5) }, start + 20 * 60 * 1000);
  assert.equal(s.isSick, false);
  assert.equal(s.fullness, PET_MAX_HP);
});

test("ten rushed skips in a row kill the pet and HP really reaches 0", () => {
  const start = T0 - HOUR;
  const s = computePetState({ adoptedAt: start - 1000, votes: rush(start, 10) }, start + 11_000);
  assert.equal(s.isGone, true);
  assert.equal(s.fullness, 0);
  assert.equal(s.cause, "rushed");
  assert.equal(s.deaths, 1);
});

test("nine rushed skips leave the pet alive at 10 HP, and in danger", () => {
  const start = T0 - HOUR;
  const s = computePetState({ adoptedAt: start - 1000, votes: rush(start, 9) }, start + 10_000);
  assert.equal(s.isGone, false);
  assert.equal(s.fullness, 10);
  assert.equal(s.isLow, true);
});

test("the pet is only flagged low at or below the low-HP line", () => {
  const start = T0 - HOUR;
  const at = (n) => computePetState({ adoptedAt: start - 1000, votes: rush(start, n) }, start + 20_000);
  assert.equal(at(6).isLow, false); // 40 HP
  assert.equal(at(7).isLow, true); // 30 HP
});

// --- hunger -------------------------------------------------------------------

test("hunger stages follow the hours since the last rating", () => {
  const at = (hours) =>
    computePetState({ adoptedAt: T0 - (hours + 1) * HOUR, votes: [rated(T0 - hours * HOUR, "a")] }, T0).mood;
  assert.equal(at(1), "happy");
  assert.equal(at(13), "peckish");
  assert.equal(at(25), "hungry");
  assert.equal(at(49), "starving");
  assert.equal(at(73), "gone");
});

test("going 72 hours without rating anything starves the pet to 0 HP", () => {
  const s = computePetState({ adoptedAt: T0 - 200 * HOUR, votes: [] }, T0);
  assert.equal(s.isGone, true);
  assert.equal(s.fullness, 0);
  assert.equal(s.cause, "starved");
});

test("rushing does not feed the pet", () => {
  const input = { adoptedAt: T0 - 31 * HOUR, votes: [rushed(T0 - 1000, "a")] };
  assert.equal(computePetState(input, T0).mood, "hungry");
});

test("captions from before adoption do not feed the new pet", () => {
  const s = computePetState({ adoptedAt: T0 - 60 * 1000, votes: [rated(T0 - 500 * HOUR, "old")] }, T0);
  assert.equal(s.mood, "happy");
});

// --- death and revival ------------------------------------------------------------

const deadByRushing = () => {
  const start = T0 - 2 * HOUR;
  return { start, input: { adoptedAt: start - 1000, votes: rush(start, 10) }, at: start + 11_000 };
};

test("one new rating does not bring a dead pet back", () => {
  const { input, at } = deadByRushing();
  const r = applyVote(input, rated(at + 5000, "n1"), at + 5000);
  assert.equal(r.state.isGone, true);
  assert.equal(r.event, "reviving");
  assert.deepEqual(r.state.revival, { progress: 1, needed: PET_RULES.reviveNeeded });
});

test("ten new ratings in a row revive the pet", () => {
  const { input: first, at } = deadByRushing();
  let input = first;
  let t = at;
  let event;
  for (let i = 0; i < PET_RULES.reviveNeeded; i++) {
    t += 5000;
    const r = applyVote(input, rated(t, `n${i}`), t);
    input = r.input;
    event = r.event;
  }
  assert.equal(event, "revived");
  const s = computePetState(input, t);
  assert.equal(s.isGone, false);
  assert.equal(s.fullness, PET_MAX_HP);
});

test("a slow unrated skip neither helps nor resets a revival", () => {
  const { input: first, at } = deadByRushing();
  let input = first;
  let t = at;
  for (let i = 0; i < 4; i++) {
    t += 5000;
    input = applyVote(input, rated(t, `n${i}`), t).input;
  }
  t += 5000;
  const r = applyVote(input, slow(t, "skimmed"), t);
  assert.equal(r.event, "none");
  assert.equal(r.state.revival.progress, 4);
});

test("a rushed skip while dead starts the revival count over", () => {
  const { input: first, at } = deadByRushing();
  let input = first;
  let t = at;
  for (let i = 0; i < 6; i++) {
    t += 5000;
    input = applyVote(input, rated(t, `n${i}`), t).input;
  }
  t += 5000;
  const r = applyVote(input, rushed(t, "fast"), t);
  assert.equal(r.event, "setback");
  assert.equal(r.state.revival.progress, 0);
});

test("a starved pet is revived the same way", () => {
  const input = { adoptedAt: T0 - 300 * HOUR, votes: [] };
  assert.equal(computePetState(input, T0).cause, "starved");
  let cur = input;
  let t = T0;
  for (let i = 0; i < PET_RULES.reviveNeeded; i++) {
    t += 5000;
    cur = applyVote(cur, rated(t, `n${i}`), t).input;
  }
  const s = computePetState(cur, t);
  assert.equal(s.isGone, false);
  assert.equal(s.mood, "happy");
});

test("the tenth rushed skip makes the pet die, with an event, and the fifth makes it sick", () => {
  let input = { adoptedAt: T0 - HOUR, votes: [] };
  let t = T0;
  const events = [];
  for (let i = 0; i < 10; i++) {
    t += 400;
    const r = applyVote(input, rushed(t, `c${i}`), t);
    input = r.input;
    events.push(r.event);
  }
  assert.equal(events[4], "threw-up");
  assert.equal(events[9], "died");
  assert.equal(events.filter((e) => e === "died").length, 1);
});

test("recovering from being sick works once the pet is rating again", () => {
  let input = fresh;
  let t = T0;
  for (let i = 0; i < 5; i++) {
    t += 400;
    input = applyVote(input, rushed(t, `c${i}`), t).input;
  }
  assert.equal(computePetState(input, t).isSick, true);
  t += 4000;
  const r = applyVote(input, rated(t, "good"), t);
  assert.equal(r.event, "recovered");
});

// --- each caption counts once -------------------------------------------------

test("rating a caption again does not heal the pet again", () => {
  const start = T0 - HOUR;
  const votes = [...rush(start, 4), rated(start + 5000, "a"), rated(start + 6000, "a")];
  assert.equal(computePetState({ adoptedAt: start - 1000, votes }, start + 7000).fullness, 70);
});

test("captions rated before the history never count again", () => {
  const input = { adoptedAt: T0 - 30 * HOUR, votes: [], settledCaptionIds: ["old"] };
  assert.equal(hasAlreadyCounted(input, "old"), true);
  const r = applyVote(input, rated(T0, "old"), T0);
  assert.equal(r.state.mood, "hungry");
});

test("a caption read slowly and not rated has not had its turn", () => {
  const input = { adoptedAt: T0 - HOUR, votes: [slow(T0 - 5000, "a")] };
  assert.equal(hasAlreadyCounted(input, "a"), false);
  const r = applyVote(input, { ...rated(T0, "a") }, T0);
  assert.equal(hasAlreadyCounted(r.input, "a"), true);
});

test("one caption rated over and over cannot revive a dead pet", () => {
  const start = T0 - 2 * HOUR;
  let input = { adoptedAt: start - 1000, votes: rush(start, 10) };
  let t = start + 60_000;
  for (let i = 0; i < 20; i++) {
    t += 5000;
    input = applyVote(input, rated(t, "same"), t).input;
  }
  const s = computePetState(input, t);
  assert.equal(s.isGone, true);
  assert.equal(s.revival.progress, 1);
});

// --- nothing left to rate -----------------------------------------------------

test("when every caption is rated the pet rests and cannot starve", () => {
  const input = { adoptedAt: T0 - 500 * HOUR, votes: [], resting: true };
  const s = computePetState(input, T0);
  assert.equal(s.resting, true);
  assert.equal(s.isGone, false);
  assert.equal(s.fullness, PET_MAX_HP);
});

test("a resting pet is also safe if it had died", () => {
  const start = T0 - 2 * HOUR;
  const s = computePetState({ adoptedAt: start - 1000, votes: rush(start, 10), resting: true }, start + 11_000);
  assert.equal(s.isGone, false);
});

// --- personalities and messages -------------------------------------------------

test("every personality has a distinct voice for each situation", () => {
  const dead = computePetState({ adoptedAt: T0 - 300 * HOUR, votes: [] }, T0);
  const alive = computePetState(fresh, T0);
  const seen = new Set();
  for (const { id } of PET_PERSONALITIES) {
    const line = petMessage("Pip", alive, id);
    assert.match(line, /Pip/);
    seen.add(line);
    assert.match(petMessage("Pip", dead, id), /10 new captions/);
    assert.match(eventMessage("Pip", "revived", alive, id), /Pip/);
  }
  assert.equal(seen.size, PET_PERSONALITIES.length);
});

test("the status line warns when HP is low and says the pet is resting", () => {
  const low = { ...computePetState(fresh, T0), isLow: true, fullness: 20 };
  for (const { id } of PET_PERSONALITIES) assert.match(petMessage("Pip", low, id), /20 HP|20/);
  assert.match(petMessage("Pip", low), /danger/);
  const resting = computePetState({ adoptedAt: T0 - 1000, votes: [], resting: true }, T0);
  assert.match(petMessage("Pip", resting), /rest/i);
});

test("revival instructions say what to do", () => {
  const dead = computePetState({ adoptedAt: T0 - 300 * HOUR, votes: [] }, T0);
  for (const { id } of PET_PERSONALITIES) {
    assert.match(petMessage("Pip", dead, id), /like or dislike 10 new captions in a row/i);
    assert.match(eventMessage("Pip", "died", dead, id), /like or dislike 10 new captions in a row/i);
    assert.match(eventMessage("Pip", "setback", { ...dead, revival: { progress: 0, needed: 10 } }, id), /10 new/);
  }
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
