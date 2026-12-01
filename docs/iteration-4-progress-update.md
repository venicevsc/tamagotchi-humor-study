# Semester Project, Part 5: Iteration 4 progress update

**Application:** funnystudy (the Humor Study participant app), with the Study Pet upgrade
**Deployed URL:** `<paste your Vercel production URL here>`
**How to review:** sign in with Google, adopt a pet on the home page, open a study, and try the
demo script at the bottom.

## User persona

A funnystudy participant who lacks the motivation to put effort into rating captions because
nothing rewards the effort. The jokes may not match their interests, so they mass-skip, or they
only aim for completion.

How this iteration serves that user:

- **Skipping now has a real consequence they can see.** Before, the HP bar could never reach 0, so
  mass-skipping cost almost nothing. Now it can kill the pet, and the pet can only be brought back
  by actually engaging, which is the behavior the study needs.
- **They always have an honest alternative to skipping.** Like or dislike never costs HP, so
  someone who does not find a joke funny can say so instead of scrolling past.
- **More reasons to care about the pet.** A personality, new emotions and a feeding animation make
  the pet feel like theirs, so keeping it alive means something.
- **Less friction before they reach the study.** The survey no longer keeps coming back.

## What changed after Iteration 3

### Feedback from my own testing of Iteration 3 (and the changes it led to)

| Issue found in Iteration 3 | What I changed |
|---|---|
| The HP bar occasionally could not reach 0. | Found the cause: rush damage was only counted over the last 10 captions, which capped the loss at 80 HP, so a pet could only ever bottom out at 20 / 100 from rushing. The rules now replay the whole recent history (up to 300 captions since adoption). Ten rushed captions in a row take HP to exactly 0 and the pet dies. A pet also dies if it goes 72 hours without a caption. Verified in a real browser: HP reads "0 / 100". |
| The user survey is required repeatedly, even after completion. | Reproduced and fixed two real causes. (1) The last answer was only saved after a 3.6 second "undo" delay, so leaving the page right after "All set" lost it and the survey came back. The last answer is now saved immediately. (2) Skipped questions were forgotten at every sign-in. Skips (survey and notification choices) are now remembered for 30 days per user. |
| Add a consequence to dying, so more effort is needed to bring the pet back. | A dead pet is no longer revived by a single caption. It needs 10 careful captions in a row, shown as a "Revival 3 / 10" meter. A rushed caption starts the count over, and a like or dislike always counts as careful. Revival is derived from the saved caption history, so it survives a page reload. |
| Add more interactive features to supplement accessorizing: personalities, more emotions, feeding visual. | **Personalities:** Cheerful, Sassy and Sleepy, chosen on the home page. They change how the pet talks about likes, dislikes, HP loss, death and revival. They never change how hard the pet is to keep alive. **Emotions:** heart eyes when you like a caption, a grumpy frown when you dislike one, chewing after a meal, plus a ghost with a halo when dead. **Feeding visual:** a cookie drops into the pet's mouth for every careful caption, including the ones that revive it. |

### Checking that the changes fix the problem without new confusion

- **Automated:** 31 pet-rule tests, 29 routing tests, 34 settings tests and 6 image tests pass.
  New tests cover dying at exactly 10 rushed captions, surviving at 9, rated captions never killing
  the pet, revival needing 10 in a row, the setback reset, starvation and revival, and each
  personality's voice. Type-check and lint are clean.
- **Real browser (Edge, headless, against the live Supabase project):** 14 pet checks and 2 survey
  checks, all passing. The pet is rushed to 0 HP and the death is announced, one careful caption
  gives "1 / 10", a rushed one resets it to "0 / 10", ten careful ones revive it, the HP after a
  reload matches the live HP, and hearts or a thumbs-down bubble appear on like and dislike. The
  survey test answers every question and leaves instantly (no answer lost), and a skip cookie lasts
  30 days and holds for a returning visitor.
- **Confusing behavior I changed on purpose:** two older tests asserted "a fresh login clears
  skips". That was the original design, so I updated them to the new behavior rather than
  working around them.
- **Known limits:** the dead pet is briefly enlarged for about 3 seconds after dying, because it
  reuses the "throwing up" grow effect. Starvation takes 72 real hours, so the PM can only see it
  through the rush path or the unit tests.

## Fourth Product Manager review

> **Fill this in after the demo.** Per the rubric this has to be your real session.

- Date of the Feedback Session: `<date>`
- What I demonstrated: the pet dying at 0 HP, the revival meter and setback, personalities,
  emotions and the feeding animation, and the survey fix.
- PM feedback: `<paste the PM's comments>`

## Changes planned for the next iteration

These come from the review above plus problems I noticed while building this. Re-order them once
the fourth review is in.

1. **Warn before death.** Today the only warning is the "sick" state at 5 rushed captions. Add a
   clear "critical" state and banner when HP drops below 30, so a participant is never surprised
   by a death.
2. **Tune the revival cost with the PM.** 10 careful captions was my first guess. Check whether it
   feels like real effort without being a chore, and whether it should scale with how many times
   the pet has died.
3. **Remind people before the pet starves.** The app already supports email and SMS notification
   choices, so use them for "Pip is getting hungry" before the 72 hour cutoff. This targets the
   original problem directly: the user who forgets to come back.
4. **Choose a personality when adopting.** It is only on the home page now, so new participants
   will not see it until they scroll past the pet.
5. **Keyboard shortcuts for like and dislike.** Arrow keys navigate but only a click or tap can
   react, so fast keyboard users are pushed back towards skipping.
6. **Show deaths and revivals as a visible history** (for example "Pip has died 2 times"), so the
   consequence has some lasting weight.

## Demo script for the PM

1. Sign in, adopt a pet, and pick a personality on the home page.
2. Open a study and press the down arrow quickly about 10 times without liking or disliking
   anything. HP falls by 10 each time, the pet throws up at 5, and at 10 it dies.
3. Rate captions slowly, or like and dislike them. Watch the revival meter and the cookie drop.
   Skip one quickly and the meter starts over.
4. After 10 careful captions the pet comes back.
5. Like a caption (heart eyes) and dislike one (frown) to see the emotions.
