create table public.exam_schedule (
  id uuid primary key default gen_random_uuid(),
  stream_id text not null references public.academic_classes(id),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  starts_at timestamptz not null check (isfinite(starts_at)),
  venue text check (venue is null or char_length(btrim(venue)) between 1 and 160),
  unique (stream_id, starts_at, title)
);

alter table public.exam_schedule enable row level security;

revoke all on public.exam_schedule from anon, authenticated;
grant select, insert, update, delete on public.exam_schedule to authenticated;

create policy "Read own class exam schedule" on public.exam_schedule
  for select to authenticated
  using (stream_id = public.active_student_stream() or public.can_import_timetable(stream_id));

create policy "Schedule exams for assigned classes" on public.exam_schedule
  for insert to authenticated with check (public.can_import_timetable(stream_id));

create policy "Reschedule exams for assigned classes" on public.exam_schedule
  for update to authenticated using (public.can_import_timetable(stream_id))
  with check (public.can_import_timetable(stream_id));

create policy "Remove exams for assigned classes" on public.exam_schedule
  for delete to authenticated using (public.can_import_timetable(stream_id));