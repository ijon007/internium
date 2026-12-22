"use client";

import { api } from "@internium/backend/convex/_generated/api";
import { Accordion } from "@internium/ui/components/accordion";
import { Button } from "@internium/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@internium/ui/components/dialog";
import { Textarea } from "@internium/ui/components/textarea";
import {
  PaperPlaneRightIcon,
  SidebarSimpleIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useMutation } from "convex/react";
import type { FunctionArgs } from "convex/server";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { formatDate, PRESS } from "@/components/admin/admin-table";
import { DocumentReader } from "@/components/documents/document-viewer";
import {
  SHEET_LIST,
  SHEET_ROW,
  SheetAccordionSection,
} from "@/components/sheet-section";
import { StatusBadge } from "@/components/status-badge";
import { versionFile } from "@/components/student/student-documents";
import { StudentDocumentList } from "@/components/teacher/student-document-list";
import { ICON_WEIGHT } from "@/constants/navigation";
import type {
  ReviewComment,
  TeacherFile,
  TeacherStudent,
} from "@/constants/teacher";
import { useRetained } from "@/hooks/use-retained";
import { teacherError } from "@/lib/teacher-error";
import { cn } from "@/lib/utils";

type Action = ReviewComment["action"];

type ViewItem = {
  file: TeacherFile;
  student: Pick<TeacherStudent, "name" | "className" | "files">;
};

const ACTION_LABELS: Record<Action, string> = {
  commented: "Comment added",
  approved: "Approved",
  returned: "Returned",
};

