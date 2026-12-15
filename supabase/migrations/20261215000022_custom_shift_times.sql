-- =====================================================================
-- Custom day times in the weekly shift schedule.
--
-- A custom time chosen for one day (e.g. 11:00–18:00) is stored as a shift
-- marked is_custom (named "Custom 11:00 AM – 6:00 PM"), reused when the same
-- times are chosen again. It is hidden from the normal shift pickers. Because
-- it is an ordinary shift row, attendance and late calculation work unchanged.
--
-- ADDITIVE ONLY: one new column with a default; existing shifts are not custom.
-- =====================================================================

alter table public.shifts add column if not exists is_custom boolean not null default false;
