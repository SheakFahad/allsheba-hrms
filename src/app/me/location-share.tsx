"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, MapPin, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { shareFieldLocation } from "./actions";

export interface FieldPing {
  captured_at: string;
  latitude: number;
  longitude: number;
  accuracy_m: number;
  note: string | null;
}

/** Best reading within ~12 s (no radius check — any place). Only runs when the button is pressed. */
function readAnyLocation(): Promise<GeolocationCoordinates> {
  return new Promise((resolve, reject) => {
    let best: GeolocationCoordinates | null = null;
    const id = navigator.geolocation.watchPosition(
      (p) => {
        if (!best || p.coords.accuracy < best.accuracy) best = p.coords;
        if (p.coords.accuracy <= 30) { navigator.geolocation.clearWatch(id); clearTimeout(t); resolve(p.coords); }
      },
      (e) => { navigator.geolocation.clearWatch(id); clearTimeout(t); if (best) resolve(best); else reject(e); },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
    const t = setTimeout(() => { navigator.geolocation.clearWatch(id); if (best) resolve(best); else reject({ code: 3 }); }, 12000);
  });
}

/** Employee portal: send current location while working outside the office. Not attendance. */
export function LocationShareCard({ recent, timezone }: { recent: FieldPing[]; timezone: string }) {
  const router = useRouter();
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState<null | string>(null);

  async function send() {
    if (!window.isSecureContext || !("geolocation" in navigator)) return void toast.error("Location is not available on this device.");
    setBusy("Detecting your current location...");
    try {
      let c: GeolocationCoordinates;
      try {
        c = await readAnyLocation();
      } catch (e) {
        return void toast.error((e as GeolocationPositionError)?.code === 1 ? "Location permission is required." : "Unable to detect your location. Please try again.");
      }
      setBusy("Sending...");
      const r = await shareFieldLocation({ latitude: c.latitude, longitude: c.longitude, accuracy: c.accuracy, note });
      if (!r.ok) return void toast.error(r.error);
      toast.success(`Location sent at ${r.data!.time}`, { description: `Accuracy about ${Math.round(r.data!.accuracy_m)} m` });
      setNote("");
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  const fmt = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: timezone, day: "2-digit", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));

  return (
    <Card className="mt-5">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><MapPin className="size-4" /> Send live location</CardTitle>
        <CardDescription>Working outside the office? Send where you are now. This is not attendance — check in as usual when you come to the office.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <Input placeholder="Note (optional), e.g. Client office, Gulshan" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
        <Button className="h-12" onClick={send} disabled={!!busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Send />} {busy ?? "Send live location"}
        </Button>
        {recent.length > 0 && (
          <div className="grid gap-1">
            <p className="text-xs font-medium text-muted-foreground">Recently sent</p>
            <ul className="divide-y rounded-lg border text-xs">
              {recent.map((p) => (
                <li key={p.captured_at} className="flex items-center justify-between gap-2 px-3 py-1.5">
                  <span className="tabular">{fmt(p.captured_at)}</span>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">{p.note ?? ""}</span>
                  <span className="tabular text-muted-foreground">±{Math.round(Number(p.accuracy_m))} m</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
