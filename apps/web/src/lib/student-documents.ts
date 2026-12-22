import type {
  DocComment,
  DocEntry,
  StudentDocStatus,
  StudentDocument,
} from "@/constants/student";
import { dateFormat } from "@/lib/date-format";

export const CONVEX_DOC_TYPES = [
  "agreement",
  "plan",
  "diary",
  "evaluation",
  "certificate",
] as const;

export type ConvexDocType = (typeof CONVEX_DOC_TYPES)[number];

export const STUDENT_DOC_CATALOG = [
  {
    id: "contract",
    type: "agreement",
    label: "Contract",
    description: "Three-party internship contract",
    repeating: false,
  },
  {
    id: "monthly-notebook",
    type: "diary",
    label: "Monthly Notebook",
    description: "One notebook per month of practice",
    repeating: "month",
  },
  {
    id: "yearly-program",
    type: "plan",
    label: "Yearly Program",
    description: "Goals and tasks for the school year",
    repeating: false,
  },
  {
    id: "weekly-report",
    type: "evaluation",
    label: "Weekly Report",
    description: "A short report every week",
    repeating: "week",
  },
  {
    id: "mou",
    type: "certificate",
    label: "MoU",
    description: "Memorandum of understanding",
    repeating: false,
  },
] as const satisfies readonly {
  id: StudentDocument["id"];
  type: ConvexDocType;
  label: string;
  description: string;
  repeating: false | "month" | "week";
}[];

export type StudentFileView = {
  id: string;
  type: ConvexDocType;
  period?: string;
  status: Exclude<StudentDocStatus, "missing">;
  name: string;
  comment?: string;
  comments: DocComment[];
  deadline?: string;
  updatedAt: string;
  values?: Record<string, string | boolean>;
  url: string;
  versions: StudentDocument["versions"];
};

const byStudentId = new Map(
  STUDENT_DOC_CATALOG.map((item) => [item.id, item] as const),
);
const byConvexType = new Map(
  STUDENT_DOC_CATALOG.map((item) => [item.type, item] as const),
);

export function toConvexType(id: StudentDocument["id"]): ConvexDocType {
  return byStudentId.get(id)!.type;
}

export function templateUrl(id: StudentDocument["id"]) {
  return `/templates/${id}.docx`;
}

export function periodLabel(kind: "month" | "week", period: string) {
  if (kind === "month" && /^\d{4}-\d{2}$/.test(period)) {
    const [year, month] = period.split("-").map(Number);
    return dateFormat({ month: "long", year: "numeric" }).format(
      new Date(year, month - 1, 1),
    );
  }
  if (kind === "week") {
    const match = /^(\d{4})-W(\d{2})$/.exec(period);
    if (match) return `Week ${Number(match[2])} · ${match[1]}`;
  }
  return period;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The month (`2026-10`) or ISO week (`2026-W43`) a date falls in. */
export function periodOf(kind: "month" | "week", date: Date) {
  const year = date.getFullYear();
  const month = date.getMonth();
  if (kind === "month") return `${year}-${pad(month + 1)}`;
  // An ISO week belongs to the year of its Thursday.
  const thursday = new Date(
    year,
    month,
    date.getDate() + 4 - (date.getDay() || 7),
  );
  const isoYear = thursday.getFullYear();
  const dayOfYear =
    (Date.UTC(isoYear, thursday.getMonth(), thursday.getDate()) -
      Date.UTC(isoYear, 0, 1)) /
    86_400_000;
  return `${isoYear}-W${pad(Math.floor(dayOfYear / 7) + 1)}`;
}

/** Weeks whose Thursday is in the month, so every week is listed under exactly one month. */
export function weeksOfMonth(year: number, month: number) {
  const weeks: { period: string; start: Date; end: Date }[] = [];
  const days = new Date(year, month + 1, 0).getDate();
  for (let day = 1; day <= days; day++) {
    const date = new Date(year, month, day);
    if (date.getDay() !== 4) continue;
    weeks.push({
      period: periodOf("week", date),
      start: new Date(year, month, day - 3),
      end: new Date(year, month, day + 3),
    });
  }
  return weeks;
}

export function rollupStatus(statuses: StudentDocStatus[]): StudentDocStatus {
  if (statuses.length === 0) return "missing";
  if (statuses.includes("returned")) return "returned";
  if (statuses.includes("missing")) return "missing";
  if (statuses.includes("generated")) return "generated";
  if (statuses.includes("uploaded")) return "uploaded";
  return "approved";
}

function versionsOf(file: StudentFileView) {
  return file.versions.filter((v) => v.url);
}

/** Older rows only stored the latest return comment, without an author. */
function commentsOf(file: StudentFileView): DocComment[] {
  if (file.comments.length > 0 || !file.comment) return file.comments;
  return [
    {
      id: "comment",
      author: "Teacher",
      date: file.updatedAt,
      body: file.comment,
    },
  ];
}

function entryFrom(
  kind: "month" | "week",
  file: StudentFileView,
): DocEntry {
  const period = file.period ?? file.id;
  return {
    id: period,
    label: file.period ? periodLabel(kind, file.period) : period,
    status: file.status,
    updatedAt: file.updatedAt,
    comment: file.comment,
    comments: commentsOf(file),
    versions: versionsOf(file),
    values: file.values,
  };
}

export function buildStudentDocuments(
  files: StudentFileView[],
): StudentDocument[] {
  const grouped = Map.groupBy(files, (file) => file.type);
  return STUDENT_DOC_CATALOG.map((item) => {
    const rows = (grouped.get(item.type) ?? []).toSorted((a, b) =>
      (a.period ?? "").localeCompare(b.period ?? ""),
    );
    if (item.repeating) {
      const entries = rows.map((file) => entryFrom(item.repeating, file));
      const latest = entries.reduce<string | undefined>(
        (max, entry) =>
          entry.updatedAt && (!max || entry.updatedAt > max)
            ? entry.updatedAt
            : max,
        undefined,
      );
      const deadline = rows
        .filter((file) => file.deadline && file.status !== "approved")
        .map((file) => file.deadline!)
        .toSorted()[0];
      const returned = entries.find((entry) => entry.comment);
      return {
        id: item.id,
        label: item.label,
        description: item.description,
        status: rollupStatus(entries.map((entry) => entry.status)),
        updatedAt: latest,
        deadline,
        hasGenerated: true,
        comment: returned?.comment,
        comments: [],
        versions: [],
        entries,
      };
    }
    const file = rows[0];
    return {
      id: item.id,
      label: item.label,
      description: item.description,
      status: file?.status ?? "missing",
      updatedAt: file?.updatedAt,
      deadline: file?.deadline,
      hasGenerated: true,
      comment: file?.comment,
      comments: file ? commentsOf(file) : [],
      versions: file ? versionsOf(file) : [],
      values: file?.values,
    };
  });
}

export function catalogItem(id: StudentDocument["id"]) {
  return byStudentId.get(id)!;
}

export function catalogByType(type: ConvexDocType) {
  return byConvexType.get(type)!;
}
