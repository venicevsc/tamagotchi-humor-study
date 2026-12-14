import type { SupabaseClient } from "@supabase/supabase-js";

import { PET_RULES, type PetVote } from "@/lib/pet";
import { equippableAccessory, type PetAccessoryId, type PetProgress } from "@/lib/pet-accessories";
import { normalizePersonality, type PetPersonalityId } from "@/lib/pet-personality";
import { fetchActiveStudyCaptionIds, fetchRatedCaptionIds } from "@/lib/studies";

/** What the page needs to draw the pet. Plain data, safe to pass to a client component. */
export type PetSnapshot = {
  name: string;
  adoptedAt: string;
  votes: PetVote[];
  /** Captions rated before the loaded history, which must not count again. */
  settledCaptionIds: string[];
  /** Every caption in the open studies is rated, so there is nothing left to do. */
  resting: boolean;
  /** The accessory being worn (always one that is currently unlocked), or null. */
  accessory: PetAccessoryId | null;
  /** How the pet talks. Cosmetic only. */
  personality: PetPersonalityId;
  /** Activity totals that decide which accessories are unlocked. */
  progress: PetProgress;
  /** Server clock when this was loaded, so server and browser first render the same mood. */
  asOf: number;
};

export const PET_NAME_MAX_LENGTH = 20;

/**
 * True when the person has liked or disliked every caption in the studies open to
 * them. With nothing left to rate the pet can't be fed, so it rests instead of
 * starving. Any failure counts as "not resting", which is the safe side.
 */
export async function fetchRestingState(supabase: SupabaseClient, profileId: string): Promise<boolean> {
  const [{ ids, error: idsError }, { ids: ratedIds, error: ratedError }] = await Promise.all([
    fetchActiveStudyCaptionIds(supabase, new Date(), { includePrivateStudies: true }),
    fetchRatedCaptionIds(supabase, profileId),
  ]);
  if (idsError || ratedError) return false;
  return ids.length > 0 && ids.every((id) => ratedIds.has(id));
}

/**
 * Totals that unlock accessories. Own rows only, thanks to row-level security.
 * `captionsRated` counts captions liked or disliked, one per caption however often
 * it comes round again (caption_votes holds one row per person and caption).
 */
export async function fetchPetProgress(supabase: SupabaseClient, profileId: string): Promise<PetProgress | null> {
  const [captions, studies] = await Promise.all([
    // Ratings tapped in under a second don't count towards accessories.
    supabase
      .from("study_caption_vote_events")
      .select("caption_id")
      .eq("profile_id", profileId)
      .gte("time_to_vote_ms", PET_RULES.fastVoteMs)
      .limit(1000),
    supabase
      .from("study_participations")
      .select("study_id", { count: "exact", head: true })
      .eq("profile_id", profileId)
      .not("started_at", "is", null)
      .not("ended_at", "is", null),
  ]);
  if (captions.error || studies.error) {
    console.error("[pet] load progress failed", captions.error ?? studies.error);
    return null;
  }
  const rated = new Set((captions.data ?? []).map((row) => row.caption_id));
  return { captionsRated: rated.size, studiesCompleted: studies.count ?? 0 };
}

export function normalizePetName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.replace(/\s+/g, " ").trim();
  return name.length >= 1 && name.length <= PET_NAME_MAX_LENGTH ? name : null;
}

/**
 * Loads the signed-in participant's pet and their latest captions. Returns
 * `{ pet: null }` before they have adopted one. Row-level security means this can
 * only ever read the caller's own pet and votes.
 */
export async function fetchPetSnapshot(
  supabase: SupabaseClient,
  profileId: string
): Promise<{ pet: PetSnapshot | null; error: boolean }> {
  const { data: petRow, error: petError } = await supabase
    .from("pets")
    .select("name, adopted_at, accessory, personality")
    .eq("profile_id", profileId)
    .maybeSingle();

  if (petError) {
    console.error("[pet] load pet failed", petError);
    return { pet: null, error: true };
  }
  if (!petRow) return { pet: null, error: false };

  // The whole recent history since adoption: health, death and revival are replayed
  // from it (see src/lib/pet.ts), so a pet that died stays dead across page loads.
  const { data: voteRows, error: voteError } = await supabase
    .from("study_caption_navigation_events")
    .select("caption_id, created_datetime_utc, time_to_next_caption_ms")
    .eq("profile_id", profileId)
    .gte("created_datetime_utc", petRow.adopted_at)
    .order("created_datetime_utc", { ascending: false })
    .limit(PET_RULES.historyLimit);

  if (voteError) {
    console.error("[pet] load recent votes failed", voteError);
    return { pet: null, error: true };
  }

  // When each caption was first liked or disliked. A caption answered by the time
  // it was moved past was not skipped, so it can never count as rushed. If this
  // lookup fails the captions count as skipped.
  const { data: ratedRows, error: ratedError } = await supabase
    .from("study_caption_vote_events")
    .select("caption_id, created_datetime_utc")
    .eq("profile_id", profileId)
    .order("created_datetime_utc", { ascending: false })
    .limit(1000);
  if (ratedError) {
    console.error("[pet] load rated captions failed", ratedError);
  }
  const firstRatedAt = new Map<string, number>();
  (ratedRows ?? []).forEach((row) => {
    const id = row.caption_id as string;
    const at = Date.parse(row.created_datetime_utc);
    firstRatedAt.set(id, Math.min(at, firstRatedAt.get(id) ?? at));
  });

  // Ratings from before the loaded history (before adoption, or further back than
  // we load) mark captions that have already had their turn.
  const historyIsFull = (voteRows ?? []).length >= PET_RULES.historyLimit;
  const historyStart = historyIsFull
    ? Math.min(...(voteRows ?? []).map((row) => Date.parse(row.created_datetime_utc))) - PET_RULES.sickMemoryMs
    : Date.parse(petRow.adopted_at);
  const settledCaptionIds = [...firstRatedAt].filter(([, at]) => at < historyStart).map(([id]) => id);

  // If the totals can not be read, show the pet bare rather than guess what is unlocked.
  const progress = (await fetchPetProgress(supabase, profileId)) ?? { captionsRated: 0, studiesCompleted: 0 };

  return {
    pet: {
      name: petRow.name,
      adoptedAt: petRow.adopted_at,
      votes: (voteRows ?? []).map((row) => ({
        at: row.created_datetime_utc,
        timeToVoteMs: row.time_to_next_caption_ms,
        // The vote is saved just before moving on, but allow for it landing late.
        rated:
          (firstRatedAt.get(row.caption_id as string) ?? Infinity) <=
          Date.parse(row.created_datetime_utc) + 5000,
        captionId: row.caption_id as string,
      })),
      settledCaptionIds,
      resting: await fetchRestingState(supabase, profileId),
      accessory: equippableAccessory(petRow.accessory, progress),
      personality: normalizePersonality(petRow.personality),
      progress,
      asOf: Date.now(),
    },
    error: false,
  };
}
