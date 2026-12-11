import PDFDocument from "pdfkit";
import { getModule } from "@/data/mock";
import type { TimetableOccurrence } from "@/lib/timetable-dates";

const WIDTH = 1510;
const MARGIN = 35;
const TABLE_WIDTH = WIDTH - MARGIN * 2;
const TIME_WIDTH = 130;
const DAY_WIDTH = (TABLE_WIDTH - TIME_WIDTH) / 5;
const TITLE_HEIGHT = 64;
const HEADER_HEIGHT = 42;
const ROW_HEIGHT = 46;
const FOOTER_HEIGHT = 31;
const START_HOUR = 7;
const END_HOUR = 21;
const SLOT_COUNT = END_HOUR - START_HOUR;
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const BORDER = "#161616";

type ExportDay = { date: string; name: string; entries: TimetableOccurrence[] };
type Block = { entry: TimetableOccurrence; first: number; last: number };

function daysFor(rows: TimetableOccurrence[], from: string): ExportDay[] {
  return Array.from({ length: 5 }, (_, index) => {
    const date = new Date(Date.parse(`${from}T12:00:00Z`) + index * 86400000).toISOString().slice(0, 10);
    return { date, name: DAY_NAMES[index], entries: rows.filter((row) => row.session_date === date) };
  });
}

function moduleLabel(row: TimetableOccurrence) {
  const module = getModule(row.module_id);
  const name = module?.name ?? row.module_id;
  const code = module?.code ?? row.module_id;
  return `${name} (${code})`;
}

function timeSlot(hour: number) {
  return `${String(hour).padStart(2, "0")}:00-${String(hour + 1).padStart(2, "0")}:00`;
}

function blockFor(entry: TimetableOccurrence): Block | null {
  const start = Number(entry.start_time.slice(0, 2)) + Number(entry.start_time.slice(3, 5)) / 60;
  const end = Number(entry.end_time.slice(0, 2)) + Number(entry.end_time.slice(3, 5)) / 60;
  const first = Math.max(0, Math.floor(start - START_HOUR));
  const last = Math.min(SLOT_COUNT, Math.ceil(end - START_HOUR));
  return last > first ? { entry, first, last } : null;
}

function blocksFor(day: ExportDay) {
  return day.entries.map(blockFor).filter((block): block is Block => block !== null)
    .sort((a, b) => a.first - b.first || a.last - b.last || a.entry.start_time.localeCompare(b.entry.start_time));
}

function displayLines(entry: TimetableOccurrence) {
  const status = entry.status === "scheduled" ? "" : entry.status.toUpperCase();
  return [moduleLabel(entry), entry.lecturer, entry.room, status].filter(Boolean);
}

function wrapLine(text: string, maxCharacters = 43) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    if (!line) line = word;
    else if (`${line} ${word}`.length <= maxCharacters) line += ` ${word}`;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

function entryLines(entry: TimetableOccurrence, height: number) {
  const [title, lecturer, room, status] = displayLines(entry);
  const titleLines = wrapLine(title, 42);
  const lines = [
    ...titleLines.map((text) => ({ text, strong: true })),
    { text: lecturer, strong: false },
    { text: room, strong: false },
    ...(status ? [{ text: status, strong: true }] : []),
  ];
  const lineHeight = Math.min(14, (height - 8) / lines.length);
  return { lines, lineHeight, fontSize: Math.max(7.5, Math.min(10.5, lineHeight - 1.5)) };
}

function generatedAt() {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Dar_es_Salaam", month: "2-digit", day: "2-digit", year: "2-digit",
    hour: "numeric", minute: "2-digit", hour12: true,
  }).format(new Date());
}

function dimensions() {
  const tableTop = TITLE_HEIGHT;
  const rowsTop = tableTop + HEADER_HEIGHT;
  const footerY = rowsTop + SLOT_COUNT * ROW_HEIGHT;
  return { tableTop, rowsTop, footerY, height: footerY + FOOTER_HEIGHT };
}

function escapeXml(value: unknown) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

