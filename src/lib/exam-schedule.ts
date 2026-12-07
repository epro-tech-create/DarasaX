import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export type ScheduledExam = Database["public"]["Tables"]["exam_schedule"]["Row"];

export async function loadExamSchedule(client: SupabaseClient<Database>, streamId: string, from?: Date) {
  const exams: ScheduledExam[] = [];
  for (let offset = 0; ; offset += 1000) {
    let query = client.from("exam_schedule").select("*").eq("stream_id", streamId);
    if (from) query = query.gt("starts_at", from.toISOString());
    const { data, error } = await query.order("starts_at").order("id").range(offset, offset + 999);
    if (error) throw error;
    exams.push(...data);
    if (data.length < 1000) return exams;
  }
}

export function nextScheduledExam(exams: ScheduledExam[], now: number) {
  return exams.find(exam => Date.parse(exam.starts_at) > now);
}

export function formatExamStart(startsAt: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "full", timeStyle: "short", timeZone: "Africa/Dar_es_Salaam",
  }).format(new Date(startsAt));
}

export function examStartFromTanzania(input: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input)) return null;
  const local = Date.parse(input + ":00Z");
  if (!Number.isFinite(local) || new Date(local).toISOString().slice(0, 16) !== input) return null;
  return new Date(input + ":00+03:00").toISOString();
}

export function examStartInput(startsAt: string) {
  return new Date(Date.parse(startsAt) + 3 * 60 * 60 * 1000).toISOString().slice(0, 16);
}