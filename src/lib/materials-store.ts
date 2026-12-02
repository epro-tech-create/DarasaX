"use client";
import { translateBrowserMessage } from "@/lib/i18n/translate";

import { fileFingerprint } from "@/lib/file-fingerprint";
import { downloadFile } from "@/lib/download";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { cachedQuery, invalidateQueries, invalidateQueriesForEvent } from "@/lib/supabase/query-cache";
import type { MaterialRow } from "@/types/database";
import { recordAudit } from "@/lib/audit-log";
import type {
  MaterialUpload,
  UploadKind,
  ClassStreamId,
  StaffRole,
} from "@/types";

const BUCKET = "materials";
const SIGNED_URL_SECONDS = 5 * 60;

function isConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

type MaterialListRow = Pick<MaterialRow,
  | "id" | "title" | "kind" | "module_id" | "stream_id" | "status"
  | "uploaded_by" | "uploaded_by_id" | "role" | "size_label" | "size_bytes"
  | "created_at" | "due_at" | "completed_at" | "online_submission" | "downloads"
  | "file_url" | "file_path" | "file_name" | "mime_type" | "body"
>;

function toUpload(row: MaterialListRow): MaterialUpload {
  return {
    id: row.id,
    title: row.title,
    kind: row.kind as UploadKind,
    moduleId: row.module_id ?? undefined,
    streamId: (row.stream_id as ClassStreamId | null) ?? undefined,
    status: row.status as MaterialUpload["status"],
    uploadedBy: row.uploaded_by,
    uploadedById: row.uploaded_by_id ?? undefined,
    role: (row.role as StaffRole | null) ?? "admin",
    size:
      row.size_label ??
      (row.size_bytes != null ? formatFileSize(row.size_bytes) : "—"),
    createdAt: row.created_at,
    dueAt: row.due_at ?? undefined,
    completedAt: row.completed_at ?? undefined,
    onlineSubmission: row.online_submission,
    downloads: row.downloads,
    fileUrl: row.file_url ?? undefined,
    filePath: row.file_path ?? undefined,
    fileName: row.file_name ?? undefined,
    mimeType: row.mime_type ?? undefined,
    body: row.body ?? undefined,
  };
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 60);
}

async function fileAction(body: Record<string, unknown>) {
  const response = await fetch("/api/material-files", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "File request failed.");
  return result;
}

async function uploadFile(file: File, streamId: string | null, materialId: string, moduleId?: string | null) {
  const mimeType = file.type || "application/octet-stream";
  const fingerprint = await fileFingerprint(file);
  const result = await fileAction({ action: "upload", fileName: file.name, fingerprint,
    size: file.size, mimeType, streamId, materialId, moduleId });
  const response = await fetch(result.url, { method: "PUT", headers: { "Content-Type": mimeType }, body: file });
  if (!response.ok) {
    await fileAction({ action: "discard", materialId, path: result.path }).catch(() => null);
    throw new Error("Upload failed. Check your connection and the bucket CORS settings.");
  }
  return { path: result.path as string, fingerprint };
}

export async function resolveMaterialObjectUrl(
  item: MaterialUpload,
  options?: { download?: boolean },
): Promise<{
  url: string;
  revoke: boolean;
  fileName: string;
  mimeType: string;
} | null> {
  try {
    const supabase = createClient();
    let filePath = item.filePath;
    let fileName = item.fileName;
    let mimeType = item.mimeType;

    if (!filePath) {
      const { data, error } = await supabase
        .from("materials")
        .select("file_path,file_name,mime_type")
        .eq("id", item.id)
        .maybeSingle();
      if (error || !data?.file_path) return null;
      filePath = data.file_path;
      fileName ??= data.file_name ?? undefined;
      mimeType ??= data.mime_type ?? undefined;
    }

    if (filePath.startsWith("r2:")) {
      const result = await fileAction({ action: "read", materialId: item.id, download: options?.download === true });
      return { url: result.url, revoke: false, fileName: result.fileName,
        mimeType: result.mimeType || "application/octet-stream" };
    }

    const resolvedFileName = fileName ?? `${slugify(item.title)}.bin`;
    const { data: signed, error: signError } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(
        filePath,
        SIGNED_URL_SECONDS,
        options?.download ? { download: resolvedFileName } : undefined,
      );
    if (signError || !signed) return null;
    return {
      url: signed.signedUrl,
      revoke: false,
      fileName: resolvedFileName,
      mimeType: mimeType ?? "application/octet-stream",
    };
  } catch {
    return null;
  }
}

