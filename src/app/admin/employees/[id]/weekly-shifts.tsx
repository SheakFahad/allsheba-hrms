"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/shared/field";
import { WEEKDAY_LABELS } from "@/lib/constants";
import { formatTime12 } from "@/lib/time";
import type { Shift } from "@/lib/types";
import { saveWeeklyShifts } from "../actions";

/** A different shift on different days of the week, for one employee. */
export function WeeklyShiftsCard({
  employeeId, shifts, value, ownShiftLabel, weeklyOff,
}: {
  employeeId: string;
  shifts: Shift[];
  /** weekday (0 = Sun) → shift id */
  value: Record<number, string>;
  ownShiftLabel: string;
  weeklyOff: number[];
}) {
  const router = useRouter();
  const [days, setDays] = React.useState<string[]>(() => WEEKDAY_LABELS.map((_, d) => value[d] ?? ""));
  const [pending, startTransition] = React.useTransition();
  const active = shifts.filter((s) => s.is_active || days.includes(s.id));
  // Saturday first, as in the office week.
  const order = [6, 0, 1, 2, 3, 4, 5];

  function save() {
    startTransition(async () => {
      const r = await saveWeeklyShifts({ employee_id: employeeId, days });
      if (!r.ok) return void toast.error(r.error);
      toast.success(r.message);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><CalendarClock className="size-4" /> Weekly shift schedule</CardTitle>
        <CardDescription>Give this employee a different shift on different days. Days left on “Own shift” use: {ownShiftLabel}.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {order.map((d) => (
            <label key={d} className="grid gap-1 text-sm">
              <span className="flex items-center justify-between font-medium">
                {WEEKDAY_LABELS[d]}
                {weeklyOff.includes(d) && <span className="text-xs font-normal text-muted-foreground">weekly off</span>}
              </span>
              <NativeSelect value={days[d]} onChange={(e) => setDays((ds) => ds.map((x, i) => (i === d ? e.target.value : x)))}>
                <option value="">Own shift</option>
                {active.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({formatTime12(s.start_time)} – {formatTime12(s.end_time)})</option>
                ))}
              </NativeSelect>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">Applies to new attendance from now on (check-in, office entry, late calculation). Past records keep their shift.</p>
          <Button onClick={save} disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Save />} Save schedule</Button>
        </div>
      </CardContent>
    </Card>
  );
}
