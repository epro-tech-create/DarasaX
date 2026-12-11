"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { useTranslate } from "@/components/providers/language-provider";
import { Button } from "@/components/ui/button";
import { downloadTimetableXlsx } from "@/lib/timetable-xlsx";
import type { TimetableEntry } from "@/types";

export function ExportTimetableButton({ streamId, from, to, entries }: { streamId: string; from: string; to: string; entries: TimetableEntry[] }) {
  const t = useTranslate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [format, setFormat] = useState<"xlsx" | "csv" | "pdf" | "jpg">("pdf");

  function downloadBlob(blob: Blob, extension: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `DarasaX-${streamId.replace(/[^A-Za-z0-9_-]/g, "_")}-${from}-timetable.${extension}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  }

  async function svgToJpeg(svg: Blob) {
    const url = URL.createObjectURL(svg);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Image conversion unavailable");
      context.fillStyle = "#f4f7fb";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0);
      const jpeg = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("JPG conversion failed")), "image/jpeg", 0.94);
      });
      return jpeg;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function download() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (format === "xlsx") {
        await downloadTimetableXlsx(entries, streamId, from, to);
        return;
      }
      const params = new URLSearchParams({ class: streamId, from, to, format });
      const response = await fetch(`/api/timetable-export?${params}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const expectedType = format === "jpg" ? "image/svg+xml" : format === "pdf" ? "application/pdf" : "text/csv";
      if (!response.ok) {
        const details = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(details?.error || "The timetable export could not be prepared. Please try again.");
      }
      if (!response.headers.get("Content-Type")?.includes(expectedType)) {
        throw new Error("The server returned an unexpected file format. Please try again.");
      }
      const blob = await response.blob();
      downloadBlob(format === "jpg" ? await svgToJpeg(blob) : blob, format);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not export the timetable. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <label className="sr-only" htmlFor="timetable-export-format">{t("Export format")}</label>
        <select id="timetable-export-format" value={format} disabled={busy} onChange={(event) => setFormat(event.target.value as typeof format)} className="h-9 rounded-xl border border-border bg-background px-2 text-xs">
          <option value="pdf">PDF</option>
          <option value="jpg">JPG</option>
          <option value="csv">CSV</option>
          <option value="xlsx">Excel (.xlsx)</option>
        </select>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void download()}>
        <Download className="h-4 w-4" aria-hidden />
          {t(busy ? "Exporting…" : `Export timetable (${format === "xlsx" ? "Excel" : format.toUpperCase()})`)}
        </Button>
      </div>
      {error ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-4" onClick={() => setError("")}>
          <section role="alertdialog" aria-modal="true" aria-labelledby="timetable-export-error-title" aria-describedby="timetable-export-error-message" className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start gap-3">
              <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-danger/10 text-lg font-bold text-danger">!</span>
              <div className="min-w-0">
                <h2 id="timetable-export-error-title" className="text-base font-semibold">{t("Timetable export failed")}</h2>
                <p id="timetable-export-error-message" className="mt-2 text-sm leading-6 text-muted-foreground">{t(error)}</p>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <Button autoFocus onClick={() => setError("")}>{t("Close")}</Button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
