import type { SupabaseClient } from "@supabase/supabase-js";

export async function uploadMatchVerificationEvidence(
  supabase: SupabaseClient,
  userId: string,
  caseId: string,
  file: File
): Promise<{ error: string | null }> {
  const isReplay = file.name.toLowerCase().endsWith(".replay");
  const allowed = new Set(["image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm", "application/zip", "application/octet-stream"]);
  if (!allowed.has(file.type) && !isReplay) {
    return { error: "Upload a JPG, PNG, WebP screenshot, MP4/WebM video, ZIP replay, or .replay file." };
  }
  if (file.size > 50 * 1024 * 1024) return { error: "Evidence files must be 50 MB or smaller." };
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-100) || "evidence";
  const path = userId + "/" + caseId + "/" + Date.now() + "-" + safeName;
  const { error: uploadError } = await supabase.storage.from("vypr-match-evidence").upload(path, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type || "application/octet-stream",
  });
  if (uploadError) return { error: uploadError.message };
  const evidenceType = file.type.startsWith("image/") ? "screenshot"
    : file.type.startsWith("video/") ? "video"
    : file.type === "application/zip" || isReplay ? "replay" : "other";
  const { error: rowError } = await supabase.from("match_verification_evidence").insert({
    verification_case_id: caseId,
    submitted_by: userId,
    evidence_type: evidenceType,
    storage_path: path,
    extraction_status: "pending",
  });
  if (rowError) {
    await supabase.storage.from("vypr-match-evidence").remove([path]);
    return { error: rowError.message };
  }
  return { error: null };
}

export async function findVerificationCase(
  supabase: SupabaseClient,
  parent: "challenge_id" | "tournament_match_id",
  parentId: string
): Promise<{ id: string | null; error: string | null }> {
  const { data, error } = await supabase.from("match_verification_cases")
    .select("id").eq(parent, parentId).maybeSingle();
  return { id: data?.id || null, error: error?.message || null };
}
