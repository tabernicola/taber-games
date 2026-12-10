import { supabase } from "@/integrations/supabase/client";
import { normalizeDisplayName } from "./accountRules";

export type Profile = {
  id: string;
  display_name: string;
};

/** Read one authenticated user's owner-only profile. */
export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Save the name used by future ranking submissions. */
export async function updateProfileName(userId: string, name: string): Promise<Profile> {
  const { data, error } = await supabase
    .from("profiles")
    .update({ display_name: normalizeDisplayName(name), updated_at: new Date().toISOString() })
    .eq("id", userId)
    .select("id, display_name")
    .single();
  if (error) throw error;
  return data;
}