/** One place to read, comment on and review everything a student submitted. */
export function DocumentDialog({
  item,
  onSelect,
  onClose,
  onReviewed,
  readOnly,
}: {
  item: ViewItem | null;
  onSelect: (fileId: string) => void;
  onClose: () => void;
  /** Runs after an approve or return, e.g. to open the next waiting document. */
  onReviewed?: () => void;
  /** View only: no comments, versions or review actions. */
  readOnly?: boolean;
}) {
  const shown = useRetained(item);
  const [open, setPanelOpen] = useState(true);
  const panelOpen = open && !readOnly;
  if (!shown) return null;
  const { file, student } = shown;

  return (
    <Dialog open={item !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="flex h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(1280px,95vw)]"
      >
        <DialogHeader className="shrink-0 flex-row items-center gap-3 border-b py-2 pr-3 pl-4">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <DialogTitle className="flex items-center gap-2">
              {file.label}
              <StatusBadge status={file.status} />
            </DialogTitle>
            <DialogDescription>
              {student.name} · {student.className || "—"}
              {file.uploadedAt
                ? ` · Uploaded ${formatDate(file.uploadedAt)}`
                : ""}
            </DialogDescription>
          </div>
          <div className="flex shrink-0 items-center">
            {readOnly ? null : (
              <Button
                variant="ghost"
                size="icon"
                aria-label={panelOpen ? "Hide comments" : "Show comments"}
                aria-pressed={panelOpen}
                className={cn(PRESS, "text-muted-foreground")}
                onClick={() => setPanelOpen((o) => !o)}
              >
                <SidebarSimpleIcon
                  weight={ICON_WEIGHT}
                  className="-scale-x-100"
                />
              </Button>
            )}
            <DialogClose
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(PRESS, "text-muted-foreground")}
                />
              }
            >
              <XIcon />
              <span className="sr-only">Close</span>
            </DialogClose>
          </div>
        </DialogHeader>
        <div
          className={cn(
            "grid min-h-0 flex-1 overflow-y-auto md:grid-rows-[minmax(0,1fr)] md:overflow-hidden md:transition-[grid-template-columns] md:duration-300 md:ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
            panelOpen
              ? "md:grid-cols-[14rem_minmax(0,1fr)_17rem]"
              : "md:grid-cols-[14rem_minmax(0,1fr)_0rem]",
            readOnly && "md:grid-cols-[14rem_minmax(0,1fr)]",
          )}
        >
          <nav
            aria-label={`Documents of ${student.name}`}
            className="flex flex-col overflow-y-auto border-b p-3 text-xs max-md:max-h-52 md:border-r md:border-b-0"
          >
            <StudentDocumentList
              student={student}
              activeId={file.id}
              compact
              onOpen={(f) => onSelect(f.id)}
            />
          </nav>
          {readOnly ? (
            <DocumentSection file={file} name={student.name} />
          ) : (
            <DocumentPane
              key={file.id}
              item={shown}
              panelOpen={panelOpen}
              onReviewed={onReviewed}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DocumentSection({
  file,
  name,
  versionId,
}: {
  file: TeacherFile;
  name: string;
  versionId?: string | null;
}) {
  const version =
    file.versions.find((v) => v.id === versionId) ?? file.versions[0];
  return (
    <section
      aria-label="Document"
      className="flex h-[60dvh] min-w-0 flex-col md:h-auto md:min-h-0"
    >
      {version ? (
        <DocumentReader key={version.id} file={versionFile(version)} />
      ) : (
        <p className="m-auto text-xs text-muted-foreground">
          {name.split(" ")[0]} has not submitted this yet.
        </p>
      )}
    </section>
  );
}

function DocumentPane({
  item: { file, student },
  panelOpen,
  onReviewed,
}: {
  item: ViewItem;
  panelOpen: boolean;
  onReviewed?: () => void;
}) {
  const addComment = useMutation(api.teacher.comment);
  const reviewDoc = useMutation(api.teacher.review);
  const [versionId, setVersionId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const version =
    file.versions.find((v) => v.id === versionId) ?? file.versions[0];
  const firstName = student.name.split(" ")[0];

  function submit(action: Action) {
    const comment = text.trim();
    if (action !== "approved" && !comment) {
      setInvalid(true);
      textRef.current?.focus();
      return;
    }
    const id = file.id as FunctionArgs<typeof api.teacher.review>["id"];
    setBusy(true);
    (action === "commented"
      ? addComment({ id, comment })
      : reviewDoc({ id, action, comment })
    )
      .then(() => {
        setText("");
        toast.success(ACTION_LABELS[action], {
          description: `${file.label} · ${student.name}`,
        });
        if (action !== "commented") onReviewed?.();
      }, teacherError)
      .finally(() => setBusy(false));
  }

  return (
    <>
      <DocumentSection file={file} name={student.name} versionId={versionId} />

      <aside
        inert={!panelOpen}
        className={cn(
          "flex min-w-0 flex-col overflow-hidden border-t text-xs transition-opacity duration-200 md:min-h-0 md:w-[17rem] md:border-t-0 md:border-l motion-reduce:transition-none",
          !panelOpen && "opacity-0 max-md:hidden",
        )}
      >
        <Accordion
          multiple
          defaultValue={["versions", "comments"]}
          className="gap-3 p-3 md:min-h-0 md:flex-1 md:overflow-y-auto"
        >
          {file.versions.length > 1 ? (
            <SheetAccordionSection
              value="versions"
              title="Versions"
              count={file.versions.length}
            >
              <ul className={SHEET_LIST}>
                {file.versions.map((v, i) => (
                  <li key={v.id}>
                    <button
                      type="button"
                      aria-current={v.id === version?.id || undefined}
                      onClick={() => setVersionId(v.id)}
                      className={cn(
                        SHEET_ROW,
                        "w-full cursor-pointer text-left",
                        v.id === version?.id && "bg-muted",
                      )}
                    >
                      <span className="flex-1 font-medium tabular-nums">
                        {formatDate(v.date)}
                      </span>
                      {i === 0 ? (
                        <span className="text-muted-foreground">Latest</span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </SheetAccordionSection>
          ) : null}
          <SheetAccordionSection
            value="comments"
            title="Comments"
            count={file.comments.length}
          >
            {file.comments.length === 0 ? (
              <p className="text-muted-foreground">No comments yet.</p>
            ) : (
              file.comments.toReversed().map((c) => (
                <figure
                  key={c.id}
                  className="flex flex-col gap-1 rounded-lg bg-muted/50 px-3 py-2.5"
                >
                  <blockquote className="leading-relaxed break-words whitespace-pre-wrap">
                    {c.body}
                  </blockquote>
                  <figcaption className="text-[11px] text-muted-foreground">
                    {c.author} · {formatDate(c.date)}
                    {c.action === "commented"
                      ? ""
                      : ` · ${ACTION_LABELS[c.action]}`}
                  </figcaption>
                </figure>
              ))
            )}
          </SheetAccordionSection>
        </Accordion>

        <div className="shrink-0 border-t p-3">
          <div
            className={cn(
              "rounded-lg border border-input bg-background transition-[box-shadow,border-color] duration-150 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30",
              invalid &&
                "border-destructive ring-2 ring-destructive/20 dark:border-destructive/50",
            )}
          >
            <Textarea
              ref={textRef}
              value={text}
              rows={2}
              aria-label="Comment"
              aria-invalid={invalid || undefined}
              onChange={(e) => {
                setText(e.target.value);
                setInvalid(false);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.shiftKey) return;
                e.preventDefault();
                submit("commented");
              }}
              placeholder={`Comment for ${firstName}`}
              className="max-h-32 min-h-12 rounded-lg border-0 bg-transparent px-2.5 py-2 shadow-none focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent"
            />
            {invalid ? (
              <p
                role="alert"
                className="px-2.5 pb-1 text-[11px] text-destructive"
              >
                Write a comment first.
              </p>
            ) : null}
            <div className="flex items-center gap-1 px-1.5 pb-1.5">
              {file.status === "uploaded" ? (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    className={PRESS}
                    disabled={busy}
                    onClick={() => submit("returned")}
                  >
                    Return
                  </Button>
                  <Button
                    size="sm"
                    className={PRESS}
                    disabled={busy}
                    onClick={() => submit("approved")}
                  >
                    Approve
                  </Button>
                </>
              ) : null}
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Send comment"
                className={cn(PRESS, "ml-auto")}
                disabled={busy || !text.trim()}
                onClick={() => submit("commented")}
              >
                <PaperPlaneRightIcon weight={ICON_WEIGHT} />
              </Button>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
