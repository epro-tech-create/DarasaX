"use client";

import { PageHeader } from "@/components/layout/page-header";
import { useTranslate } from "@/components/providers/language-provider";
import { formatExamStart, type ScheduledExam } from "@/lib/exam-schedule";

export function ExamList({ exams }: { exams: ScheduledExam[] | null }) {
  const t = useTranslate();
  return <div className="space-y-5">
    <PageHeader title={t("Exams")} description={t("Upcoming exams for your class.")} />
    {exams === null ? <p role="alert">{t("Exam schedule unavailable")}</p>
      : exams.length === 0 ? <p className="text-sm text-muted-foreground">{t("No upcoming exams scheduled")}</p>
      : <ul className="grid gap-2">
        {exams.map(exam => <li key={exam.id} className="surface rounded-xl p-4">
          <p className="break-words font-semibold">{exam.title}</p>
          <p className="text-sm text-muted-foreground"><time dateTime={exam.starts_at}>{formatExamStart(exam.starts_at, t.locale)} EAT</time>{exam.venue && <> · {exam.venue}</>}</p>
        </li>)}
      </ul>}
  </div>;
}