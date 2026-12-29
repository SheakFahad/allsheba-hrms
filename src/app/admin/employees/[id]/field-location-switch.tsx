"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Navigation } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { setFieldLocation } from "../actions";

/** Admin turns "Send live location" on or off for this employee. */
export function FieldLocationCard({ employeeId, enabled }: { employeeId: string; enabled: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Navigation className="size-4" /> Live location sharing</CardTitle>
        <CardDescription>
          For work outside the office: the employee gets a “Send live location” button in their app. Location is sent only when they press it — not attendance.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-3 text-sm font-medium">
          <Switch
            checked={enabled}
            disabled={pending}
            aria-label="Allow live location sharing"
            onCheckedChange={(c) =>
              startTransition(async () => {
                const r = await setFieldLocation({ employee_id: employeeId, enabled: c });
                if (!r.ok) return void toast.error(r.error);
                toast.success(r.message ?? "Saved");
                router.refresh();
              })
            }
          />
          {enabled ? "Allowed" : "Not allowed"}
        </label>
        <Link href={`/admin/attendance/locations?employee=${employeeId}`} className="text-sm font-medium text-brand hover:underline">View sent locations</Link>
      </CardContent>
    </Card>
  );
}
