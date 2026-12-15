// Rebuilds supabase/setup.sql (all migrations in order, for a brand-new database).
// Usage: node scripts/build-setup-sql.mjs
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
const dir = "supabase/migrations";
let out = "-- =============================================================\n-- ALL SHEBA HRMS — complete database setup (run ONCE on a NEW project)\n-- Generated from supabase/migrations/* in order. Do not edit here.\n-- =============================================================\n";
for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
  out += `\n-- >>> ${f}\n` + readFileSync(`${dir}/${f}`, "utf8").replace(/\s*$/, "\n");
}
writeFileSync("supabase/setup.sql", out);
console.log("supabase/setup.sql rebuilt");
