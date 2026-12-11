import type { TimetableEntry } from "@/types";
import { getModule } from "@/data/mock";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const START_HOUR = 7;
const END_HOUR = 21;
const SLOT_COUNT = END_HOUR - START_HOUR;

function intervalLabel(hour: number) {
  return `${String(hour).padStart(2, "0")}:00-${String(hour + 1).padStart(2, "0")}:00`;
}

export async function downloadTimetableXlsx(entries: TimetableEntry[], stream: string, from: string, to: string) {
  const { Workbook } = await import("exceljs");
  const workbook = new Workbook();
  workbook.creator = "DarasaX";
  workbook.title = `Timetable - ${stream}`;
  const sheet = workbook.addWorksheet("Timetable", { views: [{ state: "frozen", ySplit: 3, xSplit: 1 }] });
  sheet.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 1, paperSize: 9,
    margins: { left: 0.25, right: 0.25, top: 0.35, bottom: 0.35, header: 0.1, footer: 0.1 } };
  sheet.columns = [{ width: 17 }, ...DAYS.map(() => ({ width: 34 }))];

  const allBorder = { style: "thin" as const, color: { argb: "FF161616" } };
  const border = { top: allBorder, bottom: allBorder, left: allBorder, right: allBorder };
  const title = sheet.getRow(1);
  sheet.mergeCells("A1:F1");
  title.height = 28;
  title.getCell(1).value = stream;
  title.getCell(1).font = { name: "Times New Roman", size: 15, bold: true, color: { argb: "FF111111" } };
  title.getCell(1).alignment = { horizontal: "center", vertical: "middle" };

  sheet.mergeCells("A2:F2");
  const subtitle = sheet.getCell("A2");
  subtitle.value = `${from} - ${to} | EAT`;
  subtitle.font = { name: "Times New Roman", size: 10, color: { argb: "FF111111" } };
  subtitle.alignment = { horizontal: "center", vertical: "middle" };
  sheet.getRow(2).height = 20;

  const header = sheet.getRow(3);
  header.values = ["", ...DAYS];
  header.height = 24;
  header.eachCell((cell) => {
    cell.font = { name: "Times New Roman", size: 11, bold: true, color: { argb: "FF111111" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFFFF" } };
    cell.border = border;
  });

  for (let slot = 0; slot < SLOT_COUNT; slot++) {
    const row = sheet.getRow(slot + 4);
    row.height = 35;
    const hour = START_HOUR + slot;
    row.getCell(1).value = intervalLabel(hour);
    row.getCell(1).font = { name: "Times New Roman", size: 10, bold: true, color: { argb: "FF111111" } };
    row.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
    row.getCell(1).border = border;
    for (let col = 2; col <= 6; col++) {
      const cell = row.getCell(col);
      cell.value = hour >= 19 ? "-x-" : "---";
      cell.font = { name: "Times New Roman", size: 10, color: { argb: "FF111111" } };
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      cell.border = border;
    }
  }

  const ordered = [...entries].sort((a, b) => a.day - b.day || a.startTime.localeCompare(b.startTime));
  for (const entry of ordered) {
    const col = entry.day + 1;
    if (col < 2 || col > 6) continue;
    const start = Number(entry.startTime.slice(0, 2)) + Number(entry.startTime.slice(3, 5)) / 60;
    const end = Number(entry.endTime.slice(0, 2)) + Number(entry.endTime.slice(3, 5)) / 60;
    const first = Math.max(0, Math.floor(start - START_HOUR));
    const last = Math.min(SLOT_COUNT, Math.ceil(end - START_HOUR));
    if (last <= first) continue;
    const top = first + 4;
    const bottom = last + 3;
    const course = getModule(entry.moduleId);
    const details = [
      `${course?.name ?? entry.moduleId} (${course?.code ?? entry.moduleId})`,
      entry.lecturer,
      entry.room,
      entry.status && entry.status !== "scheduled" ? entry.status.toUpperCase() : "",
    ].filter(Boolean).join("\n");
    const cell = sheet.getCell(top, col);
    cell.value = details;
    cell.font = { name: "Times New Roman", size: 10, color: { argb: "FF111111" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFFFF" } };
    if (bottom > top) sheet.mergeCells(top, col, bottom, col);
    const merged = sheet.getCell(top, col);
    merged.border = border;
  }

  const footerRow = SLOT_COUNT + 4;
  sheet.mergeCells(`A${footerRow}:F${footerRow}`);
  const footer = sheet.getCell(`A${footerRow}`);
  footer.value = `Timetable generated on ${new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Dar_es_Salaam", month: "2-digit", day: "2-digit", year: "2-digit", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date())}`;
  footer.font = { name: "Times New Roman", size: 10, color: { argb: "FF111111" } };
  footer.alignment = { horizontal: "center", vertical: "middle" };
  footer.border = border;
  sheet.getRow(footerRow).height = 21;

  const bytes = await workbook.xlsx.writeBuffer();
  const blob = new Blob([bytes as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `DarasaX-${stream.replace(/[^A-Za-z0-9_-]/g, "_")}-timetable-${from}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
