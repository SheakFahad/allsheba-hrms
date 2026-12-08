"use client";

import * as React from "react";
import { Minus, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field, NativeSelect } from "@/components/shared/field";
import { VOUCHER_LINE_SLOTS, VoucherSheet, type VoucherBranding, type VoucherLine } from "@/components/finance/voucher-sheet";
import { amountInWords, SALARY_METHOD_LABELS, type SalaryMethod } from "@/lib/finance";
import { formatDate, formatMonth } from "@/lib/time";
import { formatAmount } from "@/lib/format";

export interface BuilderEmployee {
  id: string;
  name: string;
  code: string;
  designation: string | null;
  basic: number;
  allowances: number;
}

/** Common additions and deductions (any text can still be typed in the note). */
const EARNING_TYPES = [
  "Allowance", "Incentive", "Overtime", "Eid-ul-Fitr Bonus", "Eid-ul-Adha Bonus",
  "Festival Bonus", "Performance Bonus", "Arrear", "Other addition",
];
const DEDUCTION_TYPES = [
  "Late joining (partial month)", "Late attendance", "Absence", "Unpaid leave",
  "Advance salary", "Loan installment", "Other deduction",
];
/** Two copies must fit on one A4 sheet. */
const MAX_LINES = VOUCHER_LINE_SLOTS;

interface Line extends VoucherLine {
  id: number;
}

let nextId = 1;
const newLine = (kind: Line["kind"], label: string, amount = 0, note = ""): Line => ({ id: nextId++, kind, label, amount, note });

function defaultLines(e: BuilderEmployee | undefined): Line[] {
  if (!e) return [];
  const lines = [newLine("earning", "Basic salary", e.basic)];
  if (e.allowances > 0) lines.push(newLine("earning", "Allowances", e.allowances));
  return lines;
}

/**
 * Salary voucher filled in for one employee: configured salary pre-filled,
 * free additions (allowance, incentive, Eid bonus…) and deductions (late
 * joining, late attendance…) with a reason each. Print / PDF only.
 */
