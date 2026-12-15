import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_LOGO } from "@/lib/constants";
import { publicStorageUrl } from "@/lib/format";
import type {
  CompanySettings, Department, Designation, Employee, Holiday, LeaveType, Shift,
} from "@/lib/types";

export const getSettings = cache(async (): Promise<CompanySettings> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("company_settings").select("*").eq("id", 1).single();
  if (error || !data) throw new Error("Company settings are missing. Run the database migrations.");
  return {
    ...data,
    late_deduction_day_fraction: Number(data.late_deduction_day_fraction),
    overtime_rate_multiplier: Number(data.overtime_rate_multiplier),
  } as CompanySettings;
});

export interface Branding {
  name: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  logoUrl: string;
  footer: string;
}

export function brandingFrom(s: CompanySettings): Branding {
  return {
    name: s.company_name,
    tagline: s.tagline ?? "",
    address: s.address ?? "",
    phone: s.phone ?? "",
    email: s.email ?? "",
    website: s.website ?? "",
    logoUrl: publicStorageUrl(s.logo_path) ?? DEFAULT_LOGO,
    footer: s.report_footer ?? "",
  };
}

export const getBranding = cache(async () => brandingFrom(await getSettings()));

/**
 * Branding for the employee portal. Employees cannot read company_settings
 * (staff only), so this uses company_branding(), which returns only the public
 * name / logo / contact fields.
 */
export const getPublicBranding = cache(async (): Promise<Branding> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("company_branding");
  const s = (data ?? {}) as Partial<CompanySettings>;
  return brandingFrom({ company_name: "All Sheba Limited", ...s } as CompanySettings);
});

export const getDepartments = cache(async (): Promise<Department[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("departments").select("*").order("name");
  return (data ?? []) as Department[];
});

export const getDesignations = cache(async (): Promise<Designation[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("designations").select("*").order("name");
  return (data ?? []) as Designation[];
});

export const getShifts = cache(async (): Promise<Shift[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("shifts").select("*").order("is_default", { ascending: false }).order("name");
  return (data ?? []) as Shift[];
});

export const getLeaveTypes = cache(async (): Promise<LeaveType[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("leave_types").select("*").order("name");
  return (data ?? []).map((t) => ({ ...t, days_per_year: Number(t.days_per_year), max_carry_days: Number(t.max_carry_days) })) as LeaveType[];
});

/** All holidays, loaded once per request (the table is small: a few rows per year). */
const getAllHolidays = cache(async (): Promise<Holiday[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("holidays").select("*").order("holiday_date");
  return (data ?? []) as Holiday[];
});

/** Holidays in a date range — filtered in memory so any number of ranges costs one query. */
export const getHolidays = cache(async (from?: string, to?: string): Promise<Holiday[]> => {
  const all = await getAllHolidays();
  return all.filter((h) => (!from || h.holiday_date >= from) && (!to || h.holiday_date <= to));
});

export const EMPLOYEE_SELECT =
  "*, departments(name), designations(name), shifts(name, start_time, end_time), employee_weekly_shifts(weekday, shift_id)";

/** Non-archived employees for pickers (operational directory; no sensitive fields). */
export const getActiveEmployees = cache(async (): Promise<Employee[]> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("employees")
    .select(EMPLOYEE_SELECT)
    .is("archived_at", null)
    .order("full_name");
  return (data ?? []) as Employee[];
});

export interface EmployeeOption {
  id: string;
  code: string;
  name: string;
  department: string | null;
  designation: string | null;
  shiftId: string | null;
  /** Weekly schedule: weekday (0 = Sun) → shift id. */
  weekShifts: Record<number, string>;
  photoUrl: string | null;
  joiningDate: string;
  /** Effective weekly off days (own or company default). */
  weeklyOff: number[];
}

export function toEmployeeOption(e: Employee, companyWeeklyOff: number[] = []): EmployeeOption {
  return {
    id: e.id,
    code: e.employee_code,
    name: e.full_name,
    department: e.departments?.name ?? null,
    designation: e.designations?.name ?? null,
    shiftId: e.shift_id,
    weekShifts: Object.fromEntries((e.employee_weekly_shifts ?? []).map((w) => [w.weekday, w.shift_id])),
    photoUrl: publicStorageUrl(e.photo_path),
    joiningDate: e.joining_date,
    weeklyOff: e.weekly_off_days ?? companyWeeklyOff,
  };
}
