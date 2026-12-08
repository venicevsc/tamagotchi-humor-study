# Semester Project, Part 6: Iteration 5 progress update

**Application:** funnystudy (the Humor Study participant app), with the Study Pet upgrade
**Deployed URL:** https://funnystudy-orcin.vercel.app
**How to review:** sign in with Google (one attempt), adopt a pet, open a study, and try the demo
script at the bottom.

## User persona

A funnystudy participant who lacks the motivation to put effort into rating captions because
nothing rewards the effort. The jokes may not match their interests, so they mass-skip, or they
only aim for completion.

How this iteration serves that user: the pet only rewards what the study actually needs. HP now
goes up **only** when they like or dislike a new caption, so skipping, even slowly, can no longer
be a way to keep the pet healthy. Every consequence (low HP, death, resetting a revival) is
warned about on screen first, so the pet feels fair rather than punishing. Picking a study back up
starts at the next new caption, so someone who rates in short sessions never has to re-wade
through captions they already rated.

## Fourth Product Manager review (the feedback behind this iteration)

The PM confirmed that login now works on the first attempt, the pet can die and be revived, repeat
ratings no longer count twice, and the L/D shortcuts work. They asked me to focus on making the
existing mechanics consistent, understandable and fair, and not to add more major features:

1. Skipping slowly (2 to 4 seconds) without rating gave the pet 10 HP, which defeats the point.
2. Some fast skips reduced HP and others did not.
3. Add warnings before the pet dies, and before rushing resets revival progress.
4. Re-entering a study went back to caption 1 instead of the first unrated caption.
5. Pressing L on an already-liked caption silently removed the like.
6. Add a clear experience when every caption is rated, and make revival instructions easy to find.

## What changed after Iteration 4

| PM feedback | What I changed |
|---|---|
| **1. HP rewards for skipping** | The rules now have three outcomes for each caption you move past. **Rated** (you liked or disliked a new one): +10 HP, and it feeds the pet. **Rushed** (under a second, no rating): -10 HP. **Neither** (a slow skip with no rating): nothing happens. Only a new rating feeds the pet, heals it, or counts towards reviving it. The pet shows "no rating" so the lack of a reward is visible, and the hint under the buttons now reads "Like or dislike a caption to feed your pet. Skipping fast costs it HP; skipping slowly does nothing." |
| **2. Inconsistent skip penalties** | Found two causes. (a) My own repeat rule marked a caption as "used up" after a slow pass, so a later fast skip over it cost nothing while a fast skip over a fresh caption did. Now only a real rating uses a caption up, so every fast skip of an unrated caption costs exactly 10 HP. (b) A bug that was already there: the page refreshes its server data now and then, and that snapshot can be a few seconds behind because saves are queued. The pet reset itself to it, quietly undoing HP the player had just lost or won. The pet now ignores a refreshed snapshot once the page has seen live activity. A test checks that six fast skips at different speeds each cost exactly 10. |
| **3. Warnings before consequences** | A red **LOW** badge and a persistent warning appear at 30 HP or below ("Low HP: Pip is in danger... each fast skip costs 10 HP, and at 0 Pip dies"), with a one-time message when HP crosses that line. A "Careful: 2 more fast skips and Pip will throw up" message appears at the third rushed skip. While the pet is dead, a permanent box explains how to revive it and names what a fast skip would do ("Skipping fast resets your 3 / 10 to 0"). |
| **4. Resume study progress** | Captions you already liked or disliked are left out when you re-enter a study, so you start at the first unrated one. The progress counter continues from where you were ("13/330", not "1/318"), and the start page says "Welcome back! You've rated 12 of 330 captions, so you'll pick up at the next new one." |
| **5. L/D toggle behavior** | `L` and `D` now only ever set a rating. Pressing `L` on an already-liked caption keeps the like and says "Already liked. Click the heart if you want to take the like back." (double-tap on the image works the same way). Taking a rating back is a deliberate click on the button, and it says "Like removed. This caption no longer counts for your pet." |
| **6. Edge cases** | If every caption in a study is rated, the study opens on "You've rated every caption!" with an End Study button, instead of an empty or misleading page. With nothing left to rate the pet can't be fed, so it rests: it cannot starve or die, and the pet panels say so. Revival instructions are always on screen while the pet is dead, on the study page and in the status line at home. |

### Checking that the changes fix the problem without new confusion

- **Automated:** 44 pet-rule tests, 4 sign-in redirect tests, 32 routing tests, 34 settings tests and
  6 image tests pass, and type-check and lint have no errors. New tests cover slow skips giving
  nothing, a rating giving exactly +10, every fast skip costing exactly 10 (including a caption
  skimmed slowly earlier), revival ignoring slow skips and resetting on fast ones, resting pets, the
  low-HP and revival wording, resuming past rated captions, and the all-rated case.
- **Real browser (Edge, headless, against the live Supabase project):** 28 checks, all passing,
  including the exact sequence from the review: three fast skips cost 30, a slow skip changes
  nothing, liking a new caption and moving on gives +10, and six fast skips at different speeds cost
  10 each. They also cover the low-HP badge and warning, HP reaching 0, the revival instructions,
  3 / 10 progress and its reset warning, ten new ratings reviving the pet, `L` twice keeping the
  like, a deliberate click removing it with a message, resuming with "13/330" and none of the 12
  rated captions coming round again, and the all-rated page and resting pet.
- **Behavior I changed on purpose:** a slow skip no longer feeds the pet, so the 72-hour hunger
  clock now only restarts when a caption is liked or disliked. Two older tests expected every
  caption (including already-liked ones) in a study's order, so I updated them to the new behavior.
- **Known limits:** (1) after a pet has been resting because everything was rated, its hunger clock
  does not restart when new captions appear, so it could starve soon afterwards. (2) I have not
  checked the new warning boxes on a phone-sized screen; I only left extra room for them at the
  top of the study page.

## Fifth Product Manager review

> **Fill this in after the demo.** Per the rubric this has to be your real session.

- Date of the Feedback Session: `<date>`
- What I demonstrated: slow skips giving nothing, consistent penalties, the low-HP and revival
  warnings, resuming a study, `L`/`D` behavior, and the all-rated page.
- PM feedback: `<paste the PM's comments>`

## Changes planned for the next iteration

The PM asked for no more major features, so these are consistency and polish items for the final
submission. Re-order them once the fifth review is in.

1. **Fix the resting-pet limit above:** restart the hunger clock when new captions appear after a
   pet has been resting.
2. **Check the warnings on a phone** and shrink them if they cover a caption.
3. **Show progress on the home page:** "120 of 330 rated" on each study card, so resuming is visible
   before opening a study.
4. **Walk through the whole flow as a brand-new participant** (sign-in, survey, adopt, rate, die,
   revive) with a fresh account and fix whatever is still confusing.
5. **Revisit the numbers with the PM:** the 10 HP step, the 10 ratings to revive, and the one-second
   "fast" line.

## Demo script for the PM

1. Sign in once with Google and open a study.
2. Press the down arrow three times quickly: HP drops 10 each time. Then wait 3 seconds and press
   it once more: nothing changes and the pet says "no rating".
3. Press `L` on a caption and move on: +10 HP. Press `L` again on a liked caption: it says
   "Already liked" and keeps the like.
4. Skip quickly until HP is 30 or below: the LOW badge and warning appear. At 0 the pet dies and
   the instructions stay on screen.
5. Rate 3 new captions, then skip one fast: the box warned that the 3 / 10 would reset, and it does.
6. Leave the study and come back: it picks up at the next unrated caption.
