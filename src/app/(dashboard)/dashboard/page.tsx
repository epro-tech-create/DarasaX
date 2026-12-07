import { OverviewHeader } from "@/components/dashboard/overview-ui";
import { StudentGreeting } from "@/components/dashboard/student-greeting";
import { ExamCountdown, AcademicCountdownStatCard } from "@/components/dashboard/exam-countdown";
import { ComingUp } from "@/components/dashboard/coming-up";
import {
  StatCard,
} from "@/components/dashboard/next-class-card";
import { DashboardAssignmentStatCard } from "@/components/dashboard/assignment-stat-card";
import { StudyChart } from "@/components/dashboard/study-chart";
import { modules } from "@/data/mock";
import { LiveNextClass } from "@/components/dashboard/live-next-class";
import { getGreeting } from "@/lib/utils";
import { getDashboardTimetable } from "@/lib/auth/dashboard-timetable";
import { getDashboardExams } from "@/lib/auth/dashboard-exams";

export default async function DashboardPage() {
  const now = new Date();
  const initialNow = now.getTime();
  const [timetable, exams] = await Promise.all([getDashboardTimetable(now), getDashboardExams(now)]);

  return (
    <div className="space-y-6 sm:space-y-7">
      <OverviewHeader title={<StudentGreeting greeting={getGreeting()} />} />

      <LiveNextClass initialEntries={timetable.entries} initialLoaded={timetable.loaded} initialNow={initialNow} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <DashboardAssignmentStatCard />
        <AcademicCountdownStatCard initialNow={initialNow} exams={exams} />
        <StatCard label="Modules" value={`${modules.length}`} href="/modules" />
      </div>

      <ExamCountdown initialNow={initialNow} exams={exams} />

      <div className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
        <ComingUp />
        <StudyChart />
      </div>
    </div>
  );
}
