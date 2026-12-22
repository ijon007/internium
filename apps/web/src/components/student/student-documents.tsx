"use client";

import { api } from "@internium/backend/convex/_generated/api";
import { ICON_WEIGHT } from "@/constants/navigation";
import { Button } from "@internium/ui/components/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@internium/ui/components/sheet";
import {
  ArrowsClockwiseIcon,
  CalendarDotsIcon,
  ClipboardTextIcon,
  HandshakeIcon,
  type Icon,
  NotebookIcon,
  SignatureIcon,
  DownloadSimpleIcon,
  PencilSimpleLineIcon,
  FileDocIcon,
  FilePdfIcon,
  FileTextIcon,
  PlusIcon,
  UploadSimpleIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useMutation } from "convex/react";
import type { FunctionArgs } from "convex/server";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AdminPage,
  PRESS,
  SURFACE,
  formatDate,
} from "@/components/admin/admin-table";
import {
  SHEET_LIST,
  SHEET_ROW,
  SheetBody,
  SheetSection,
} from "@/components/sheet-section";
import { StatusBadge } from "@/components/status-badge";
import type { FieldValues } from "@/constants/document-fields";
import {
  type DocEntry,
  type DocVersion,
  type StudentDocument,
  UPLOAD_HINT,
} from "@/constants/student";
import { DocumentFillSheet } from "@/components/documents/document-fill-sheet";
import { DocumentViewer } from "@/components/documents/document-viewer";
import { useRetained } from "@/hooks/use-retained";
import { useStudentWorkspace } from "@/hooks/use-student-workspace";
import type { ViewerFile } from "@/lib/document-files";
import { studentError } from "@/lib/student-error";
import {
  catalogItem,
  templateUrl,
  toConvexType,
} from "@/lib/student-documents";
import { cn } from "@/lib/utils";

const ACCEPT = ".pdf,.doc,.docx";
const MAX_BYTES = 10 * 1024 * 1024;

export function FileIcon({ name, className }: { name: string; className?: string }) {
  const Icon = name.endsWith(".pdf") ? FilePdfIcon : name.match(/\.docx?$/) ? FileDocIcon : FileTextIcon;
  return <Icon weight={ICON_WEIGHT} className={className} />;
}

const DOC_TYPE: Record<StudentDocument["id"], { icon: Icon; hue: string }> = {
  contract: { icon: SignatureIcon, hue: "oklch(0.55 0.17 265)" },
  "monthly-notebook": { icon: NotebookIcon, hue: "oklch(0.62 0.15 65)" },
  "yearly-program": { icon: CalendarDotsIcon, hue: "oklch(0.55 0.12 185)" },
  "weekly-report": { icon: ClipboardTextIcon, hue: "oklch(0.55 0.18 320)" },
  mou: { icon: HandshakeIcon, hue: "oklch(0.55 0.13 150)" },
};

function tint(hue: string): CSSProperties {
  return { "--status-color": hue } as CSSProperties;
}

export function DocTypeTile({ id }: { id: StudentDocument["id"] }) {
  const { icon: TypeIcon, hue } = DOC_TYPE[id];
  return (
    <span style={tint(hue)} className="status-tint flex size-8 shrink-0 items-center justify-center rounded-[9px]">
      <TypeIcon weight={ICON_WEIGHT} className="size-4" />
    </span>
  );
}

const FILE_KIND = {
  pdf: { label: "PDF", hue: "oklch(0.58 0.19 27)" },
  doc: { label: "DOC", hue: "oklch(0.55 0.16 255)" },
  other: { label: "FILE", hue: "oklch(0.55 0.01 260)" },
};

function fileKind(name: string) {
  if (/\.pdf$/i.test(name)) return FILE_KIND.pdf;
  if (/\.docx?$/i.test(name)) return FILE_KIND.doc;
  return FILE_KIND.other;
}

