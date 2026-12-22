"use client";

import { api } from "@internium/backend/convex/_generated/api";
import { Button } from "@internium/ui/components/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@internium/ui/components/sheet";
import {
  CalendarDotsIcon,
  CaretRightIcon,
  ClipboardTextIcon,
  FileDocIcon,
  FilePdfIcon,
  FileTextIcon,
  HandshakeIcon,
  type Icon,
  NotebookIcon,
  PencilSimpleLineIcon,
  SignatureIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import { useMutation } from "convex/react";
import type { FunctionArgs } from "convex/server";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AdminPage,
  formatDate,
  PRESS,
  SURFACE,
} from "@/components/admin/admin-table";
import { DocumentFillForm } from "@/components/documents/document-fill-form";
import { DocumentReader } from "@/components/documents/document-viewer";
import {
  SHEET_LIST,
  SHEET_ROW,
  SheetBody,
  SheetSection,
} from "@/components/sheet-section";
import { StatusBadge } from "@/components/status-badge";
import { PeriodPicker } from "@/components/student/period-picker";
import type { FieldValues } from "@/constants/document-fields";
import { ICON_WEIGHT } from "@/constants/navigation";
import {
  type DocEntry,
  type DocVersion,
  type StudentDocStatus,
  type StudentDocument,
  UPLOAD_HINT,
} from "@/constants/student";
import { useRetained } from "@/hooks/use-retained";
import { useStudentWorkspace } from "@/hooks/use-student-workspace";
import type { ViewerFile } from "@/lib/document-files";
import {
  catalogItem,
  periodLabel,
  templateUrl,
  toConvexType,
} from "@/lib/student-documents";
import { studentError } from "@/lib/student-error";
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

export function versionFile(v: DocVersion): ViewerFile {
  return { name: v.file, url: v.url ?? "", meta: `${v.size} · ${formatDate(v.date)}` };
}

type DocId = StudentDocument["id"];

export function StudentDocuments() {
  const { ready, documents, me, company } = useStudentWorkspace();
  const generateUploadUrl = useMutation(api.student.generateUploadUrl);
  const saveDocument = useMutation(api.student.saveDocument);
  const saveDraft = useMutation(api.student.saveDraft);

  const [openId, setOpenId] = useState<string | null>(null);
  // Wait for saved values, so the form never opens blank over an existing draft.
  const open = ready ? (documents.find((d) => d.id === openId) ?? null) : null;
  const shown = useRetained(open);

  useEffect(() => {
    const doc = new URLSearchParams(window.location.search).get("doc");
    if (doc) setOpenId(doc);
  }, []);

  const prefill: FieldValues = {
    studentName: me?.name ?? "",
    birthDate: me?.birthDate ?? "",
    schoolYear: me?.schoolYear ?? "",
    company: company?.name ?? "",
    representative: company?.contact ?? "",
  };

  async function send(id: DocId, period: string | null, file: File, values?: FieldValues) {
    const postUrl = await generateUploadUrl();
    const result = await fetch(postUrl, {
      method: "POST",
      headers: { "Content-Type": file.type || "application/octet-stream" },
      body: file,
    });
    if (!result.ok) throw new Error("Upload failed");
    const { storageId } = (await result.json()) as { storageId: string };
    await saveDocument({
      type: toConvexType(id),
      period: period ?? undefined,
      storageId: storageId as FunctionArgs<typeof api.student.saveDocument>["storageId"],
      name: file.name,
      values,
    });
  }

  async function upload(id: DocId, period: string | null, file: File) {
    try {
      await send(id, period, file);
      toast.success("Uploaded", { description: `${file.name} was sent to your teacher for review.` });
    } catch (error) {
      studentError(error);
    }
  }

  /** Resolves to whether the document was submitted. */
  async function submitFilled(id: DocId, period: string | null, values: FieldValues) {
    const { label } = catalogItem(id);
    try {
      const { fillDocument, WORD_MIME } = await import("@/lib/fill-document");
      const response = await fetch(templateUrl(id));
      if (!response.ok) throw new Error("Could not load the document template");
      const blob = await fillDocument(await response.arrayBuffer(), values);
      await send(id, period, new File([blob], `${label}.docx`, { type: WORD_MIME }), values);
      toast.success("Submitted", { description: `${label} was sent to your teacher for review.` });
      return true;
    } catch (error) {
      studentError(error);
      return false;
    }
  }

  function persistDraft(id: DocId, period: string | null, values: FieldValues) {
    saveDraft({ type: toConvexType(id), period: period ?? undefined, values }).catch(studentError);
  }

  return (
    <AdminPage title="My Documents" description="Fill in or upload each document and follow its review.">
      <ul className={cn(SURFACE, "flex flex-col rounded-xl p-1.5 ring-1")}>
        {documents.map((d) => (
          <li key={d.id}>
            <button
              type="button"
              onClick={() => setOpenId(d.id)}
              className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2.5 text-left text-xs outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring/50 active:bg-muted [@media(hover:hover)]:hover:bg-muted/50"
            >
              <DocTypeTile id={d.id} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate font-medium">{d.label}</span>
                <span className="truncate text-muted-foreground">
                  {d.updatedAt ? `Updated ${formatDate(d.updatedAt)}` : d.description}
                </span>
              </span>
              <StatusBadge status={d.status} />
              <CaretRightIcon weight="bold" className="size-3 shrink-0 text-muted-foreground" />
            </button>
          </li>
        ))}
      </ul>

      {shown ? (
        <DocumentSheet
          key={shown.id}
          doc={shown}
          open={open !== null}
          prefill={prefill}
          onClose={() => setOpenId(null)}
          onUpload={upload}
          onSubmit={submitFilled}
          onSaveDraft={persistDraft}
        />
      ) : null}
    </AdminPage>
  );
}

