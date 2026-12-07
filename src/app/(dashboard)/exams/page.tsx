import { ExamList } from "@/components/exams/exam-list";
import { getDashboardExams } from "@/lib/auth/dashboard-exams";

export default async function Page() {
  return <ExamList exams={await getDashboardExams(new Date())} />;
}