function svgText(text: string, x: number, y: number, options: { size?: number; weight?: number; anchor?: "start" | "middle" | "end" } = {}) {
  return `<text x="${x}" y="${y}" text-anchor="${options.anchor ?? "middle"}" font-family="Georgia,'Times New Roman',serif" font-size="${options.size ?? 11}" font-weight="${options.weight ?? 400}" fill="#111">${escapeXml(text)}</text>`;
}

export function timetableSvg(rows: TimetableOccurrence[], streamId: string, from: string, to: string) {
  const days = daysFor(rows, from);
  const { tableTop, rowsTop, footerY, height } = dimensions();
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="3020" height="${height * 2}" viewBox="0 0 ${WIDTH} ${height}">`,
    `<rect width="${WIDTH}" height="${height}" fill="#fff"/>`,
    svgText(streamId, WIDTH / 2, 24, { size: 16, weight: 700 }),
    svgText(`${from} - ${to} | EAT`, WIDTH / 2, 47, { size: 11 }),
  ];
  const timeX = MARGIN;
  const dayX = (index: number) => MARGIN + TIME_WIDTH + index * DAY_WIDTH;
  const rowY = (index: number) => rowsTop + index * ROW_HEIGHT;

  parts.push(`<rect x="${timeX}" y="${tableTop}" width="${TIME_WIDTH}" height="${HEADER_HEIGHT}" fill="#fff" stroke="${BORDER}" stroke-width="1.4"/>`);
  days.forEach((day, index) => {
    const x = dayX(index);
    parts.push(`<rect x="${x}" y="${tableTop}" width="${DAY_WIDTH}" height="${HEADER_HEIGHT}" fill="#fff" stroke="${BORDER}" stroke-width="1.4"/>`);
    parts.push(svgText(day.name, x + DAY_WIDTH / 2, tableTop + 27, { size: 14, weight: 700 }));
  });

  for (let slot = 0; slot < SLOT_COUNT; slot++) {
    const y = rowY(slot);
    parts.push(`<rect x="${timeX}" y="${y}" width="${TIME_WIDTH}" height="${ROW_HEIGHT}" fill="#fff" stroke="${BORDER}" stroke-width="1.3"/>`);
    parts.push(svgText(timeSlot(START_HOUR + slot), timeX + TIME_WIDTH / 2, y + 28, { size: 11, weight: 700 }));
  }

  days.forEach((day, index) => {
    const x = dayX(index);
    const blocks = blocksFor(day);
    const occupied = new Set<number>();
    for (const block of blocks) {
      const y = rowY(block.first);
      const height = (block.last - block.first) * ROW_HEIGHT;
      const entry = block.entry;
      parts.push(`<rect x="${x}" y="${y}" width="${DAY_WIDTH}" height="${height}" fill="#fff" stroke="${BORDER}" stroke-width="1.35"/>`);
      const content = entryLines(entry, height);
      const total = content.lines.length * content.lineHeight;
      let textY = y + (height - total) / 2 + content.lineHeight * 0.78;
      for (const line of content.lines) {
        parts.push(svgText(line.text, x + DAY_WIDTH / 2, textY, { size: content.fontSize, weight: line.strong ? 700 : 400 }));
        textY += content.lineHeight;
      }
      for (let slot = block.first; slot < block.last; slot++) occupied.add(slot);
    }
    for (let slot = 0; slot < SLOT_COUNT; slot++) {
      if (occupied.has(slot)) continue;
      const y = rowY(slot);
      parts.push(`<rect x="${x}" y="${y}" width="${DAY_WIDTH}" height="${ROW_HEIGHT}" fill="#fff" stroke="${BORDER}" stroke-width="1.3"/>`);
      const marker = START_HOUR + slot >= 19 ? "-x-" : "---";
      parts.push(svgText(marker, x + DAY_WIDTH / 2, y + 28, { size: 11 }));
    }
  });

  parts.push(`<rect x="${MARGIN}" y="${footerY}" width="${TABLE_WIDTH}" height="${FOOTER_HEIGHT}" fill="#fff" stroke="${BORDER}" stroke-width="1.3"/>`);
  parts.push(svgText(`Timetable generated on ${generatedAt()}`, WIDTH / 2, footerY + 21, { size: 11 }));
  parts.push("</svg>");
  return parts.join("");
}

export async function timetablePdf(rows: TimetableOccurrence[], streamId: string, from: string, to: string) {
  const days = daysFor(rows, from);
  const { tableTop, rowsTop, footerY, height } = dimensions();
  const chunks: Buffer[] = [];
  const doc = new PDFDocument({ size: [WIDTH, height], margin: 0, compress: true,
    info: { Title: `${streamId} timetable`, Author: "DarasaX", Subject: `${from} to ${to}` } });
  const complete = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  const line = (x: number, y: number, w: number, h: number) => doc.rect(x, y, w, h).lineWidth(1).strokeColor(BORDER).stroke();
  const text = (value: string, x: number, y: number, w: number, h: number, options: { size?: number; bold?: boolean } = {}) => {
    const size = options.size ?? 11;
    doc.font(options.bold ? "Times-Bold" : "Times-Roman").fontSize(size).fillColor("#111")
      .text(value, x + 3, y + (h - size) / 2, { width: w - 6, height: h - 4, align: "center", lineBreak: false, ellipsis: true });
  };
  const timeX = MARGIN;
  const dayX = (index: number) => MARGIN + TIME_WIDTH + index * DAY_WIDTH;
  const rowY = (index: number) => rowsTop + index * ROW_HEIGHT;

  doc.rect(0, 0, WIDTH, height).fill("#fff");
  text(streamId, MARGIN, 2, TABLE_WIDTH, 28, { size: 16, bold: true });
  text(`${from} - ${to} | EAT`, MARGIN, 27, TABLE_WIDTH, 27, { size: 11 });
  line(timeX, tableTop, TIME_WIDTH, HEADER_HEIGHT);
  days.forEach((day, index) => {
    const x = dayX(index);
    line(x, tableTop, DAY_WIDTH, HEADER_HEIGHT);
    text(day.name, x, tableTop, DAY_WIDTH, HEADER_HEIGHT, { size: 14, bold: true });
  });

  for (let slot = 0; slot < SLOT_COUNT; slot++) {
    const y = rowY(slot);
    line(timeX, y, TIME_WIDTH, ROW_HEIGHT);
    text(timeSlot(START_HOUR + slot), timeX, y, TIME_WIDTH, ROW_HEIGHT, { size: 11, bold: true });
  }
  days.forEach((day, index) => {
    const x = dayX(index);
    const blocks = blocksFor(day);
    const occupied = new Set<number>();
    for (const block of blocks) {
      const y = rowY(block.first);
      const cellHeight = (block.last - block.first) * ROW_HEIGHT;
      line(x, y, DAY_WIDTH, cellHeight);
      const content = entryLines(block.entry, cellHeight);
      const total = content.lines.length * content.lineHeight;
      let textY = y + (cellHeight - total) / 2;
      for (const item of content.lines) {
        doc.font(item.strong ? "Times-Bold" : "Times-Roman").fontSize(content.fontSize).fillColor("#111")
          .text(item.text, x + 3, textY, { width: DAY_WIDTH - 6, height: content.lineHeight, align: "center", lineBreak: false, ellipsis: true });
        textY += content.lineHeight;
      }
      for (let slot = block.first; slot < block.last; slot++) occupied.add(slot);
    }
    for (let slot = 0; slot < SLOT_COUNT; slot++) {
      if (occupied.has(slot)) continue;
      const y = rowY(slot);
      line(x, y, DAY_WIDTH, ROW_HEIGHT);
      text(START_HOUR + slot >= 19 ? "-x-" : "---", x, y, DAY_WIDTH, ROW_HEIGHT);
    }
  });
  line(MARGIN, footerY, TABLE_WIDTH, FOOTER_HEIGHT);
  text(`Timetable generated on ${generatedAt()}`, MARGIN, footerY, TABLE_WIDTH, FOOTER_HEIGHT, { size: 11 });
  doc.end();
  return complete;
}
