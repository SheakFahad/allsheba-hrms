-- =====================================================================
-- Two more shifts: Morning 8:00 AM – 3:00 PM and Evening 3:00 PM – 9:00 PM
-- (15-minute grace). Not default; no employee is moved to them.
-- ADDITIVE ONLY: inserted only if a shift with that name does not exist.
-- =====================================================================

insert into public.shifts (name, start_time, end_time, grace_minutes, is_default, is_active)
select v.name, v.start_time, v.end_time, 15, false, true
  from (values ('Morning', time '08:00', time '15:00'),
               ('Evening', time '15:00', time '21:00')) as v(name, start_time, end_time)
 where not exists (select 1 from public.shifts s where lower(s.name) = lower(v.name));
