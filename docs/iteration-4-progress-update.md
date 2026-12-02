# Semester Project, Part 5: Iteration 4 progress update

**Application:** funnystudy (the Humor Study participant app), with the Study Pet upgrade
**Deployed URL:** https://funnystudy-orcin.vercel.app
**How to review:** sign in with Google, adopt a pet on the home page, open a study, and try the
demo script at the bottom.

## User persona

A funnystudy participant who lacks the motivation to put effort into rating captions because
nothing rewards the effort. The jokes may not match their interests, so they mass-skip, or they
only aim for completion.

## How the pet motivates this user to rate more captions

| Feature | Why it makes them rate |
|---|---|
| Wardrobe with locked milestones | Gives a visible goal ("Rate 3 more captions" for the bow tie). Items unlock only by liking or disliking **new** captions, so skipping or re-tapping old ones earns nothing. |
| HP that can reach 0, and death | Mass-skipping now has a visible cost. Ten rushed skips in a row kills the pet. |
| Revival takes 10 careful captions | The way to get the pet back is the behavior the study needs: slowing down or rating. |
| Like **and** dislike | Someone who does not find a joke funny has an honest answer that costs nothing, instead of skipping. |
| Personalities, emotions, feeding | Each rating gets an immediate, personal reaction, so rating feels like interacting with something. |
| Keyboard shortcuts | Rating takes one keypress, the same effort as skipping, so there is less reason to skip. |
| Each caption counts once | Progress only comes from new captions, which is what the study needs data on. |

## Third Product Manager review (the feedback behind this iteration)

> "I really like the direction you're taking this in! The pet system is a creative way to give
> users an incentive to keep rating captions", with particular praise for the wardrobe and locked
> milestones. The PM asked for the five things below.

## What changed after Iteration 3

| PM feedback | What I changed |
|---|---|
| **Login:** I still have to sign in twice because the first attempt fails. | Found the cause: the sign-in secret is stored in a cookie on the address you start from, but Google returned everyone to `funnystudy-orcin.vercel.app`. Starting from any other address (such as the deployment link I had submitted) lost the cookie, so the first attempt failed and the second, now on the main address, worked. The production site now moves visitors to the main address before sign-in starts. |
| **Pet mechanics:** HP can reach 0, the repeated survey is fixed, and there are consequences. | Rush damage was only counted over the last 10 captions, which stopped HP at 20. The rules now replay the recent history, so HP reaches exactly 0 and the pet dies (also after 72 hours without a caption). Reviving needs 10 careful captions in a row, and a rushed one starts over. The survey no longer repeats: the last answer saves immediately (it used to be lost if you left within 3.6 seconds) and skipped questions are remembered for 30 days. |
| **More interactions:** personalities, emotions, feeding animations. | Cheerful, Sassy and Sleepy personalities (they change how the pet talks, never how hard it is to keep alive); heart eyes, grumpy, chewing and ghost faces; a cookie that drops into the pet's mouth for each careful caption. |
| **Keyboard shortcuts** for liking and disliking. | `L` likes and `D` dislikes, next to the existing up and down arrows. A key hint appears under the buttons on devices with a mouse. |
| **Previously rated captions** come round again and raise HP a second time. | Each caption now counts once. Seeing it again gives no HP, no food, no revival progress and no unlock progress, and racing past it costs nothing. A note under the buttons says "You've rated this one before, so it won't count for your pet again." Wardrobe progress now counts captions liked or disliked, one each. |

### Checking that the changes fix the problem without new confusion

- **Automated:** 36 pet-rule tests, 4 sign-in redirect tests, 29 routing tests, 34 settings tests and
  6 image tests pass. Type-check and lint have no errors.
- **Real browser (Edge, headless, against the live Supabase project):** death at 0 / 100, the
  revival meter, setback and revival, survey answers surviving an immediate exit, remembered skips,
  `L` and `D` voting, and revisited captions changing neither HP nor the unlock count.
- **Behavior I changed on purpose:** accessory milestones used to count every caption moved past,
  including skipped ones. They now count only captions liked or disliked, so progress already shown
  may be lower than before.
- **Known limits:** a participant who has rated every caption in the open studies cannot feed the
  pet until there are new ones. Starvation takes 72 real hours, so it is only covered by tests.

## Fourth Product Manager review

> **Fill this in after the demo.** Per the rubric this has to be your real session.

- Date of the Feedback Session: `<date>`
- What I demonstrated: one-step sign-in, the pet dying and being revived, `L` and `D` shortcuts,
  repeat captions not counting, personalities and feeding.
- PM feedback: `<paste the PM's comments>`

## Changes planned for the next iteration

These come from the review above plus problems noticed while building this. Re-order them once the
fourth review is in.

1. **Warn before death.** The only warning today is the "sick" state at 5 rushed captions. Add a
   clear "critical" state below 30 HP so a death is never a surprise.
2. **Handle running out of new captions.** Since each caption counts once, decide with the PM what
   keeps a pet alive for someone who has rated everything (pause hunger, or a small daily snack).
3. **Remind people before the pet starves,** using the email and SMS notification choices the app
   already collects. This targets the participant who forgets to come back.
4. **Show progress to the next unlock during a study,** not only on the home page, to strengthen
   the milestone motivation the PM liked.
5. **Choose a personality when adopting,** so new participants discover it.
6. **Tune the revival cost** (10 careful captions was a first guess).

## Demo script for the PM

1. Open the deployed URL and sign in once with Google.
2. Adopt a pet and pick a personality.
3. In a study, press `L` or `D` on a few captions and watch the reaction.
4. Go back up to a caption you rated: the note says it will not count again.
5. Press the down arrow quickly about 10 times on new captions: the pet throws up at 5 and dies at 10.
6. Rate slowly to revive it, and watch the revival meter.