export function AttachmentCard({ file, onOpen }: { file: ViewerFile; onOpen: () => void }) {
  const kind = fileKind(file.name);
  return (
    <div className="flex items-center gap-1 rounded-xl bg-muted/50 p-1 pr-1.5 transition-colors duration-150 [@media(hover:hover)]:hover:bg-muted">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-lg p-1 text-left outline-none transition-transform duration-100 ease-out focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-[0.99]"
      >
        <span
          style={tint(kind.hue)}
          className="status-tint flex size-9 shrink-0 flex-col items-center justify-center gap-px rounded-[9px]"
        >
          <FileIcon name={file.name} className="size-4" />
          <span className="text-[7px] leading-none font-semibold tracking-wide">{kind.label}</span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate font-medium">{file.name}</span>
          <span className="truncate text-muted-foreground tabular-nums">{file.meta}</span>
        </span>
      </button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Download ${file.name}`}
        title="Download"
        className={PRESS}
        nativeButton={false}
        render={<a href={file.url} download={file.name} />}
      >
        <DownloadSimpleIcon weight={ICON_WEIGHT} />
      </Button>
    </div>
  );
}

export function versionFile(v: DocVersion): ViewerFile {
  return { name: v.file, url: v.url ?? "", meta: `${v.size} · ${formatDate(v.date)}` };
}

function generatedFile(doc: StudentDocument): ViewerFile {
  return {
    name: `${doc.label} (template).docx`,
    url: templateUrl(doc.id),
    meta: "Generated copy",
  };
}

function kb(bytes: number) {
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function StudentDocuments() {
  const { documents, me, company } = useStudentWorkspace();
  const generateUploadUrl = useMutation(api.student.generateUploadUrl);
  const saveDocument = useMutation(api.student.saveDocument);
  const addPeriod = useMutation(api.student.addPeriod);
  const saveDraft = useMutation(api.student.saveDraft);
  const submitting = useRef(false);

  const [openId, setOpenId] = useState<string | null>(null);
  const open = documents.find((d) => d.id === openId) ?? null;
  const shown = useRetained(open);

  useEffect(() => {
    const doc = new URLSearchParams(window.location.search).get("doc");
    if (doc) setOpenId(doc);
  }, []);

  const [filling, setFilling] = useState<{ docId: StudentDocument["id"]; entryId: string | null } | null>(null);
  const fillSource = filling ? (documents.find((d) => d.id === filling.docId) ?? null) : null;
  const fillEntry = fillSource?.entries?.find((e) => e.id === filling?.entryId);
  const fillDoc =
    fillSource &&
    ({
      ...fillSource,
      values: fillEntry?.values ?? fillSource.values,
    } satisfies StudentDocument);

  const prefill: FieldValues = {
    studentName: me?.name ?? "",
    birthDate: me?.birthDate ?? "",
    schoolYear: me?.schoolYear ?? "",
    company: company?.name ?? "",
    representative: company?.contact ?? "",
  };

  async function upload(docId: StudentDocument["id"], entryId: string | null, file: File, values?: FieldValues) {
    try {
      const postUrl = await generateUploadUrl();
      const result = await fetch(postUrl, {
        method: "POST",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!result.ok) throw new Error("Upload failed");
      const { storageId } = (await result.json()) as { storageId: string };
      await saveDocument({
        type: toConvexType(docId),
        period: entryId ?? undefined,
        storageId:
          storageId as FunctionArgs<typeof api.student.saveDocument>["storageId"],
        name: file.name,
        values,
      });
      if (values) return true;
      toast.success("Uploaded", { description: `${file.name} was sent to your teacher for review.` });
    } catch (error) {
      studentError(error);
    }
  }

  async function submitFilled(doc: StudentDocument, values: FieldValues) {
    if (submitting.current) return;
    try {
      submitting.current = true;
      const { fillDocument, WORD_MIME } = await import("@/lib/fill-document");
      const response = await fetch(templateUrl(doc.id));
      if (!response.ok) throw new Error("Could not load the document template");
      const blob = await fillDocument(await response.arrayBuffer(), values);
      const file = new File([blob], doc.label + ".docx", { type: WORD_MIME });
      if (!(await upload(doc.id, filling?.entryId ?? null, file, values))) return;
      setFilling(null);
      toast.success("Submitted", { description: `${doc.label} was sent to your teacher for review.` });
    } catch (error) {
      studentError(error);
    } finally {
      submitting.current = false;
    }
  }

  async function persistDraft(doc: StudentDocument, values: FieldValues) {
    try {
      await saveDraft({
        type: toConvexType(doc.id),
        period: filling?.entryId ?? undefined,
        values,
      });
    } catch (error) {
      studentError(error);
    }
  }

  async function createPeriod(docId: StudentDocument["id"], period: string) {
    try {
      await addPeriod({ type: toConvexType(docId), period });
    } catch (error) {
      studentError(error);
    }
  }

  return (
    <AdminPage title="My Documents" description="Download your generated copies and upload the signed versions.">
      <ul className={cn(SURFACE, "flex flex-col rounded-xl p-1.5 ring-1")}>
        {documents.map((d) => (
          <li key={d.id}>
            <div
              role="button"
              tabIndex={0}
              onClick={() => setOpenId(d.id)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setOpenId(d.id)}
              className="group flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2.5 text-xs outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring/50 [@media(hover:hover)]:hover:bg-muted/50"
            >
              <DocTypeTile id={d.id} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate font-medium">{d.label}</span>
                <span className="truncate text-muted-foreground">
                  {d.updatedAt ? `Updated ${formatDate(d.updatedAt)}` : d.description}
                  {d.entries ? ` · ${d.entries.length} entries` : ""}
                </span>
              </span>
              <StatusBadge status={d.status} />
              <span className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                {d.hasGenerated ? (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Download generated ${d.label}`}
                    title="Download generated copy"
                    className={PRESS}
                    nativeButton={false}
                    render={<a href={templateUrl(d.id)} download={`${d.label}.docx`} />}
                  >
                    <DownloadSimpleIcon weight={ICON_WEIGHT} />
                  </Button>
                ) : null}
                <Button variant="outline" size="sm" className={cn(PRESS, "w-24")} onClick={() => setOpenId(d.id)}>
                  {d.versions.length || d.entries?.some((e) => e.versions.length) ? (
                    <ArrowsClockwiseIcon weight={ICON_WEIGHT} />
                  ) : (
                    <UploadSimpleIcon weight={ICON_WEIGHT} />
                  )}
                  {d.versions.length || d.entries?.some((e) => e.versions.length) ? "Re-upload" : "Upload"}
                </Button>
              </span>
            </div>
          </li>
        ))}
      </ul>

      {shown ? (
        <DocumentSheet
          key={shown.id}
          doc={shown}
          open={open !== null}
          onClose={() => setOpenId(null)}
          onUpload={upload}
          onFill={(entryId) => setFilling({ docId: shown.id, entryId })}
          onAddPeriod={(period) => createPeriod(shown.id, period)}
        />
      ) : null}

      <DocumentFillSheet
        doc={fillDoc || null}
        prefill={prefill}
        onClose={() => setFilling(null)}
        onSubmit={submitFilled}
        onSaveDraft={persistDraft}
      />
    </AdminPage>
  );
}

