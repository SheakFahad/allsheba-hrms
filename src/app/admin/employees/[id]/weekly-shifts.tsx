"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/shared/field";
import { WEEKDAY_LABELS } from "@/lib/constants";
import { formatTime12, toHHMM } from "@/lib/time";
import type { Shift } from "@/lib/types";
import { saveWeeklyShifts } from "../actions";

const CUSTOM = "__custom__";

interface Day {
  /** "" = own shift, a shift id, or CUSTOM */
  choice: string;
  start: string;
  end: string;
}

/** A different shift — or a custom time — on different days of the week, for one employee. */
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
  const [days, setDays] = React.useState<Day[]>(() =>
    WEEKDAY_LABELS.map((_, d) => {
      const s = shifts.find((x) => x.id === value[d]);
      if (s?.is_custom) return { choice: CUSTOM, start: toHHMM(s.start_time), end: toHHMM(s.end_time) };
      return { choice: value[d] ?? "", start: "10:00", end: "18:00" };
    }),
  );
  const [pending, startTransition] = React.useTransition();
  const named = shifts.filter((s) => !s.is_custom && (s.is_active || days.some((d) => d.choice === s.id)));
  // Saturday first, as in the office week.
  const order = [6, 0, 1, 2, 3, 4, 5];
  const set = (d: number, patch: Partial<Day>) => setDays((ds) => ds.map((x, i) => (i === d ? { ...x, ...patch } : x)));

  function save() {
    const bad = days.findIndex((d) => d.choice === CUSTOM && !(d.start && d.end && d.end > d.start));
    if (bad >= 0) return void toast.error(`${WEEKDAY_LABELS[bad]}: the end time must be after the start time.`);
    startTransition(async () => {
      const r = await saveWeeklyShifts({
        employee_id: employeeId,
        days: days.map((d) => (d.choice === CUSTOM ? { start: d.start, end: d.end } : d.choice)),
      });
      if (!r.ok) return void toast.error(r.error);
      toast.success(r.message);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><CalendarClock className="size-4" /> Weekly shift schedule</CardTitle>
        <CardDescription>Give this employee a different shift — or a custom time — on different days. Days left on “Own shift” use: {ownShiftLabel}.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {order.map((d) => (
            <div key={d} className="grid content-start gap-1 text-sm">
              <span className="flex items-center justify-between font-medium">
                {WEEKDAY_LABELS[d]}
                {weeklyOff.includes(d) && <span className="text-xs font-normal text-muted-foreground">weekly off</span>}
              </span>
              <NativeSelect aria-label={`${WEEKDAY_LABELS[d]} shift`} value={days[d].choice} onChange={(e) => set(d, { choice: e.target.value })}>
                <option value="">Own shift</option>
                {named.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({formatTime12(s.start_time)} – {formatTime12(s.end_time)})</option>
                ))}
                <option value={CUSTOM}>Custom time…</option>
              </NativeSelect>
              {days[d].choice === CUSTOM && (
                <div className="grid grid-cols-2 gap-2">
                  <Input type="time" aria-label={`${WEEKDAY_LABELS[d]} start`} value={days[d].start} onChange={(e) => set(d, { start: e.target.value })} />
                  <Input type="time" aria-label={`${WEEKDAY_LABELS[d]} end`} value={days[d].end} onChange={(e) => set(d, { end: e.target.value })} />
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">Applies to new attendance from now on (check-in, office entry, late calculation; custom times allow 15 minutes before late). Past records keep their shift.</p>
          <Button onClick={save} disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Save />} Save schedule</Button>
        </div>
      </CardContent>
    </Card>
  );
}
