import PDFDocument from "pdfkit";
import { getModule } from "@/data/mock";
import type { TimetableOccurrence } from "@/lib/timetable-dates";

const WIDTH = 1190;
const PAD = 32;
const GAP = 10;
const HEADER_HEIGHT = 132;
const DAY_HEADER_HEIGHT = 52;
const CARD_HEIGHT = 134;
const CARD_GAP = 8;
const COLORS = ["#1787a8", "#5b68c7", "#208b72", "#d07d24", "#bb5577"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function titleFor(row: TimetableOccurrence) {
  const module = getModule(row.module_id);
  return { name: module?.name ?? row.module_id, code: module?.code ?? row.module_id };
}

function labelDate(date: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(`${date}T12:00:00Z`));
}

function grouped(rows: TimetableOccurrence[], from: string) {
  return Array.from({ length: 5 }, (_, index) => {
    const date = new Date(Date.parse(`${from}T12:00:00Z`) + index * 86400000).toISOString().slice(0, 10);
    return { date, name: DAY_NAMES[new Date(`${date}T12:00:00Z`).getUTCDay()], rows: rows.filter((row) => row.session_date === date) };
  });
}

function dimensions(rows: TimetableOccurrence[], from: string) {
  const days = grouped(rows, from);
  return { days, columnWidth: (WIDTH - PAD * 2 - GAP * 4) / 5, height: HEADER_HEIGHT + DAY_HEADER_HEIGHT + Math.max(1, ...days.map((day) => day.rows.length)) * (CARD_HEIGHT + CARD_GAP) + PAD };
}

function xml(value: unknown) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

function statusLabel(status: string) {
  return status === "scheduled" ? "" : status.charAt(0).toUpperCase() + status.slice(1);
}

export function timetableSvg(rows: TimetableOccurrence[], streamId: string, from: string, to: string) {
  const { days, columnWidth, height } = dimensions(rows, from);
  const chunks = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="2380" height="${Math.ceil(height * 2)}" viewBox="0 0 ${WIDTH} ${height}">`,
    `<rect width="${WIDTH}" height="${height}" fill="#f4f7fb"/>`,
    `<rect x="0" y="0" width="${WIDTH}" height="112" fill="#10243a"/>`,
    `<text x="${PAD}" y="42" font-family="Arial,sans-serif" font-size="13" font-weight="700" letter-spacing="2.2" fill="#90b6d8">DARASAX · CLASS TIMETABLE</text>`,
    `<text x="${PAD}" y="80" font-family="Arial,sans-serif" font-size="27" font-weight="700" fill="#ffffff">${xml(streamId)}</text>`,
    `<text x="${PAD}" y="101" font-family="Arial,sans-serif" font-size="13" fill="#c1d4e7">${xml(from)} — ${xml(to)} · East Africa Time</text>`,
    `<text x="${WIDTH - PAD}" y="78" text-anchor="end" font-family="Arial,sans-serif" font-size="14" font-weight="700" fill="#ffffff">${rows.length} ${rows.length === 1 ? "SESSION" : "SESSIONS"}</text>`,
  ];
  const top = HEADER_HEIGHT;
  days.forEach((day, index) => {
    const x = PAD + index * (columnWidth + GAP);
    const color = COLORS[index];
    chunks.push(`<rect x="${x}" y="${top}" width="${columnWidth}" height="${height - top - PAD}" rx="10" fill="#ffffff" stroke="#dce5ef"/>`);
    chunks.push(`<path d="M${x + 10},${top} H${x + columnWidth - 10}" stroke="${color}" stroke-width="4"/>`);
    chunks.push(`<text x="${x + 12}" y="${top + 23}" font-family="Arial,sans-serif" font-size="13" font-weight="700" fill="#24364b">${day.name.toUpperCase()}</text>`);
    chunks.push(`<text x="${x + 12}" y="${top + 41}" font-family="Arial,sans-serif" font-size="11" fill="#738398">${labelDate(day.date)} · ${day.rows.length} ${day.rows.length === 1 ? "class" : "classes"}</text>`);
    if (!day.rows.length) {
      chunks.push(`<text x="${x + columnWidth / 2}" y="${top + DAY_HEADER_HEIGHT + 35}" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" fill="#9aa8b8">No sessions</text>`);
    }
    day.rows.forEach((row, rowIndex) => {
      const cy = top + DAY_HEADER_HEIGHT + rowIndex * (CARD_HEIGHT + CARD_GAP);
      const { name, code } = titleFor(row);
      const status = statusLabel(row.status);
      chunks.push(`<rect x="${x + 8}" y="${cy}" width="${columnWidth - 16}" height="${CARD_HEIGHT}" rx="8" fill="#f8fafc" stroke="#e4ebf2"/>`);
      chunks.push(`<rect x="${x + 8}" y="${cy}" width="4" height="${CARD_HEIGHT}" rx="2" fill="${color}"/>`);
      chunks.push(`<text x="${x + 21}" y="${cy + 23}" font-family="Arial,sans-serif" font-size="15" font-weight="700" fill="#167293">${xml(row.start_time.slice(0, 5))} – ${xml(row.end_time.slice(0, 5))}</text>`);
      chunks.push(`<text x="${x + 21}" y="${cy + 47}" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="#26384c">${xml(name.slice(0, 34))}</text>`);
      chunks.push(`<text x="${x + 21}" y="${cy + 65}" font-family="Arial,sans-serif" font-size="10" fill="#607286">${xml(code)}</text>`);
      chunks.push(`<text x="${x + 21}" y="${cy + 87}" font-family="Arial,sans-serif" font-size="10" fill="#4f6073">${xml(row.room.slice(0, 34))}</text>`);
      chunks.push(`<text x="${x + 21}" y="${cy + 104}" font-family="Arial,sans-serif" font-size="10" fill="#738398">${xml(row.lecturer.slice(0, 34))}</text>`);
      if (status) {
        chunks.push(`<rect x="${x + 21}" y="${cy + 112}" width="${Math.max(56, status.length * 6 + 16)}" height="15" rx="7" fill="#fff0d9"/>`);
        chunks.push(`<text x="${x + 29}" y="${cy + 123}" font-family="Arial,sans-serif" font-size="8" font-weight="700" fill="#94601c">${xml(status.toUpperCase())}</text>`);
      }
    });
  });
  chunks.push(`<text x="${PAD}" y="${height - 15}" font-family="Arial,sans-serif" font-size="9" fill="#8795a5">Exported from DarasaX · Times shown in EAT (UTC+3)</text></svg>`);
  return chunks.join("");
}