type View = { mode: "overview" } | { mode: "fill" } | { mode: "read"; file: ViewerFile };
const OVERVIEW: View = { mode: "overview" };

const HINTS: Record<StudentDocStatus, string> = {
  missing: UPLOAD_HINT,
  generated: UPLOAD_HINT,
  uploaded: "Waiting for your teacher. You can still send a new version.",
  returned: "Your teacher returned this. Read the comments, then send a new version.",
  approved: "Your teacher approved this. Nothing left to do.",
};

/** One sheet per document. Filling and reading replace its content instead of stacking another layer. */
function DocumentSheet({
  doc,
  open,
  prefill,
  onClose,
  onUpload,
  onSubmit,
  onSaveDraft,
}: {
  doc: StudentDocument;
  open: boolean;
  prefill: FieldValues;
  onClose: () => void;
  onUpload: (id: DocId, period: string | null, file: File) => Promise<void>;
  onSubmit: (id: DocId, period: string | null, values: FieldValues) => Promise<boolean>;
  onSaveDraft: (id: DocId, period: string | null, values: FieldValues) => void;
}) {
  const { repeating } = catalogItem(doc.id);
  const [period, setPeriod] = useState<string | null>(null);
  const [view, setView] = useState<View>(OVERVIEW);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  /** Edits not saved yet; null when there is nothing to keep. */
  const draft = useRef<FieldValues | null>(null);

  const target: Pick<DocEntry, "status" | "versions" | "comments" | "values"> | null = !repeating
    ? doc
    : period
      ? (doc.entries?.find((e) => e.id === period) ?? { status: "missing", versions: [], comments: [] })
      : null;
  const locked = busy || !target || target.status === "approved";

  function back() {
    if (draft.current) onSaveDraft(doc.id, period, draft.current);
    draft.current = null;
    setView(OVERVIEW);
  }

  function close() {
    if (draft.current) onSaveDraft(doc.id, period, draft.current);
    draft.current = null;
    onClose();
  }

  function pick(file: File | undefined) {
    if (!file) return;
    if (!/\.(pdf|docx?)$/i.test(file.name)) {
      toast.error("Only PDF or Word files can be uploaded");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("That file is larger than 10 MB");
      return;
    }
    setBusy(true);
    onUpload(doc.id, period, file).finally(() => setBusy(false));
  }

  function submit(values: FieldValues) {
    setBusy(true);
    onSubmit(doc.id, period, values)
      .then((sent) => {
        if (!sent) return;
        draft.current = null;
        setView(OVERVIEW);
      })
      .finally(() => setBusy(false));
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && close()}
      onOpenChangeComplete={(o) => {
        if (o) return;
        setView(OVERVIEW);
        setPeriod(null);
      }}
    >
      <SheetContent
        showCloseButton={view.mode !== "read"}
        className={cn(view.mode !== "overview" && "data-[side=right]:sm:max-w-[min(900px,90vw)]")}
      >
        {view.mode === "fill" ? (
          <DocumentFillForm
            id={doc.id}
            title={repeating && period ? `${doc.label} · ${periodLabel(repeating, period)}` : doc.label}
            initial={{ ...prefill, ...target?.values }}
            busy={busy}
            onChange={(values) => {
              draft.current = values;
            }}
            onBack={back}
            onSubmit={submit}
          />
        ) : view.mode === "read" ? (
          <DocumentReader file={view.file} closing={!open} onBack={back} onClose={close} />
        ) : (
          <>
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                {doc.label}
                {target ? <StatusBadge status={target.status} /> : null}
              </SheetTitle>
              <SheetDescription>
                {doc.description}
                {doc.deadline ? ` · Due ${formatDate(doc.deadline)}` : ""}
              </SheetDescription>
            </SheetHeader>

            <SheetBody>
              <div className="flex flex-col gap-2">
                {repeating ? (
                  <PeriodPicker kind={repeating} value={period} entries={doc.entries ?? []} onChange={setPeriod} />
                ) : null}
                <div className="grid grid-cols-2 gap-2">
                  <Button size="lg" className={PRESS} disabled={locked} onClick={() => setView({ mode: "fill" })}>
                    <PencilSimpleLineIcon weight={ICON_WEIGHT} />
                    Fill in
                  </Button>
                  <Button
                    variant="outline"
                    size="lg"
                    className={PRESS}
                    disabled={locked}
                    onClick={() => inputRef.current?.click()}
                  >
                    <UploadSimpleIcon weight={ICON_WEIGHT} />
                    {busy ? "Uploading…" : "Upload file"}
                  </Button>
                </div>
                <input
                  ref={inputRef}
                  type="file"
                  accept={ACCEPT}
                  hidden
                  onChange={(e) => {
                    pick(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <p className="text-muted-foreground">
                  {target ? HINTS[target.status] : `Select a ${repeating} to start.`}
                </p>
              </div>

              {target ? (
                <>
                  <SheetSection title="Versions" count={target.versions.length}>
                    {target.versions.length === 0 ? (
                      <p className="text-muted-foreground">Nothing sent yet.</p>
                    ) : (
                      <ul className={SHEET_LIST}>
                        {target.versions.map((v, i) => (
                          <li key={v.id}>
                            <button
                              type="button"
                              onClick={() => setView({ mode: "read", file: versionFile(v) })}
                              className={cn(SHEET_ROW, "w-full cursor-pointer text-left")}
                            >
                              <FileIcon name={v.file} className="size-3.5 shrink-0 text-muted-foreground" />
                              <span className="flex-1 truncate font-medium">{v.file}</span>
                              {i === 0 ? <span className="text-muted-foreground">Latest</span> : null}
                              <span className="text-muted-foreground tabular-nums">{formatDate(v.date)}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </SheetSection>

                  <SheetSection title="Comments" count={target.comments.length}>
                    {target.comments.length === 0 ? (
                      <p className="text-muted-foreground">No comments yet.</p>
                    ) : (
                      target.comments.map((c) => (
                        <figure key={c.id} className="flex flex-col gap-1 rounded-lg bg-muted/50 px-3 py-2.5">
                          <blockquote className="leading-relaxed break-words whitespace-pre-wrap">{c.body}</blockquote>
                          <figcaption className="text-[11px] text-muted-foreground">
                            {c.author} · {formatDate(c.date)}
                          </figcaption>
                        </figure>
                      ))
                    )}
                  </SheetSection>
                </>
              ) : null}
            </SheetBody>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
