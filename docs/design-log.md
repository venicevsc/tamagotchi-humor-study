# Study Pet design log

How the pet changed over five rounds of product manager feedback.

**Who it's for:** a study participant who has little reason to put effort into rating captions. The
jokes may not match their taste, so they mass-skip, or they only want to finish.

## 1. A pet that needs you

Built the first version: adopt a pet, feed it by rating captions. Neglect it and it gets hungry, then
fades away. Rush and it throws up.

## 2. Make the reaction visible

Sped up image loading, added a health bar that reacts to every caption, and made rushing easier to
notice.

## 3. Clearer and more rewarding

Feedback: the pet was too small, it was hard to tell how much health was left, and the only
alternative to liking a caption was skipping it, which cost health.

- Made the pet much larger and showed HP as "72 / 100" with a notice for every loss.
- Added a dislike button, and shrank the distracting full-screen heart animation.
- Added a wardrobe of accessories unlocked by taking part.

## 4. Real consequences

Feedback: HP could never reach 0, the onboarding survey kept coming back, sign-in failed on the first
attempt, and re-rating old captions added health again.

- Found that damage was only counted over the last ten captions, which capped it. Now the pet can die,
  and needs ten careful captions in a row to come back.
- Fixed two causes of the repeating survey and the cause of the failed first sign-in.
- Made each caption count only once. Added personalities, emotions, a feeding animation and `L` / `D`
  keyboard shortcuts.

## 5. Consistent and fair

Feedback: skipping slowly still healed the pet, some fast skips cost health and others didn't, and
consequences felt sudden.

- Only a like or dislike on a new caption heals. A slow skip does nothing; a fast one always costs 10.
- Fixed a bug where a slightly stale page refresh silently restored lost health.
- Added warnings before the pet is in danger and always-visible revival instructions.
- Studies now resume at the first unrated caption, and there's a proper page for when everything is
  rated.

## Still on the list

- Restart the hunger clock when new captions appear after a pet has been resting.
- Check the warning boxes on a phone-sized screen.
- Show rating progress on each study card.
