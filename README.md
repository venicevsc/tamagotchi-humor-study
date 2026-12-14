# Tamagotchi Humor Study: the pet dies if you don't pay attention

**[Live app](https://funnystudy-orcin.vercel.app)** (Google sign-in) · Next.js 16 · React 19 · TypeScript · Supabase · Vercel

<img src="docs/images/study-pet.png" alt="The study pet with its HP bar, wardrobe of unlockable accessories and three personalities" width="600">

This is part of **The Humor Project**, my semester-long project for a Design for Generative AI class.
The humor study app is the course's codebase. **The Study Pet, and everything described below as
mine, is my addition to it.**

## The problem I noticed

The study asks people to rate captions, but nothing rewards actually reading them and nothing happens
if you don't. If the jokes aren't your taste, or you only want to be done, you can skip through the
whole thing. The study still records a completion, and learns very little from it.

## My idea: a Tamagotchi

I wanted people to *care* about rating carefully, so I gave them something to take care of. You adopt
a little creature that lives in the corner of the study, and its life depends on how you take part.

| You do this | Your pet does this |
| --- | --- |
| Read a new caption, then like or dislike it | Eats a cookie and heals 10 HP |
| Move on in under a second, even after tapping like | Loses 10 HP |
| Skip five like that in a row | Throws up |
| Skip ten in a row, or stay away for 3 days | Dies |
| Rate 10 new captions in a row after that | Comes back to life |
| Keep rating | Unlocks a bow tie, sunglasses, a party hat, a graduation cap and a crown |

It also has three personalities (cheerful, sassy and sleepy), and reacts with heart eyes when you like
something and a grumpy frown when you don't.

## Five rounds of feedback

This wasn't built in one sitting. I demoed it to a product manager every round and changed it based on
what broke or confused them.

| Round | What I learned | What changed |
| --- | --- | --- |
| 1 | The idea needed to be playable | Pet that gets hungry from neglect and sick from rushing |
| 2 | Reactions were too easy to miss, and images loaded slowly | Faster images, a health bar that reacts to every caption |
| 3 | Pet too small, HP unclear, skipping was the only way to say "not funny" | Bigger pet, "72 / 100" HP, a dislike button, unlockable accessories |
| 4 | HP never reached 0, sign-in failed on the first try, old captions could be farmed | Death and revival, personalities, the sign-in fix, each caption counts once |
| 5 | Slow skipping still healed the pet, and consequences felt sudden | Only ratings heal, warnings before anything bad happens, studies resume where you left off |

The full notes are in [docs/design-log.md](docs/design-log.md).

## Engineering I'm proud of

- **The pet's health is never stored.** It is calculated from the history of what you actually did, by
  one pure function ([`src/lib/pet.ts`](src/lib/pet.ts)) that runs on both the server and the browser.
  There's no saved "HP" number to drift out of sync or be edited.
- **The "too fast" rule is based on data.** I checked it against 51,576 real caption views in the
  course database, where the median view lasts over two seconds.
- **A sign-in bug that only happened the first time.** The login secret was stored in a cookie on
  whichever Vercel address you started from, but Google always sent you back to the main one. The fix
  moves visitors to the main address before sign-in starts.
- **HP that quietly came back.** Saves are queued, so a page refresh could deliver a snapshot a few
  seconds old and overwrite what had just happened. I traced it with logging and made the live state
  win once the player has done something.

## Authentication and security

- Google OAuth through Supabase Auth, with cookie-based sessions.
- **Row-level security** in the database: you can only read and change your own pet and your own votes,
  even if you call the database directly with the public key.
- No service-role key anywhere. Every query runs as the signed-in user.
- Unlocks are checked on the server, so a hand-made request can't equip an accessory you haven't earned.
- Secrets live in environment variables and have never been committed.

## Tests

```sh
npm run test:pet            # pet rules and accessory unlocks
npm run test:signin         # the sign-in redirect
npm run test:demographics   # onboarding and study routing
npm run test:settings       # account settings
npm run test:images         # caption images
```

## Running it locally

Needs Node 24 and a Supabase project with Google sign-in enabled.

1. Create `.env.local`:
   ```
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
   NEXT_PUBLIC_GOOGLE_CLIENT_ID=...
   NEXT_PUBLIC_SITE_URL=http://localhost:3002
   ```
2. Add `http://localhost:3002/auth/callback` to Supabase's redirect URLs.
3. Set up the database: see [docs/setup.md](docs/setup.md).
4. `npm install`, then `npm run dev`.

## How I built it

I used Claude Code as an AI pair programmer, which fits a class about designing with generative AI.
The problem, the pet idea and the product decisions are mine, along with taking each round of feedback
and deciding what to do about it.

## The rest of The Humor Project

- [Venice-Style Jokes](https://github.com/venicevsc/venice-style-jokes): AI captions in the dad-joke style my friend Dirk and I text in
- [Humor Chains](https://github.com/venicevsc/humorchains): build multi-step AI prompt chains
- [Humor Admin](https://github.com/venicevsc/humoradmin): role-based admin panel for the data behind it all