export async function timetablePdf(rows: TimetableOccurrence[], streamId: string, from: string, to: string) {
  const { days, columnWidth, height } = dimensions(rows, from);
  const chunks: Buffer[] = [];
  const doc = new PDFDocument({ size: [WIDTH, height], margin: 0, compress: true,
    info: { Title: `${streamId} timetable`, Author: "DarasaX", Subject: `${from} to ${to}` } });
  const complete = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  doc.rect(0, 0, WIDTH, height).fill("#f4f7fb");
  doc.rect(0, 0, WIDTH, 112).fill("#10243a");
  doc.font("Helvetica-Bold").fontSize(13).fillColor("#90b6d8").text("DARASAX - CLASS TIMETABLE", PAD, 23, { characterSpacing: 1.6 });
  doc.fontSize(27).fillColor("#ffffff").text(streamId, PAD, 44, { width: WIDTH - PAD * 2 - 170, ellipsis: true });
  doc.font("Helvetica").fontSize(13).fillColor("#c1d4e7").text(`${from} - ${to} | East Africa Time`, PAD, 80);
  doc.font("Helvetica-Bold").fontSize(14).fillColor("#ffffff").text(`${rows.length} ${rows.length === 1 ? "SESSION" : "SESSIONS"}`, WIDTH - 190, 53, { width: 158, align: "right" });
  const top = HEADER_HEIGHT;
  days.forEach((day, index) => {
    const x = PAD + index * (columnWidth + GAP);
    const color = COLORS[index];
    doc.roundedRect(x, top, columnWidth, height - top - PAD, 10).fillAndStroke("#ffffff", "#dce5ef");
    doc.moveTo(x + 10, top + 2).lineTo(x + columnWidth - 10, top + 2).lineWidth(4).stroke(color);
    doc.font("Helvetica-Bold").fontSize(13).fillColor("#24364b").text(day.name.toUpperCase(), x + 12, top + 12);
    doc.font("Helvetica").fontSize(11).fillColor("#738398").text(`${labelDate(day.date)} · ${day.rows.length} ${day.rows.length === 1 ? "class" : "classes"}`, x + 12, top + 29);
    if (!day.rows.length) {
      doc.fontSize(11).fillColor("#9aa8b8").text("No sessions", x + 12, top + DAY_HEADER_HEIGHT + 20, { width: columnWidth - 24, align: "center" });
    }
    day.rows.forEach((row, rowIndex) => {
      const cy = top + DAY_HEADER_HEIGHT + rowIndex * (CARD_HEIGHT + CARD_GAP);
      const { name, code } = titleFor(row);
      const status = statusLabel(row.status);
      doc.roundedRect(x + 8, cy, columnWidth - 16, CARD_HEIGHT, 8).fillAndStroke("#f8fafc", "#e4ebf2");
      doc.roundedRect(x + 8, cy, 4, CARD_HEIGHT, 2).fill(color);
      doc.font("Helvetica-Bold").fontSize(15).fillColor("#167293").text(`${row.start_time.slice(0, 5)} - ${row.end_time.slice(0, 5)}`, x + 21, cy + 12, { width: columnWidth - 42, ellipsis: true });
      doc.fontSize(12).fillColor("#26384c").text(name, x + 21, cy + 36, { width: columnWidth - 42, height: 30, ellipsis: true });
      doc.font("Helvetica").fontSize(10).fillColor("#607286").text(code, x + 21, cy + 66, { width: columnWidth - 42, ellipsis: true });
      doc.fillColor("#4f6073").text(row.room, x + 21, cy + 87, { width: columnWidth - 42, ellipsis: true });
      doc.fillColor("#738398").text(row.lecturer, x + 21, cy + 104, { width: columnWidth - 42, ellipsis: true });
      if (status) {
        doc.roundedRect(x + 21, cy + 112, Math.max(56, status.length * 6 + 16), 15, 7).fill("#fff0d9");
        doc.font("Helvetica-Bold").fontSize(8).fillColor("#94601c").text(status.toUpperCase(), x + 29, cy + 115);
      }
    });
  });
  doc.font("Helvetica").fontSize(9).fillColor("#8795a5").text("Exported from DarasaX | Times shown in EAT (UTC+3)", PAD, height - 25);
  doc.end();
  return complete;
}