export function SalaryVoucherBuilder({ employees, branding, today }: { employees: BuilderEmployee[]; branding: VoucherBranding; today: string }) {
  const [empId, setEmpId] = React.useState(employees[0]?.id ?? "");
  const emp = employees.find((e) => e.id === empId);
  const [month, setMonth] = React.useState(today.slice(0, 7));
  const [payDate, setPayDate] = React.useState(today);
  const [method, setMethod] = React.useState<SalaryMethod>("cash");
  const [voucherNo, setVoucherNo] = React.useState("");
  const [comments, setComments] = React.useState("");
  const [lines, setLines] = React.useState<Line[]>(() => defaultLines(emp));

  function pickEmployee(id: string) {
    setEmpId(id);
    setLines(defaultLines(employees.find((e) => e.id === id)));
  }
  const update = (id: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const remove = (id: number) => setLines((ls) => ls.filter((l) => l.id !== id));
  const add = (kind: Line["kind"]) =>
    setLines((ls) => (ls.length >= MAX_LINES ? ls : [...ls, newLine(kind, kind === "earning" ? EARNING_TYPES[0] : DEDUCTION_TYPES[0])]));

  const clean = lines.filter((l) => l.amount > 0);
  const gross = clean.filter((l) => l.kind === "earning").reduce((t, l) => t + l.amount, 0);
  const deductions = clean.filter((l) => l.kind === "deduction").reduce((t, l) => t + l.amount, 0);
  const net = Math.max(0, Math.round((gross - deductions) * 100) / 100);
  const [y, m] = month.split("-").map(Number);

  const renderLines = (kind: Line["kind"]) => (
    <div className="grid gap-2">
      {lines.filter((l) => l.kind === kind).map((l) => (
        <div key={l.id} className="grid grid-cols-[1fr_1fr_7.5rem_auto] items-center gap-2">
          {l.label === "Basic salary" || l.label === "Allowances" ? (
            <Input value={l.label} disabled />
          ) : (
            <NativeSelect value={l.label} onChange={(e) => update(l.id, { label: e.target.value })}>
              {(kind === "earning" ? EARNING_TYPES : DEDUCTION_TYPES).map((t) => <option key={t} value={t}>{t}</option>)}
            </NativeSelect>
          )}
          <Input placeholder={kind === "deduction" ? "Reason, e.g. 3 days late" : "Note (optional)"} value={l.note ?? ""} maxLength={60}
            onChange={(e) => update(l.id, { note: e.target.value })} />
          <Input type="number" inputMode="decimal" min={0} step="0.01" className="text-right tabular-nums" value={l.amount || ""}
            onChange={(e) => update(l.id, { amount: Math.max(0, Number(e.target.value) || 0) })} />
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove line" onClick={() => remove(l.id)}><X /></Button>
        </div>
      ))}
    </div>
  );

  return (
    <div className="grid gap-5">
      <Card className="no-print">
        <CardContent className="grid gap-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Employee" htmlFor="sv_emp" required>
              <NativeSelect id="sv_emp" value={empId} onChange={(e) => pickEmployee(e.target.value)}>
                {employees.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.code})</option>)}
              </NativeSelect>
            </Field>
            <Field label="Salary month" htmlFor="sv_month" required>
              <Input id="sv_month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
            </Field>
            <Field label="Payment date" htmlFor="sv_date">
              <Input id="sv_date" type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
            </Field>
            <Field label="Payment method" htmlFor="sv_method">
              <NativeSelect id="sv_method" value={method} onChange={(e) => setMethod(e.target.value as SalaryMethod)}>
                {Object.entries(SALARY_METHOD_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Voucher no (optional)" htmlFor="sv_no">
              <Input id="sv_no" value={voucherNo} maxLength={30} onChange={(e) => setVoucherNo(e.target.value)} />
            </Field>
            <Field label="Comments (optional)" htmlFor="sv_comments">
              <Input id="sv_comments" value={comments} maxLength={90} onChange={(e) => setComments(e.target.value)} />
            </Field>
          </div>
          {emp && emp.basic === 0 && (
            <p className="rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">No salary is set for this employee — type the amounts below, or set the salary on the employee profile.</p>
          )}

          <div className="grid gap-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">Earnings &amp; additions</p>
              <Button type="button" variant="outline" size="sm" onClick={() => add("earning")} disabled={lines.length >= MAX_LINES}><Plus /> Add allowance / bonus</Button>
            </div>
            {renderLines("earning")}
          </div>
          <div className="grid gap-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">Deductions</p>
              <Button type="button" variant="outline" size="sm" onClick={() => add("deduction")} disabled={lines.length >= MAX_LINES}><Minus /> Add deduction</Button>
            </div>
            {lines.some((l) => l.kind === "deduction") ? renderLines("deduction") : <p className="text-xs text-muted-foreground">No deductions.</p>}
          </div>
          {lines.length >= MAX_LINES && <p className="text-xs text-muted-foreground">At most {MAX_LINES} lines fit on the voucher.</p>}

          <div className="flex flex-wrap justify-end gap-x-6 gap-y-1 border-t pt-3 text-sm tabular-nums">
            <span>Gross: <b>{formatAmount(gross)}</b></span>
            <span className="text-danger">Deductions: <b>− {formatAmount(deductions)}</b></span>
            <span>Net payable: <b>BDT {formatAmount(net)}</b></span>
          </div>
          {deductions > gross && <p className="text-right text-xs text-danger">Deductions are larger than earnings — net is shown as 0.</p>}
        </CardContent>
      </Card>

      {emp && (
        <VoucherSheet
          b={branding}
          v={{
            title: "Salary Payment Voucher",
            voucherNo: voucherNo.trim() || "—",
            date: formatDate(payDate),
            status: "pending",
            rows: [
              { label: "Employee name", value: emp.name },
              { label: "Employee ID", value: emp.code },
              { label: "Designation", value: emp.designation ?? "" },
              { label: "Salary month", value: y && m ? formatMonth(y, m) : "" },
              { label: "Payment date", value: formatDate(payDate) },
              { label: "Payment method", value: SALARY_METHOD_LABELS[method] },
              ...(comments.trim() ? [{ label: "Comments", value: comments.trim(), full: true }] : []),
            ],
            lines: clean.map(({ kind, label, note, amount }) => ({ kind, label, note, amount })),
            amount: net,
            amountWords: amountInWords(net),
            signatures: ["Prepared By", "Checked By", "Approved By", "Received By", "Employee Signature"].map((label) => ({ label })),
            fileName: `salary-voucher-${emp.code}-${month}`,
            footerNote: "Salary statement · prepared for printing",
          }}
        />
      )}
    </div>
  );
}
