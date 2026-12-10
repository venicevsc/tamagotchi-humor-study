# Database and deployment setup

## Using the course database copy

The course snapshot turns on row-level security for the study tables but ships no access rules, so a
normal signed-in participant sees no studies and cannot vote. After restoring it into your own new
Supabase project, run these in the SQL editor, in order:

1. `supabase/migrations/20261106120000_add_study_pets.sql` (the pet table)
2. `supabase/migrations/20261123120000_add_pet_accessory.sql` (pet accessories)
3. `supabase/migrations/20261201120000_add_pet_personality.sql` (pet personalities)
4. `supabase/course-setup/01_course_access.sql` (participants read studies; read and write only their
   own votes and saves)
5. `supabase/course-setup/02_open_sample_studies.sql` (the snapshot's studies have all ended; this
   reopens two for development)

The two `course-setup` files are for the course copy only, not for a production database.

## Sign-in redirects

The `/auth/login` handler sends Supabase a clean callback URL (`/auth/callback`) with no query
parameters so it matches the allow-list exactly. The page to return to is kept in a short-lived cookie.
Add every callback URL you use to Supabase's redirect URLs.

In production, set `NEXT_PUBLIC_SITE_URL` to the one address people should use. Visitors on any other
address are redirected there before signing in (`src/lib/canonical-host.ts`).

## AWS Amplify

The course also supports AWS Amplify Hosting through the committed `amplify.yml`. Set
`NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and
`NEXT_PUBLIC_GOOGLE_CLIENT_ID` for each branch, and rebuild after changing them.
