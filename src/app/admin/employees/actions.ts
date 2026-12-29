"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertRole } from "@/lib/auth";
import { ActionError, check, runAction } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { employeeSchema, optionalText, salarySchema, uuid } from "@/lib/validation";

const createSchema = employeeSchema.extend({
  // "" (not provided) must be matched before coercion, otherwise it becomes 0.
  basic_salary: z.union([z.literal(""), z.coerce.number().min(0, "Must be 0 or more").max(100_000_000)]).optional(),
  allowances: z.union([z.literal(""), z.coerce.number().min(0, "Must be 0 or more").max(100_000_000)]).optional(),
});

export async function createEmployee(input: unknown) {
  return runAction(createSchema, input, async (data) => {
    await assertRole("admin");
    const supabase = await createClient();
    const { data: id } = check(await supabase.rpc("save_employee", { p_id: null, p: data }));
    revalidatePath("/admin/employees");
    return { id: id as string };
  });
}

export async function updateEmployee(input: unknown) {
  return runAction(employeeSchema.extend({ id: uuid }), input, async ({ id, ...data }) => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.rpc("save_employee", { p_id: id, p: data }));
    revalidatePath("/admin/employees");
    revalidatePath(`/admin/employees/${id}`);
    return { id };
  });
}

export async function archiveEmployee(input: unknown) {
  return runAction(z.object({ id: uuid, reason: z.string().trim().min(3, "Enter a reason").max(300) }), input, async ({ id, reason }) => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("employees").update({ archived_at: new Date().toISOString(), archived_reason: reason }).eq("id", id));
    revalidatePath("/admin/employees");
    revalidatePath(`/admin/employees/${id}`);
    return { ok: true as const, message: "Employee archived" };
  });
}

export async function restoreEmployee(input: unknown) {
  return runAction(z.object({ id: uuid }), input, async ({ id }) => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("employees").update({ archived_at: null, archived_reason: null }).eq("id", id));
    revalidatePath("/admin/employees");
    revalidatePath(`/admin/employees/${id}`);
    return { ok: true as const, message: "Employee restored" };
  });
}

export async function addSalary(input: unknown) {
  return runAction(salarySchema, input, async (data) => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("salary_structures").insert(data));
    revalidatePath(`/admin/employees/${data.employee_id}`);
    return { ok: true as const, message: "Salary updated" };
  });
}

const docSchema = z.object({
  employee_id: uuid,
  title: z.string().trim().min(1, "Enter a title").max(120),
  category: z.enum(["contract", "id", "certificate", "cv", "letter", "other"]),
  file_path: z.string().min(5).max(400),
  file_name: z.string().min(1).max(255),
  file_size: z.number().int().positive().max(10 * 1024 * 1024),
  mime_type: optionalText(120),
});

export async function addDocument(input: unknown) {
  return runAction(docSchema, input, async (data) => {
    await assertRole("admin");
    if (!data.file_path.startsWith(`${data.employee_id}/`)) throw new ActionError("Invalid file location.");
    const supabase = await createClient();
    check(await supabase.from("employee_documents").insert(data));
    revalidatePath(`/admin/employees/${data.employee_id}`);
    return { ok: true as const, message: "Document uploaded" };
  });
}

export async function getDocumentUrl(input: unknown) {
  return runAction(z.object({ id: uuid }), input, async ({ id }) => {
    await assertRole("admin");
    const supabase = await createClient();
    const { data: doc } = check(await supabase.from("employee_documents").select("*").eq("id", id).single());
    const { data, error } = await supabase.storage.from("employee-documents").createSignedUrl(doc.file_path, 120, { download: doc.file_name });
    if (error || !data) throw new ActionError("Could not open the document.");
    await supabase.rpc("log_event", {
      p_action: "download", p_entity: "employee_documents", p_entity_id: id,
      p_summary: `Downloaded document "${doc.title}"`,
    });
    return { url: data.signedUrl };
  });
}

export async function deleteDocument(input: unknown) {
  return runAction(z.object({ id: uuid }), input, async ({ id }) => {
    await assertRole("admin");
    const supabase = await createClient();
    const { data: doc } = check(await supabase.from("employee_documents").select("*").eq("id", id).single());
    await supabase.storage.from("employee-documents").remove([doc.file_path]);
    check(await supabase.from("employee_documents").delete().eq("id", id));
    revalidatePath(`/admin/employees/${doc.employee_id}`);
    return { ok: true as const, message: "Document deleted" };
  });
}

