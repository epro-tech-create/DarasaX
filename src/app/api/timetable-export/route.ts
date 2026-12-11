import { NextResponse } from "next/server";
import { getStaffProfile } from "@/lib/auth/staff-profile";
import { adminEmailVerified } from "@/lib/auth/admin-security";
import { createClient } from "@/lib/supabase/server";
import { addDateDays, dateDay } from "@/lib/timetable-dates";
import { timetablePdf, timetableSvg } from "@/lib/timetable-export-render";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (error: string, status: number) => NextResponse.json({ error }, {
  status,
  headers: { "Cache-Control": "private, no-store" },
});

function validDate(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function csvCell(value: unknown) {
  let text = String(value ?? "");
  // Prevent spreadsheet formulas when a user-editable field starts with an operator.
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const streamId = url.searchParams.get("class");
    const format = url.searchParams.get("format") ?? "csv";
    if (!validDate(from) || !validDate(to) || !streamId || !/^[A-Za-z0-9_-]{1,100}$/.test(streamId)) {
      return fail("Choose a valid class and week to export.", 400);
    }
    if (dateDay(from) !== 1 || to !== addDateDays(from, 4)) {
      return fail("Export a Monday-to-Friday timetable week.", 400);
    }

    const client = await createClient();
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) return fail("Sign in to export the timetable.", 401);

    const staff = await getStaffProfile(client, user.id);
    if (staff?.status !== "active" || !["admin", "class_rep"].includes(staff.role)) {
      return fail("Active administrator or class representative access required.", 403);
    }
    if (staff.role === "admin" && !await adminEmailVerified(client)) {
      return fail("Administrator email verification required.", 403);
    }
    if (staff.role === "class_rep" && staff.stream_id !== streamId) {
      return fail("You can only export your assigned class.", 403);
    }

    const { data, error } = await client.rpc("get_timetable_occurrences", {
      range_start: from,
      range_end: to,
    });
    if (error) throw error;

    const rows = (data ?? []).filter((row) => row.stream_id === streamId);
    const safeStream = streamId.replace(/[^A-Za-z0-9_-]/g, "_");
    if (format === "pdf") {
      const pdf = await timetablePdf(rows, streamId, from, to);
      return new NextResponse(new Uint8Array(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="DarasaX-${safeStream}-${from}-timetable.pdf"`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    if (format === "jpg") {
      return new NextResponse(timetableSvg(rows, streamId, from, to), {
        headers: {
          "Content-Type": "image/svg+xml; charset=utf-8",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    if (format !== "csv") return fail("Choose CSV, PDF, or JPG export.", 400);
    const lines = [
      ["Date", "Day", "Start", "End", "Module", "Room", "Lecturer", "Status", "Reason"].map(csvCell).join(","),
      ...rows.map((row) => [
        row.session_date,
        new Intl.DateTimeFormat("en", { weekday: "long", timeZone: "UTC" }).format(new Date(`${row.session_date}T12:00:00Z`)),
        row.start_time,
        row.end_time,
        row.module_id,
        row.room,
        row.lecturer,
        row.status,
        row.reason,
      ].map(csvCell).join(",")),
    ];
    const csv = `\uFEFF${lines.join("\r\n")}\r\n`;
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="DarasaX-${safeStream}-${from}-timetable.csv"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return fail("Could not export the timetable. Please try again.", 500);
  }
}
