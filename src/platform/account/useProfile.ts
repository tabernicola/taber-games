import type { User } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import { fallbackDisplayName } from "./accountRules";
import { fetchProfile } from "./profile";

/** Load the current account profile and expose a metadata fallback name. */
export function useProfile(user: User | null) {
  const query = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: () => fetchProfile(user!.id),
    enabled: Boolean(user),
  });
  const displayName = query.data?.display_name ?? fallbackDisplayName(user);
  return { ...query, displayName };
}
