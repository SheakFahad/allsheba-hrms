-- =====================================================================
-- "Send live location" for selected employees working outside the office.
--
-- Not attendance. An employee the admin has allowed can press a button in the
-- employee portal to send their current location (one reading, only when the
-- button is pressed — no background tracking), with an optional note. Admins
-- see every reading with date, time, accuracy and a map link.
--
--  * employees.field_location_enabled (default false — nobody has it until the
--    admin turns it on for that employee)
--  * field_location_pings: one row per press
--  * share_field_location(lat, lng, accuracy, note): the only way to add a row
--  * my_field_location_status(): is it enabled for me + my last readings
--
-- ADDITIVE ONLY: one new column with a default, one new table, two functions.
-- =====================================================================

alter table public.employees add column if not exists field_location_enabled boolean not null default false;

create table if not exists public.field_location_pings (
  id          uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id) on delete cascade,
  user_id     uuid references auth.users (id) on delete set null,
  latitude    numeric(9,6) not null check (latitude between -90 and 90),
  longitude   numeric(9,6) not null check (longitude between -180 and 180),
  accuracy_m  numeric(9,1) not null check (accuracy_m >= 0),
  note        text check (note is null or length(note) <= 200),
  captured_at timestamptz not null default now()
);
create index if not exists field_location_pings_emp_idx on public.field_location_pings (employee_id, captured_at desc);
create index if not exists field_location_pings_time_idx on public.field_location_pings (captured_at desc);
alter table public.field_location_pings enable row level security;
revoke all on public.field_location_pings from anon;
grant select on public.field_location_pings to authenticated;

drop policy if exists field_pings_select on public.field_location_pings;
create policy field_pings_select on public.field_location_pings for select to authenticated
  using (public.is_admin() or employee_id = public.my_employee_id());
-- No insert/update/delete policies: rows are added only by share_field_location().

create or replace function public.share_field_location(
  p_lat numeric, p_lng numeric, p_accuracy numeric, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_emp uuid := public.my_employee_id();
  v_row public.field_location_pings;
begin
  if v_emp is null then
    raise exception 'Your account is not linked to an employee.';
  end if;
  if not exists (select 1 from public.employees where id = v_emp and field_location_enabled and archived_at is null) then
    raise exception 'Live location sharing is not enabled for you. Ask the administrator.';
  end if;
  if p_lat is null or p_lng is null or p_accuracy is null
     or p_lat not between -90 and 90 or p_lng not between -180 and 180 or p_accuracy < 0 then
    raise exception 'Invalid location data.';
  end if;
  if exists (select 1 from public.field_location_pings
              where employee_id = v_emp and captured_at > now() - interval '30 seconds') then
    raise exception 'Location was just sent. Please wait a few seconds before sending again.';
  end if;
  insert into public.field_location_pings (employee_id, user_id, latitude, longitude, accuracy_m, note)
  values (v_emp, auth.uid(), round(p_lat, 6), round(p_lng, 6), round(p_accuracy, 1),
          nullif(left(trim(coalesce(p_note, '')), 200), ''))
  returning * into v_row;
  return jsonb_build_object('ok', true, 'id', v_row.id,
    'time', to_char(v_row.captured_at at time zone coalesce((select timezone from public.company_settings where id = 1), 'Asia/Dhaka'), 'HH12:MI AM'),
    'accuracy_m', v_row.accuracy_m);
end $$;

create or replace function public.my_field_location_status()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'enabled', coalesce((select field_location_enabled from public.employees where id = public.my_employee_id() and archived_at is null), false),
    'recent', coalesce((select jsonb_agg(x order by x.captured_at desc) from (
        select captured_at, latitude, longitude, accuracy_m, note from public.field_location_pings
         where employee_id = public.my_employee_id() order by captured_at desc limit 5) x), '[]'::jsonb))
$$;

revoke execute on function public.share_field_location(numeric, numeric, numeric, text) from public, anon;
revoke execute on function public.my_field_location_status() from public, anon;
grant execute on function public.share_field_location(numeric, numeric, numeric, text) to authenticated;
grant execute on function public.my_field_location_status() to authenticated;