function DocumentSheet({
  doc,
  open,
  onClose,
  onUpload,
  onFill,
  onAddPeriod,
}: {
  doc: StudentDocument;
  open: boolean;
  onClose: () => void;
  onUpload: (docId: StudentDocument["id"], entryId: string | null, file: File) => void;
  onFill: (entryId: string | null) => void;
  onAddPeriod: (period: string) => void;
}) {
  const repeating = catalogItem(doc.id).repeating;
  const firstOpen = doc.entries?.find((e) => e.status !== "approved") ?? doc.entries?.[0];
  const [entryId, setEntryId] = useState<string | null>(firstOpen?.id ?? null);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [viewing, setViewing] = useState<ViewerFile | null>(null);
  const [period, setPeriod] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const target: DocEntry | StudentDocument = doc.entries?.find((e) => e.id === entryId) ?? doc;
  const latest = target.versions[0];
  const canUpload = !doc.entries || Boolean(entryId);

  function pick(f: File | undefined) {
    if (!f) return;
    if (!/\.(pdf|docx?)$/i.test(f.name)) {
      toast.error("Only PDF or Word files can be uploaded");
      return;
    }
    if (f.size > MAX_BYTES) {
      toast.error("That file is larger than 10 MB");
      return;
    }
    setFile(f);
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            {doc.label}
            <StatusBadge status={doc.status} />
          </SheetTitle>
          <SheetDescription>
            {doc.description}
            {doc.deadline ? ` · Due ${formatDate(doc.deadline)}` : ""}
          </SheetDescription>
        </SheetHeader>

        <SheetBody>
          {doc.entries ? (
            <SheetSection title={repeating === "week" ? "Weeks" : "Months"} count={doc.entries.length}>
              <ul className={SHEET_LIST}>
                {doc.entries.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setEntryId(e.id);
                        setFile(null);
                      }}
                      className={cn(
                        SHEET_ROW,
                        "w-full cursor-pointer text-left",
                        e.id === entryId && "bg-muted [@media(hover:hover)]:hover:bg-muted",
                      )}
                    >
                      <span className="flex-1 truncate font-medium">{e.label}</span>
                      <span className="text-muted-foreground tabular-nums">
                        {e.updatedAt ? formatDate(e.updatedAt) : "—"}
                      </span>
                      <StatusBadge status={e.status} />
                    </button>
                  </li>
                ))}
              </ul>
              <form
                className="mt-2 flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!period) return;
                  onAddPeriod(period);
                  setEntryId(period);
                  setPeriod("");
                }}
              >
                <input
                  type={repeating === "week" ? "week" : "month"}
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  className="h-8 min-w-0 flex-1 rounded-md border border-input bg-transparent px-2 text-xs"
                  aria-label={repeating === "week" ? "Add week" : "Add month"}
                />
                <Button type="submit" variant="outline" size="sm" className={PRESS} disabled={!period}>
                  <PlusIcon weight={ICON_WEIGHT} />
                  Add
                </Button>
              </form>
            </SheetSection>
          ) : null}

          {target.comments.length > 0 ? (
            <SheetSection title="Teacher's comments" count={target.comments.length}>
              {target.comments.map((c) => (
                <figure key={c.id} className="flex flex-col gap-1 rounded-lg bg-muted/50 px-3 py-2.5">
                  <blockquote className="leading-relaxed text-foreground">{c.body}</blockquote>
                  <figcaption className="text-[11px] text-muted-foreground">
                    {c.author} · {formatDate(c.date)}
                  </figcaption>
                </figure>
              ))}
            </SheetSection>
          ) : null}

          <SheetSection
            title={doc.entries ? `File · ${target.label}` : "File"}
            action={
              doc.hasGenerated && canUpload ? (
                <Button variant="ghost" size="sm" className={PRESS} onClick={() => onFill(doc.entries ? entryId : null)}>
                  <PencilSimpleLineIcon weight={ICON_WEIGHT} />
                  Fill in app
                </Button>
              ) : null
            }
          >
            {latest?.url ? (
              <AttachmentCard file={versionFile(latest)} onOpen={() => setViewing(versionFile(latest))} />
            ) : doc.hasGenerated ? (
              <AttachmentCard file={generatedFile(doc)} onOpen={() => setViewing(generatedFile(doc))} />
            ) : (
              <p className="text-muted-foreground">No file yet.</p>
            )}
          </SheetSection>

          <SheetSection title="Version history" count={target.versions.length}>
            {target.versions.length === 0 ? (
              <p className="text-muted-foreground">No uploads yet.</p>
            ) : (
              <ul className={SHEET_LIST}>
                {target.versions.map((v, i) => (
                  <li key={v.id}>
                    <button
                      type="button"
                      onClick={() => v.url && setViewing(versionFile(v))}
                      className={cn(SHEET_ROW, "w-full cursor-pointer text-left")}
                    >
                      <FileIcon name={v.file} className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="flex-1 truncate font-medium">{v.file}</span>
                      {i === 0 ? <span className="text-[10px] text-muted-foreground">Latest</span> : null}
                      <span className="text-muted-foreground tabular-nums">{formatDate(v.date)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </SheetSection>

          <SheetSection title={target.versions.length ? "Re-upload" : "Upload"}>
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT}
              className="sr-only"
              onChange={(e) => {
                pick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            {!canUpload ? (
              <p className="text-muted-foreground">Add a {repeating === "week" ? "week" : "month"} first.</p>
            ) : file ? (
              <div className="flex items-center gap-2 rounded-lg bg-sky-500/10 px-3 py-2.5">
                <FileIcon name={file.name} className="size-4 shrink-0 text-sky-700 dark:text-sky-300" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{file.name}</span>
                  <span className="text-muted-foreground">{kb(file.size)}</span>
                </span>
                <Button variant="ghost" size="icon-sm" aria-label="Remove file" onClick={() => setFile(null)}>
                  <XIcon weight="bold" />
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  pick(e.dataTransfer.files[0]);
                }}
                className={cn(
                  "flex cursor-pointer flex-col items-center gap-1.5 rounded-lg bg-muted/50 px-3 py-6 text-center transition-[background-color,transform] duration-150 ease-out active:scale-[0.99] [@media(hover:hover)]:hover:bg-muted",
                  dragging && "bg-sky-500/10",
                )}
              >
                <UploadSimpleIcon weight={ICON_WEIGHT} className="size-5 text-muted-foreground" />
                <span className="font-medium">Drop a file or click to browse</span>
                <span className="text-muted-foreground">{UPLOAD_HINT}</span>
              </button>
            )}
          </SheetSection>
        </SheetBody>

        <SheetFooter>
          <Button variant="ghost" className={PRESS} onClick={onClose}>
            Close
          </Button>
          <Button
            className={PRESS}
            disabled={!file || !canUpload}
            onClick={() => {
              if (!file || !canUpload) return;
              onUpload(doc.id, doc.entries ? entryId : null, file);
              setFile(null);
            }}
          >
            <UploadSimpleIcon weight={ICON_WEIGHT} />
            Upload
          </Button>
        </SheetFooter>
      </SheetContent>
      <DocumentViewer file={viewing} onClose={() => setViewing(null)} />
    </Sheet>
  );
}
