"use client";
import { useEffect, useState } from "react";
import { ExamCountdown } from "@/components/dashboard/exam-countdown";
import { loadExamSchedule, type ScheduledExam } from "@/lib/exam-schedule";
import { useStaffSession } from "@/lib/staff-auth";
import { createClient } from "@/lib/supabase/client";

export function CrCountdowns() {
  const { session } = useStaffSession();
  const streamId = session?.streamId;
  const [schedule, setSchedule] = useState<{ streamId: string; now: number; exams: ScheduledExam[] | null }>();
  useEffect(() => {
    if (!streamId) return;
    let active = true;
    const now = new Date();
    loadExamSchedule(createClient(), streamId, now).then(
      exams => { if (active) setSchedule({ streamId, now: now.getTime(), exams }); },
      () => { if (active) setSchedule({ streamId, now: now.getTime(), exams: null }); },
    );
    return () => { active = false; };
  }, [streamId]);
  if (!schedule || schedule.streamId !== streamId) return null;
  return <ExamCountdown initialNow={schedule.now} exams={schedule.exams} scheduleHref="/cr/exams" />;
}