const hhmm24 = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");
const dayChoice = z.union([
  uuid,
  z.literal(""),
  z.object({ start: hhmm24, end: hhmm24 }).refine((t) => t.end > t.start, { message: "End time must be after start time" }),
]);

function label12(t: string) {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** Reuse the custom shift with these times, or create it ("Custom 11:00 AM – 6:00 PM", 15 min grace). */
async function findOrCreateCustomShift(supabase: Awaited<ReturnType<typeof createClient>>, start: string, end: string): Promise<string> {
  const { data: found } = await supabase.from("shifts").select("id").eq("is_custom", true)
    .eq("start_time", start).eq("end_time", end).limit(1).maybeSingle<{ id: string }>();
  if (found) return found.id;
  const { data: made } = check(await supabase.from("shifts").insert({
    name: `Custom ${label12(start)} – ${label12(end)}`, start_time: start, end_time: end,
    grace_minutes: 15, is_default: false, is_active: true, is_custom: true,
  }).select("id").single());
  return (made as { id: string }).id;
}

/** Employee form "Custom time…": the shift id to save as the employee's own shift. */
export async function ensureCustomShift(input: unknown) {
  return runAction(
    z.object({ start: hhmm24, end: hhmm24 }).refine((t) => t.end > t.start, { message: "End time must be after start time", path: ["end"] }),
    input,
    async ({ start, end }) => {
      await assertRole("admin");
      return { id: await findOrCreateCustomShift(await createClient(), start, end) };
    },
  );
}

/**
 * Weekly shift schedule: per weekday (0 = Sunday) a shift id, "" (employee's own
 * shift), "off" (weekly holiday) or a custom { start, end } time — stored as a
 * reusable "Custom …" shift. Weekly holidays update the employee's weekly off days.
 */
export async function saveWeeklyShifts(input: unknown) {
  return runAction(
    z.object({ employee_id: uuid, days: z.array(z.union([dayChoice, z.literal("off")])).length(7) }),
    input,
    async ({ employee_id, days: choices }) => {
      await assertRole("admin");
      const supabase = await createClient();
      // Weekly holidays: write only when they differ from what applies now.
      const off = choices.map((c, d) => (c === "off" ? d : -1)).filter((d) => d >= 0);
      const [{ data: emp }, { data: cs }] = await Promise.all([
        supabase.from("employees").select("weekly_off_days").eq("id", employee_id).single<{ weekly_off_days: number[] | null }>(),
        supabase.from("company_settings").select("weekly_off_days").eq("id", 1).single<{ weekly_off_days: number[] }>(),
      ]);
      const effective = [...(emp?.weekly_off_days ?? cs?.weekly_off_days ?? [])].sort().join(",");
      if (off.join(",") !== effective) {
        check(await supabase.from("employees").update({ weekly_off_days: off }).eq("id", employee_id));
      }
      const days: string[] = [];
      for (const c of choices) {
        if (c === "off") { days.push(""); continue; }
        if (typeof c === "string") { days.push(c); continue; }
        days.push(await findOrCreateCustomShift(supabase, c.start, c.end));
      }
      const set = days.map((shift_id, weekday) => ({ employee_id, weekday, shift_id })).filter((d) => d.shift_id);
      const clear = days.map((s, weekday) => (s ? -1 : weekday)).filter((w) => w >= 0);
      if (clear.length) check(await supabase.from("employee_weekly_shifts").delete().eq("employee_id", employee_id).in("weekday", clear));
      if (set.length) check(await supabase.from("employee_weekly_shifts").upsert(set, { onConflict: "employee_id,weekday" }));
      revalidatePath(`/admin/employees/${employee_id}`);
      revalidatePath("/admin/attendance");
      revalidatePath("/entry");
      return { ok: true as const, message: set.length ? "Weekly shift schedule saved" : "Weekly schedule cleared — the employee's own shift is used every day" };
    },
  );
}

/** Allow / stop "Send live location" for one employee. */
export async function setFieldLocation(input: unknown) {
  return runAction(z.object({ employee_id: uuid, enabled: z.boolean() }), input, async ({ employee_id, enabled }) => {
    await assertRole("admin");
    const supabase = await createClient();
    check(await supabase.from("employees").update({ field_location_enabled: enabled }).eq("id", employee_id));
    revalidatePath(`/admin/employees/${employee_id}`);
    revalidatePath("/admin/attendance/locations");
    return { ok: true as const, message: enabled ? "Live location sharing turned on" : "Live location sharing turned off" };
  });
}
