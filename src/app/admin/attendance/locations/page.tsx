import type { Metadata } from "next";
import Link from "next/link";
import { Navigation } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/shared/page-header";
import { FilterBar, Pagination } from "@/components/shared/filters";
import { EmptyState } from "@/components/shared/empty-state";
import { requirePageRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getActiveEmployees, getSettings } from "@/lib/data";
import { isISODate, pageParams, param } from "@/lib/params";
import { addDays, formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Field Locations" };

interface Ping {
  id: string;
  latitude: number;
  longitude: number;
  accuracy_m: number;
  note: string | null;
  captured_at: string;
  employees: { full_name: string; employee_code: string } | null;
}

/** Locations sent by employees working outside the office ("Send live location"). Not attendance. */
export default async function FieldLocationsPage({ searchParams }: PageProps<"/admin/attendance/locations">) {
  await requirePageRole("admin");
  const sp = await searchParams;
  const { page, pageSize, from, to } = pageParams(sp, 50);
  const employee = param(sp, "employee");
  const date = param(sp, "date");
  const supabase = await createClient();
  const settings = await getSettings();
  let q = supabase
    .from("field_location_pings")
    .select("id, latitude, longitude, accuracy_m, note, captured_at, employees(full_name, employee_code)", { count: "exact" });
  if (employee) q = q.eq("employee_id", employee);
  if (isISODate(date)) {
    // Local day in the company timezone (Dhaka is UTC+6, no DST).
    q = q.gte("captured_at", `${date}T00:00:00+06:00`).lt("captured_at", `${addDays(date, 1)}T00:00:00+06:00`);
  }
  const [{ data, count }, employees] = await Promise.all([q.order("captured_at", { ascending: false }).range(from, to), getActiveEmployees()]);
  const rows = (data ?? []) as unknown as Ping[];
  const enabled = employees.filter((e) => e.field_location_enabled);

  return (
    <>
      <PageHeader
        title="Field Locations"
        description="Where employees working outside the office sent their location from (button “Send live location” in their app). This is not attendance."
      />
      <Card className="mb-4 p-4 text-sm">
        <p className="font-medium">Allowed to send ({enabled.length})</p>
        <p className="mt-1 text-muted-foreground">
          {enabled.length
            ? enabled.map((e, i) => (
                <span key={e.id}>{i > 0 && ", "}<Link className="text-brand hover:underline" href={`/admin/employees/${e.id}`}>{e.full_name}</Link></span>
              ))
            : "Nobody yet."}{" "}
          Turn it on or off on the employee&apos;s profile → “Live location sharing”.
        </p>
      </Card>
      <Card className="gap-0 py-0">
        <div className="border-b p-4">
          <FilterBar
            filters={[
              { type: "select", name: "employee", label: "Employee", options: employees.map((e) => ({ value: e.id, label: e.full_name })) },
              { type: "date", name: "date", label: "Date" },
            ]}
          />
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={Navigation} title="No locations sent yet" description="Allowed employees send their location from the “Send live location” button on their phone." />
        ) : (
          <div className="overflow-x-auto">
            <Table className="text-[13px]">
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Date &amp; time</TableHead>
                  <TableHead>Employee</TableHead>
                  <TableHead>Note</TableHead>
                  <TableHead className="text-right">Accuracy</TableHead>
                  <TableHead className="pr-4">Location</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id} className="align-top">
                    <TableCell className="tabular pl-4 whitespace-nowrap">{formatDateTime(r.captured_at, settings.timezone)}</TableCell>
                    <TableCell>
                      <span className="block font-medium">{r.employees?.full_name}</span>
                      <span className="tabular text-xs text-muted-foreground">{r.employees?.employee_code}</span>
                    </TableCell>
                    <TableCell className="max-w-72 whitespace-normal">{r.note ?? <span className="text-muted-foreground">—</span>}</TableCell>
                    <TableCell className="tabular text-right">±{Math.round(Number(r.accuracy_m))} m</TableCell>
                    <TableCell className="pr-4">
                      <a href={`https://www.google.com/maps?q=${r.latitude},${r.longitude}`} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-brand hover:underline">
                        Open in map
                      </a>
                      <span className="tabular block text-xs text-muted-foreground">{Number(r.latitude).toFixed(5)}, {Number(r.longitude).toFixed(5)}</span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <Pagination page={page} pageSize={pageSize} total={count ?? 0} />
      </Card>
    </>
  );
}
