"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertRole } from "@/lib/auth";
import { check, runAction } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { LATE_REASONS } from "@/lib/constants";

export interface SelfAttendanceResult {
  ok: boolean;
  result: "accepted" | "outside_radius" | "low_accuracy" | "not_configured" | "duplicate" | "not_checked_in";
  message: string;
  gps_verified: boolean;
  distance_m: number | null;
  accuracy_m: number | null;
  radius_m: number;
  max_accuracy_m: number;
  time: string | null;
  status: string | null;
  late_minutes: number | null;
}

const schema = z.object({
  kind: z.enum(["check_in", "check_out"]),
  // Raw device readings only. The server computes distance and decides; no
  // client-side "verified" flag is accepted.
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  accuracy: z.number().min(0).max(100000).nullable(),
  late_reason: z.union([z.enum(LATE_REASONS), z.literal("")]).optional(),
  late_note: z.string().trim().max(500).optional(),
});

export async function selfAttendance(input: unknown) {
  return runAction(schema, input, async (v) => {
    await assertRole("employee");
    const supabase = await createClient();
    const { data } = check(
      await supabase.rpc("self_attendance", {
        p_kind: v.kind,
        p_lat: v.latitude,
        p_lng: v.longitude,
        p_accuracy: v.accuracy,
        p_late_reason: v.late_reason || null,
        p_late_note: v.late_note || null,
      }),
    );
    const result = data as SelfAttendanceResult;
    if (result.ok) {
      // /me itself is refreshed by the page (router.refresh) after the reply arrives;
      // revalidating it here as well left the button spinning on iPhone Safari.
      revalidatePath("/admin");
      revalidatePath("/admin/attendance");
    }
    return result;
  });
}

/** "Send live location": one reading sent by the employee (only if the admin enabled it). Not attendance. */
export async function shareFieldLocation(input: unknown) {
  return runAction(
    z.object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      accuracy: z.number().min(0).max(100000),
      note: z.string().trim().max(200).optional(),
    }),
    input,
    async (v) => {
      await assertRole("employee");
      const supabase = await createClient();
      const { data } = check(await supabase.rpc("share_field_location", {
        p_lat: v.latitude, p_lng: v.longitude, p_accuracy: v.accuracy, p_note: v.note || null,
      }));
      revalidatePath("/admin/attendance/locations");
      return data as { ok: boolean; time: string; accuracy_m: number };
    },
  );
}
