"use client";

import * as React from "react";
import { Download, Loader2, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface VoucherData {
  title: string;
  voucherNo: string;
  date: string;
  status: "pending" | "confirmed" | "cancelled";
  /** Two-column information grid (label → value). `full` spans both columns; `choices` prints tick boxes. */
  rows: { label: string; value: string; full?: boolean; choices?: string[]; spacer?: boolean }[];
  /** Hand-fill table (blank vouchers): column headings, an empty writing area and an "Amount In Word" row. Replaces the amount boxes. */
  table?: { columns: string[] } | null;
  details?: { label: string; value: string } | null;
  amount: number;
  amountWords: string;
  signatures: { label: string; name?: string | null }[];
  fileName: string;
  /** Blank form for filling in by hand with a pen (no values, writing space instead). */
  blank?: boolean;
  /** Itemised salary breakdown: earnings are added, deductions subtracted; `amount` is the net. */
  lines?: VoucherLine[] | null;
  /** Replaces the status footer / badge (e.g. a print-only salary statement). */
  footerNote?: string;
}

export interface VoucherLine {
  kind: "earning" | "deduction";
  label: string;
  note?: string;
  amount: number;
}

export interface VoucherBranding {
  name: string;
  address: string;
  phone: string;
  email: string;
  logoUrl: string;
}

const COPY_LABELS = ["Office Copy", "Receiver Copy"] as const;
const STATUS_NOTE: Record<VoucherData["status"], string> = {
  pending: "Payment not yet confirmed",
  confirmed: "Payment confirmed",
  cancelled: "CANCELLED",
};

/** One voucher (half of an A4 sheet). */
function VoucherCopy({ v, b, copy }: { v: VoucherData; b: VoucherBranding; copy: string }) {
  const blankLine = <span className="inline-block w-[38mm] border-b border-neutral-500 align-bottom">&nbsp;</span>;
  return (
    <div className="relative flex h-full flex-col px-[10mm] pt-[7mm] pb-[6mm] text-[10.5px] leading-snug text-neutral-900">
      {v.status === "cancelled" && (
        <span className="pointer-events-none absolute inset-0 grid place-items-center text-[64px] font-black tracking-widest text-red-600/15 -rotate-12">
          CANCELLED
        </span>
      )}
      <header className="flex items-start gap-3 border-b-2 border-[#1d6fb3] pb-2">
        {/* eslint-disable-next-line @next/next/no-img-element -- original logo, natural aspect ratio */}
        <img src={b.logoUrl} alt={b.name} className="h-[15mm] w-auto max-w-[40mm] object-contain" />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold leading-tight">{b.name}</p>
          <p className="text-[9px] text-neutral-500">{[b.address, b.phone, b.email].filter(Boolean).join("  ·  ")}</p>
        </div>
        <div className="text-right">
          <p className="rounded bg-[#1d6fb3] px-2 py-0.5 text-[11px] font-bold tracking-wide text-white uppercase">{v.title}</p>
          <p className="mt-1 text-[9px] text-neutral-500">{copy}</p>
        </div>
      </header>

      {!v.table && (
        <div className="mt-2 flex justify-between text-[11px]">
          <p><span className="text-neutral-500">Voucher No:</span> {v.blank ? blankLine : <b className="tabular-nums">{v.voucherNo}</b>}</p>
          <p><span className="text-neutral-500">Date:</span> {v.blank ? blankLine : <b className="tabular-nums">{v.date}</b>}</p>
        </div>
      )}

      <dl className={cn("mt-1.5 grid grid-cols-2 gap-x-6", v.blank ? "gap-y-0" : "gap-y-1")}>
        {v.rows.map((r, i) => r.spacer ? <div key={`spacer-${i}`} /> : (
          <div
            key={r.label}
            className={cn(
              "flex items-end gap-2 pb-0.5",
              r.full && "col-span-2",
              !r.choices && (v.blank ? "border-b border-neutral-500" : "border-b border-dotted border-neutral-300"),
              v.blank && "min-h-[8mm]",
            )}
          >
            <dt className="min-w-[28mm] shrink-0 text-neutral-500">{r.label}</dt>
            <dd className="min-w-0 flex-1 font-semibold break-words">
              {r.choices ? (
                <span className="flex flex-wrap gap-x-4 gap-y-1 font-normal">
                  {r.choices.map((c) => (
                    <span key={c} className="inline-flex items-center gap-1.5">
                      <span className="inline-block size-[3.2mm] border border-neutral-700" />
                      {c}
                    </span>
                  ))}
                </span>
              ) : (
                r.value || (v.blank ? "" : "—")
              )}
            </dd>
          </div>
        ))}
      </dl>

      {v.details && (
        <div className="mt-1.5">
          <p className="text-neutral-500">{v.details.label}</p>
          <p className={cn("line-clamp-3 rounded border px-2 py-1 whitespace-pre-wrap", v.blank ? "min-h-[15mm] border-neutral-500" : "min-h-[9mm] border-neutral-200")}>
            {v.details.value || (v.blank ? "" : "—")}
          </p>
        </div>
      )}

      {v.lines && v.lines.length > 0 && <LinesTable lines={v.lines} net={v.amount} />}

      {v.table && (
        <div className="mt-3 border border-neutral-800">
          <div className="grid border-b border-neutral-800" style={{ gridTemplateColumns: `repeat(${v.table.columns.length}, 1fr)` }}>
            {v.table.columns.map((c, i) => (
              <p key={c} className={cn("px-2 py-1 font-bold", i > 0 && "border-l border-neutral-800")}>{c}</p>
            ))}
          </div>
          <div className="grid h-[52mm]" style={{ gridTemplateColumns: `repeat(${v.table.columns.length}, 1fr)` }}>
            {v.table.columns.map((c, i) => <div key={c} className={cn(i > 0 && "border-l border-neutral-800")} />)}
          </div>
          <p className="border-t border-neutral-800 px-2 py-1.5 font-bold">Amount In Word:</p>
        </div>
      )}

      <div className={cn("mt-2 flex items-stretch gap-3", v.table && "hidden")}>
        <div className="flex items-center rounded border-2 border-neutral-900 px-3 py-1.5">
          <span className="mr-2 text-neutral-500">Amount</span>
          <span className="text-[15px] font-bold tabular-nums">BDT {v.blank ? <span className="inline-block w-[30mm]" /> : formatAmount(v.amount)}</span>
        </div>
        <div className={cn("flex flex-1 items-center rounded px-3 py-1.5", v.blank ? "border border-neutral-500" : "bg-neutral-100")}>
          <span className="mr-2 shrink-0 text-neutral-500">In words</span>
          <span className="font-semibold italic">{v.amountWords}</span>
        </div>
      </div>

      <div className="mt-auto flex gap-[5mm] pt-[11mm]">
        {v.signatures.map((s) => (
          <div key={s.label} className="flex-1 text-center">
            <p className="min-h-[4mm] truncate text-[9.5px] font-medium">{s.name ?? ""}</p>
            <div className="border-t border-neutral-800 pt-0.5 text-[9.5px] text-neutral-600">{s.label}</div>
          </div>
        ))}
      </div>
      <p className="mt-1 text-right text-[8px] text-neutral-400">
        {v.footerNote ?? (v.blank ? "Manual voucher · fill in by hand" : `${STATUS_NOTE[v.status]} · System generated voucher`)}
      </p>
    </div>
  );
}

/** Line slots on the voucher: the table always has this height, so the layout never looks empty. */
export const VOUCHER_LINE_SLOTS = 9;

/** Earnings (+) and deductions (−) with totals, padded with ruled empty rows to a fixed height. */
function LinesTable({ lines, net }: { lines: VoucherLine[]; net: number }) {
  const earn = lines.filter((l) => l.kind === "earning");
  const ded = lines.filter((l) => l.kind === "deduction");
  const sum = (xs: VoucherLine[]) => xs.reduce((t, l) => t + l.amount, 0);
  const empty = Math.max(0, VOUCHER_LINE_SLOTS - lines.length);
  const td = "h-[4mm] px-2 align-middle";
  const cols = (a: React.ReactNode, b: React.ReactNode, c: React.ReactNode, cls?: string, key?: string) => (
    <tr key={key} className={cn("border-t border-neutral-200", cls)}>
      <td className={td}>{a}</td>
      <td className={cn(td, "border-l border-neutral-200 text-neutral-600")}>{b}</td>
      <td className={cn(td, "border-l border-neutral-200 text-right tabular-nums")}>{c}</td>
    </tr>
  );
  const row = (l: VoucherLine, i: number) =>
    cols(l.label, l.note || "", <span className={cn(l.kind === "deduction" && "text-red-700")}>{l.kind === "deduction" ? "− " : ""}{formatAmount(l.amount)}</span>, undefined, `${l.kind}-${i}`);
  return (
    <table className="mt-2 w-full border border-neutral-400 text-[10px] leading-none">
      <thead>
        <tr className="bg-neutral-100 text-left">
          <th className="h-[5mm] px-2 font-semibold">Description</th>
          <th className="h-[5mm] border-l border-neutral-300 px-2 font-semibold">Reason / note</th>
          <th className="h-[5mm] w-[32mm] border-l border-neutral-300 px-2 text-right font-semibold">Amount (BDT)</th>
        </tr>
      </thead>
      <tbody>
        {earn.map(row)}
        {cols(<b>Gross earnings</b>, "", <b>{formatAmount(sum(earn))}</b>, "border-neutral-400 bg-neutral-50", "gross")}
        {ded.map(row)}
        {Array.from({ length: empty }, (_, i) => cols("", "", "", undefined, `empty-${i}`))}
        {cols(<b className="text-red-700">Total deductions</b>, "", <b className="text-red-700">{ded.length ? `− ${formatAmount(sum(ded))}` : formatAmount(0)}</b>, "border-neutral-400 bg-neutral-50", "ded")}
        <tr className="border-t-2 border-neutral-800 font-bold">
          <td className="h-[5.5mm] px-2 text-[11px]" colSpan={2}>Net payable</td>
          <td className="h-[5.5mm] border-l border-neutral-300 px-2 text-right text-[11px] tabular-nums">{formatAmount(net)}</td>
        </tr>
      </tbody>
    </table>
  );
}

/** A4 sheet with two identical voucher copies and a cutting line; Print and PDF. */
export function VoucherSheet({ v, b }: { v: VoucherData; b: VoucherBranding }) {
  const [busy, setBusy] = React.useState(false);

  function print() {
    const style = document.createElement("style");
    style.textContent = "@page { size: A4 portrait; margin: 0; }";
    document.head.appendChild(style);
    window.print();
    setTimeout(() => style.remove(), 1000);
  }

  async function pdf() {
    setBusy(true);
    try {
      const { downloadVoucherPdf } = await import("./voucher-pdf");
      await downloadVoucherPdf(v, b);
    } catch (e) {
      console.error(e);
      toast.error("PDF could not be created. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4">
      <div className="no-print flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2">
        <Button onClick={print}><Printer /> Print (A4, 2 copies)</Button>
        <Button variant="outline" onClick={pdf} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Download />} Download PDF</Button>
        {!v.blank && !v.footerNote && (
          <span className={cn("ml-auto rounded-full px-2.5 py-1 text-xs font-medium",
            v.status === "confirmed" ? "bg-success-soft text-success" : v.status === "cancelled" ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning")}>
            {STATUS_NOTE[v.status]}
          </span>
        )}
      </div>
      <p className="no-print text-xs text-muted-foreground">
        {v.footerNote
          ? "Print only — nothing is saved. Record the payment under Salary Payments if it should count in reports."
          : v.blank
          ? "Blank form to fill in by hand. It is not saved in the system — enter the payment in the software later if it should count in reports."
          : "Printing does not mark anything as paid. Only an administrator can confirm a payment."}
      </p>

      <div className="overflow-x-auto rounded-xl bg-muted/50 p-3 sm:p-6 print:overflow-visible print:bg-transparent print:p-0">
        <article className="print-root mx-auto h-[297mm] w-[210mm] bg-white shadow-sm ring-1 ring-black/5 print:shadow-none print:ring-0">
          <div className="h-[148.5mm] overflow-hidden"><VoucherCopy v={v} b={b} copy={COPY_LABELS[0]} /></div>
          <div className="relative h-0 border-t border-dashed border-neutral-500">
            <span className="absolute -top-[2.2mm] left-1/2 -translate-x-1/2 bg-white px-2 text-[8px] tracking-widest text-neutral-500 uppercase">cut here</span>
          </div>
          <div className="h-[148.5mm] overflow-hidden"><VoucherCopy v={v} b={b} copy={COPY_LABELS[1]} /></div>
        </article>
      </div>
    </div>
  );
}