export async function viewMaterial(item: MaterialUpload) {
  const previewWindow = window.open("about:blank", "_blank");
  if (!previewWindow) {
    window.alert(
      translateBrowserMessage("The preview was blocked. Allow pop-ups for DarasaX and try again."),
    );
    return false;
  }

  previewWindow.opener = null;
  try {
    const resolved = await resolveMaterialObjectUrl(item);
    if (!resolved) {
      previewWindow.close();
      window.alert(
        translateBrowserMessage("This file is unavailable. Ask the uploader to attach it again."),
      );
      return false;
    }
    previewWindow.location.replace(resolved.url);
    void createClient().rpc("record_material_view", { mid: item.id }).then(() => {});
    return true;
  } catch {
    previewWindow.close();
    window.alert(
      translateBrowserMessage("The file could not be opened. Check your connection and try again."),
    );
    return false;
  }
}

export async function downloadMaterial(item: MaterialUpload) {
  const resolved = await resolveMaterialObjectUrl(item, { download: true });
  if (!resolved) {
    window.alert(
      translateBrowserMessage("This file is unavailable. Ask the uploader to attach it again."),
    );
    return false;
  }
  const downloaded = await downloadFile(resolved.url, resolved.fileName);
  if (!downloaded) return false;
  try {
    const supabase = createClient();
    await supabase.rpc("increment_material_downloads", { mid: item.id });
  } catch {
    // Download counting is best-effort.
  }
  return true;
}

export type PublishMaterialInput = {
  dueAt?: string;
  onlineSubmission?: boolean;
  title: string;
  kind: UploadKind;
  moduleId?: string;
  streamId?: ClassStreamId | "all";
  uploadedBy: string;
  role: StaffRole;
  file?: File;
  body?: string;
};

export type UpdateMaterialInput = {
  onlineSubmission?: boolean;
  title?: string;
  kind?: UploadKind;
  moduleId?: string;
  streamId?: ClassStreamId | "all" | null;
  status?: MaterialUpload["status"];
  file?: File | null;
};

