import "server-only";
import { getStudentWorkspace } from "@/lib/auth/student-workspace";
import { loadExamSchedule, type ScheduledExam } from "@/lib/exam-schedule";

export async function getDashboardExams(now: Date): Promise<ScheduledExam[] | null> {
  const { client, user, profile } = await getStudentWorkspace();
  if (!user || !profile?.class_name) return [];
  try {
    return await loadExamSchedule(client, profile.class_name, now);
  } catch {
    return null;
  }
}