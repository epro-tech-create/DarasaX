"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { useTranslate } from "@/components/providers/language-provider";
import { useClassRegistry } from "@/lib/class-registry";
import { examStartFromTanzania, examStartInput, formatExamStart, loadExamSchedule, type ScheduledExam } from "@/lib/exam-schedule";
import { useStaffSession } from "@/lib/staff-auth";
import { createClient } from "@/lib/supabase/client";

const inputClass = "focus-ring mt-1 block w-full rounded-xl border border-border bg-background px-3 py-2";

export function AssignedExamScheduleEditor() {
  const { session } = useStaffSession();
  return <ExamScheduleEditor lockedStream={session?.streamId ?? null} />;
}

export function ExamScheduleEditor({ lockedStream }: { lockedStream?: string | null }) {
  const t = useTranslate();
  const canSelect = lockedStream === undefined;
  const { streams, ready, error } = useClassRegistry({ enabled: canSelect });
  const [selected, setSelected] = useState("");
  const streamId = canSelect ? streams.find(stream => stream.id === selected)?.id : lockedStream;
  return <div className="space-y-5">
    <PageHeader title={t("Exams")} description={t("Schedule exams for a class. The next exam appears on the student dashboard.")} />
    {canSelect && <label className="block max-w-sm text-sm font-medium">
      {t("Class")}
      <select className={inputClass} value={streamId ?? ""} onChange={event => setSelected(event.target.value)}>
        <option value="" disabled>{t(ready ? "Select a class" : "Loading classes…")}</option>
        {streams.map(stream => <option key={stream.id} value={stream.id}>{stream.label}</option>)}
      </select>
    </label>}
    {error && <p role="alert">{t(error)}</p>}
    {streamId && <ClassExams key={streamId} streamId={streamId} />}
  </div>;
}

function ClassExams({ streamId }: { streamId: string }) {
  const t = useTranslate();
  const [exams, setExams] = useState<ScheduledExam[] | null>(null);
  const [editing, setEditing] = useState<ScheduledExam | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    let active = true;
    loadExamSchedule(createClient(), streamId).then(
      rows => { if (active) setExams(rows); },
      () => { if (active) setError("Could not load the exam schedule. Refresh to try again."); },
    );
    return () => { active = false; };
  }, [streamId]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const title = String(fields.get("title")).trim();
    const startsAt = examStartFromTanzania(String(fields.get("startsAt")));
    const venue = String(fields.get("venue")).trim() || null;
    setStatus("");
    if (!title || !startsAt) {
      setError("Enter an exam name and a valid start date and time.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const table = createClient().from("exam_schedule");
      const values = { title, starts_at: startsAt, venue };
      const query = editing
        ? table.update(values).eq("id", editing.id).eq("stream_id", streamId)
        : table.insert({ ...values, stream_id: streamId });
      const { data, error } = await query.select().single();
      if (error) {
        setError(error.code === "23505" ? "This exam is already scheduled for that time." : "Could not save the exam. Try again.");
        return;
      }
      setExams(current => [...(current ?? []).filter(exam => exam.id !== data.id), data]
        .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at) || a.id.localeCompare(b.id)));
      form.reset();
      setEditing(null);
      setStatus("Exam saved.");
    } catch {
      setError("Could not save the exam. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(exam: ScheduledExam) {
    if (!window.confirm(t("Remove this exam from the class schedule?"))) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const { error } = await createClient().from("exam_schedule").delete()
        .eq("id", exam.id).eq("stream_id", streamId).select("id").single();
      if (error) throw error;
      setExams(current => (current ?? []).filter(item => item.id !== exam.id));
      if (editing?.id === exam.id) setEditing(null);
      setStatus("Exam removed.");
    } catch {
      setError("Could not remove the exam. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="space-y-4">
    {exams && <form key={editing?.id ?? "new"} onSubmit={save} className="surface space-y-4 rounded-2xl p-4">
      <h2 className="font-heading text-lg font-semibold">{t(editing ? "Edit exam" : "Add exam")}</h2>
      <fieldset disabled={busy} className="grid gap-3 md:grid-cols-3">
        <label className="text-sm">{t("Exam name")}<input name="title" required maxLength={160} className={inputClass} defaultValue={editing?.title} /></label>
        <label className="text-sm">{t("Start date and time (EAT)")}<input name="startsAt" type="datetime-local" required className={inputClass} defaultValue={editing ? examStartInput(editing.starts_at) : ""} /></label>
        <label className="text-sm">{t("Venue (optional)")}<input name="venue" maxLength={160} className={inputClass} defaultValue={editing?.venue ?? ""} /></label>
      </fieldset>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>{editing ? "Save changes" : "Add exam"}</Button>
        {editing && <Button type="button" variant="outline" disabled={busy} onClick={() => setEditing(null)}>Cancel</Button>}
      </div>
    </form>}
    {error && <p role="alert" className="text-sm text-danger">{t(error)}</p>}
    {status && <p role="status" className="text-sm text-primary">{t(status)}</p>}
    {!exams && !error && <p role="status">{t("Loading exams…")}</p>}
    {exams?.length === 0 && <p className="text-sm text-muted-foreground">{t("No exams scheduled.")}</p>}
    {!!exams?.length && <ul className="grid gap-2">
      {exams.map(exam => <li key={exam.id} className="surface flex flex-wrap items-center justify-between gap-3 rounded-xl p-4">
        <div className="min-w-0">
          <p className="break-words font-semibold">{exam.title}</p>
          <p className="text-sm text-muted-foreground"><time dateTime={exam.starts_at}>{formatExamStart(exam.starts_at, t.locale)} EAT</time>{exam.venue && <> · {exam.venue}</>}</p>
        </div>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => {
            setEditing(exam);
            setStatus("");
            setError("");
          }}>Edit</Button>
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void remove(exam)}>Remove</Button>
        </div>
      </li>)}
    </ul>}
  </div>;
}