export function useMaterialsStore({ enabled = true }: { enabled?: boolean } = {}) {
  const [items, setItems] = useState<MaterialUpload[]>([]);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    try {
      if (!isConfigured()) {
        setItems([]);
        return;
      }
      const rows = await cachedQuery("materials:all", async () => {
        const supabase = createClient();
        const { data, error } = await supabase
          .from("materials")
          .select("id,title,kind,module_id,stream_id,status,uploaded_by,uploaded_by_id,role,size_label,size_bytes,created_at,due_at,completed_at,online_submission,downloads,file_url,file_path,file_name,mime_type,body")
          .order("created_at", { ascending: false });
        if (error) throw error;
        return data ?? [];
      });
      setItems(rows.map(toUpload));
    } catch {
      // Keep previously loaded items on transient failures.
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const timer = setTimeout(() => void refresh(), 0);
    const onFocus = (event: Event) => {
      invalidateQueriesForEvent("materials", event);
      void refresh();
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("darasax:materials", onFocus);
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") {
        invalidateQueries("materials");
        void refresh();
      }
    }, 60000);
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("darasax:materials", onFocus);
    };
  }, [enabled, refresh]);

  const publish = useCallback(async (input: PublishMaterialInput, options?: { deferRefresh?: boolean }) => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const id = `up-${crypto.randomUUID()}`;
    const streamId = input.streamId === "all" ? null : (input.streamId ?? null);
    if (!user) throw new Error("Sign in to upload files.");
    if (!input.file && (input.kind !== "assignment" || !input.body?.trim())) throw new Error("Add an assignment description or attach a file.");
    const uploaded = input.file ? await uploadFile(input.file, streamId, id, input.moduleId) : null;

    const { data, error } = await supabase
      .from("materials")
      .insert({
        id,
        title: input.title.trim(),
        due_at: input.dueAt || null,
        online_submission: input.kind === "assignment" && input.onlineSubmission === true,
        kind: input.kind,
        module_id: input.moduleId ?? null,
        stream_id: streamId,
        status: "published",
        uploaded_by: input.uploadedBy,
        uploaded_by_id: user?.id ?? null,
        role: input.role,
        file_path: uploaded?.path ?? null,
        file_name: input.file?.name ?? null,
        file_fingerprint: uploaded?.fingerprint ?? null,
        mime_type: input.file?.type || null,
        size_bytes: input.file?.size ?? null,
        size_label: input.file ? formatFileSize(input.file.size) : null,
        body: input.body?.trim() || null,
        downloads: 0,
      })
      .select("*")
      .single();

    if (error) {
      if (uploaded) await fileAction({ action: "discard", materialId: id, path: uploaded.path }).catch(() => null);
      if (error.code === "23505") throw new Error("This filename or file has already been uploaded. Check the Library before uploading again.");
      throw error;
    }
    if (!options?.deferRefresh) window.dispatchEvent(new Event("darasax:materials"));
    const entry = toUpload(data);
    invalidateQueries("materials");
    setItems((prev) => [entry, ...prev]);
    await recordAudit({
      actor: input.uploadedBy,
      role: input.role,
      action: input.kind === "announcement" ? "announcement" : "upload",
      summary:
        input.kind === "announcement"
          ? `Published announcement “${entry.title}”`
          : `Uploaded ${entry.kind.replace("_", " ")} “${entry.title}”`,
      detail: entry.fileName,
      streamId: entry.streamId ?? null,
    });
    return entry;
  }, []);

  const updateItem = useCallback(
    async (id: string, patch: UpdateMaterialInput) => {
      const supabase = createClient();
      const { data: existing, error: fetchError } = await supabase
        .from("materials")
        .select("*")
        .eq("id", id)
        .single();
      if (fetchError) throw fetchError;

      let filePath = existing.file_path;
      let fileName = existing.file_name;
      let fingerprint = existing.file_fingerprint;
      let mimeType = existing.mime_type;
      let sizeBytes = existing.size_bytes;
      let sizeLabel = existing.size_label;
      let fileUrl = existing.file_url;

      if (patch.file) {
        const streamForPath =
          patch.streamId === undefined
            ? existing.stream_id
            : patch.streamId === "all" || patch.streamId === null
              ? null
              : patch.streamId;
        const nextPath = await uploadFile(patch.file, streamForPath, id, patch.moduleId ?? existing.module_id);
        filePath = nextPath.path;
        fingerprint = nextPath.fingerprint;
        fileName = patch.file.name;
        mimeType = patch.file.type || "application/octet-stream";
        sizeBytes = patch.file.size;
        sizeLabel = formatFileSize(patch.file.size);
        fileUrl = null;
      }

      const { data, error } = await supabase
        .from("materials")
        .update({
          online_submission: (patch.kind ?? existing.kind) === "assignment" && (patch.onlineSubmission ?? existing.online_submission),
          title: patch.title?.trim() ?? existing.title,
          kind: patch.kind ?? existing.kind,
          module_id: patch.moduleId ?? existing.module_id,
          status: patch.status ?? existing.status,
          stream_id:
            patch.streamId === undefined
              ? existing.stream_id
              : patch.streamId === "all" || patch.streamId === null
                ? null
                : patch.streamId,
          file_path: filePath,
          file_url: fileUrl,
          file_name: fileName,
          file_fingerprint: fingerprint,
          mime_type: mimeType,
          size_bytes: sizeBytes,
          size_label: sizeLabel,
        })
        .eq("id", id)
        .select("*")
        .single();
      if (error) {
        if (patch.file && filePath !== existing.file_path) await fileAction({ action: "discard", materialId: id, path: filePath }).catch(() => null);
        if (error.code === "23505") throw new Error("This filename or file has already been uploaded. Check the Library before uploading again.");
        throw error;
      }
      if (patch.file && existing.file_path && !existing.file_path.startsWith("r2:") && existing.file_path !== filePath) {
        await supabase.storage.from(BUCKET).remove([existing.file_path]).catch(() => null);
      }
      if (patch.file && existing.file_path?.startsWith("r2:") && existing.file_path !== filePath) {
        await fileAction({ action: "cleanup", materialId: id, path: existing.file_path }).catch(() => null);
      }
      window.dispatchEvent(new Event("darasax:materials"));
      const updated = toUpload(data);
      invalidateQueries("materials");
      setItems((prev) => prev.map((i) => (i.id === id ? updated : i)));
      await recordAudit({
        actor: updated.uploadedBy,
        role: updated.role,
        action: updated.kind === "announcement" ? "announcement" : "upload",
        summary: `Updated ${updated.kind.replace("_", " ")} “${updated.title}”`,
        streamId: updated.streamId ?? null,
      });
      return updated;
    },
    [],
  );

  const setAssignmentDone = useCallback(async (id: string, markDone: boolean) => {
    const { data, error } = await createClient().rpc("set_assignment_done", {
      assignment_id: id,
      mark_done: markDone,
    });
    if (error) throw error;
    const completedAt = data ?? undefined;
    invalidateQueries("materials");
    setItems(previous => previous.map(item => item.id === id ? { ...item, completedAt } : item));
    window.dispatchEvent(new Event("darasax:materials"));
    return completedAt;
  }, []);

  const publishNotice = useCallback(
    async (input: {
      title: string;
      body: string;
      uploadedBy: string;
      role: StaffRole;
      streamId?: ClassStreamId | "all" | null;
    }) => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sign in again to publish an announcement.");
      if (!input.streamId)
        throw new Error("Choose the class receiving this announcement.");
      const id = `ann-${Date.now()}`;
      const streamId = input.streamId === "all" ? null : input.streamId;
      const { data, error } = await supabase
        .from("materials")
        .insert({
          id,
          title: input.title.trim(),
          body: input.body.trim(),
          kind: "announcement",
          stream_id: streamId,
          status: "published",
          uploaded_by: input.uploadedBy,
          uploaded_by_id: user?.id ?? null,
          role: input.role,
          downloads: 0,
        })
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      window.dispatchEvent(new Event("darasax:materials"));
      const entry = toUpload(data);
      invalidateQueries("materials");
      setItems((prev) => [entry, ...prev]);
      await recordAudit({
        actor: input.uploadedBy,
        role: input.role,
        action: "announcement",
        summary: `Published announcement “${entry.title}”`,
        detail: input.body.trim().slice(0, 180),
        streamId,
      });
      return entry;
    },
    [],
  );

  const deleteItem = useCallback(async (id: string) => {
    const supabase = createClient();
    const { data: existing, error: readError } = await supabase
      .from("materials")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!existing) throw new Error("Announcement or material is unavailable. Refresh and try again.");
    if (existing?.file_path?.startsWith("r2:")) {
      await fileAction({ action: "delete", materialId: id });
    } else {
      const { data: deleted, error } = await supabase.from("materials").delete().eq("id", id).select("id").maybeSingle();
      if (error) throw new Error(error.message);
      if (!deleted) throw new Error("You do not have permission to delete this announcement or material.");
    }
    invalidateQueries("materials");
    if (existing?.file_path && !existing.file_path.startsWith("r2:")) {
      await supabase.storage
        .from(BUCKET)
        .remove([existing.file_path])
        .catch(() => null);
    }
    window.dispatchEvent(new Event("darasax:materials"));
    setItems((prev) => prev.filter((i) => i.id !== id));
    window.dispatchEvent(new Event("darasax:notifications"));
    if (existing) {
      await recordAudit({
        actor: existing.uploaded_by,
        role: existing.role ?? undefined,
        action: "other",
        summary: `Deleted ${existing.kind.replace("_", " ")} “${existing.title}”`,
        streamId: existing.stream_id,
      });
    }
  }, []);

  const bumpDownloads = useCallback((id: string) => {
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, downloads: i.downloads + 1 } : i)),
    );
  }, []);

  const published = items.filter((i) => i.status === "published");

  return {
    items,
    published,
    ready,
    refresh,
    publish,
    publishNotice,
    updateItem,
    setAssignmentDone,
    deleteItem,
    bumpDownloads,
  };
}
