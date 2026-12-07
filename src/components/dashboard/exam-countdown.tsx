"use client";

import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { formatExamStart, nextScheduledExam, type ScheduledExam } from "@/lib/exam-schedule";
import { useTranslate } from "@/components/providers/language-provider";
import { StatCard } from "@/components/dashboard/next-class-card";
import { formatCountdownParts, getAcademicCountdown } from "@/lib/school";

type CountdownProps = { initialNow: number; exams: ScheduledExam[] | null; scheduleHref?: string };

function useExamCountdown(initialNow: number, exams: ScheduledExam[] | null) {
  const [now, setNow] = useState(initialNow);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const exam = nextScheduledExam(exams ?? [], now);
  const academic = getAcademicCountdown(new Date(now));
  return {
    academic,
    exam,
    remaining: exam ? Date.parse(exam.starts_at) - now : academic.remaining,
    empty: exams === null || (!exam && academic.reached),
  };
}

export function AcademicCountdownStatCard({ initialNow, exams }: CountdownProps) {
  const translateUI = useTranslate();
  const { academic, exam, remaining, empty } = useExamCountdown(initialNow, exams);
  const { days } = formatCountdownParts(remaining);
  if (exam || empty) return <StatCard
    label="Exams"
    value={exam?.title ?? translateUI(exams === null ? "Unavailable" : "None scheduled")}
    hint={exam ? formatExamStart(exam.starts_at, translateUI.locale) + " EAT" : undefined}
    href="/exams"
  />;
  return <StatCard
    label={academic.phase === "opening" ? "School opening" : "Exam countdown"}
    value={translateUI(`${days} days`)}
    hint={academic.phase === "opening" ? "Until school opens" : "Test 1 · Week 7"}
    href="/timetable"
  />;
}

export function ExamCountdown({ initialNow, exams, scheduleHref = "/exams" }: CountdownProps) {
  const translateUI = useTranslate();
  const { academic, exam, remaining, empty } = useExamCountdown(initialNow, exams);
  const { days, hours, minutes, seconds } = formatCountdownParts(remaining);
  const targetLabel = academic.target.toLocaleDateString(translateUI.locale, {
    day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Dar_es_Salaam",
  });
  return <section className="surface relative overflow-hidden rounded-[22px] p-5">
    <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-primary/10 blur-2xl" />
    <div className="relative flex flex-wrap items-center gap-2 text-muted-foreground">
      <CalendarDays className="h-4 w-4 text-primary" aria-hidden />
      <h2 className="font-heading text-[15px] font-semibold text-foreground">
        {translateUI(exam ? "Next exam" : empty ? "Exams" : academic.phase === "opening" ? "School opening" : "Exam countdown")}
      </h2>
      <Link prefetch={false} href={scheduleHref} className="focus-ring ml-auto text-xs font-medium text-primary hover:underline">{translateUI("View exam schedule")}</Link>
    </div>
    {exam && <div className="relative mt-3">
      <p className="break-words font-heading text-xl font-semibold">{exam.title}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        <time dateTime={exam.starts_at}>{formatExamStart(exam.starts_at, translateUI.locale)} EAT</time>
        {exam.venue && <> · {exam.venue}</>}
      </p>
    </div>}
    {empty ? <p className="relative mt-3 text-sm text-muted-foreground">{translateUI(exams === null ? "Exam schedule unavailable" : "No upcoming exams scheduled")}</p> : <>
      <p className="relative mt-3 font-heading text-3xl font-semibold tabular-nums text-primary">
        {days}<span className="ml-1.5 text-[13px] font-medium text-muted-foreground">{translateUI("days")}</span>
      </p>
      <div className="relative mt-3 grid grid-cols-3 gap-2">
        {[[hours, "hrs"], [minutes, "min"], [seconds, "sec"]].map(([value, label]) => <div key={label} className="rounded-xl bg-muted/70 px-2 py-2 text-center">
          <p className="font-heading text-base font-semibold tabular-nums">{String(value).padStart(2, "0")}</p>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{translateUI(label)}</p>
        </div>)}
      </div>
    </>}
    {!exam && !empty && <p className="relative mt-3 text-[12px] text-muted-foreground">
      {translateUI(academic.phase === "opening" ? "School opens" : "Test 1 starts")} {targetLabel}
      {academic.phase === "test" && <span> · {translateUI("Week 7")}</span>}
    </p>}
  </section>;
}
