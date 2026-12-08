import type { Metadata } from "next";
import { BlankSalaryVoucherPage, EmployeeSalaryVoucherPage } from "@/components/finance/voucher-pages";
import { LinkTabs } from "@/components/shared/link-tabs";
import { requirePageRole } from "@/lib/auth";
import { param } from "@/lib/params";

export const metadata: Metadata = { title: "Salary voucher" };

export default async function Page({ searchParams }: PageProps<"/admin/vouchers/salary/blank">) {
  await requirePageRole("admin");
  const mode = param(await searchParams, "mode") === "employee" ? "employee" : "blank";
  const tabs = (
    <LinkTabs
      tabs={[{ key: "blank", label: "Blank form" }, { key: "employee", label: "Fill for an employee" }]}
      active={mode}
      baseHref="/admin/vouchers/salary/blank"
      param="mode"
    />
  );
  const props = { backHref: "/admin/print-center", backLabel: "Print & PDF Center", tabs };
  return mode === "employee" ? <EmployeeSalaryVoucherPage {...props} /> : <BlankSalaryVoucherPage {...props} />;
}
