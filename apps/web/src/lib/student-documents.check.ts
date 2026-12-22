import {
  buildStudentDocuments,
  periodLabel,
  periodOf,
  rollupStatus,
  toConvexType,
  type StudentFileView,
  weeksOfMonth,
} from "./student-documents";

const empty: StudentFileView["versions"] = [];

function file(
  type: StudentFileView["type"],
  status: StudentFileView["status"],
  period?: string,
): StudentFileView {
  return {
    id: `${type}:${period ?? ""}`,
    type,
    period,
    status,
    name: type,
    comment: status === "returned" ? "Add hours" : undefined,
    comments: [],
    updatedAt: "2026-10-01",
    url: "",
    versions: empty,
  };
}

const docs = buildStudentDocuments([
  file("agreement", "uploaded"),
  file("diary", "returned", "2026-10"),
  file("diary", "generated", "2026-11"),
]);

const contract = docs.find((d) => d.id === "contract");
const notebook = docs.find((d) => d.id === "monthly-notebook");
const mou = docs.find((d) => d.id === "mou");

if (toConvexType("contract") !== "agreement") throw new Error("type map");
if (contract?.status !== "uploaded") throw new Error("single file status");
if (notebook?.entries?.length !== 2) throw new Error("diary entries");
if (notebook?.status !== "returned") throw new Error("rollup returned");
if (notebook?.entries?.[0]?.comments[0]?.body !== "Add hours")
  throw new Error("legacy return comment");
if (mou?.status !== "missing") throw new Error("missing type");
if (periodLabel("month", "2026-10") !== "October 2026")
  throw new Error("month label");
if (periodLabel("week", "2026-W43") !== "Week 43 · 2026")
  throw new Error("week label");
if (rollupStatus([]) !== "missing") throw new Error("empty rollup");

if (periodOf("month", new Date(2026, 0, 31)) !== "2026-01")
  throw new Error("month period");
if (periodOf("week", new Date(2026, 11, 21)) !== "2026-W52")
  throw new Error("week period");
if (periodOf("week", new Date(2027, 0, 3)) !== "2026-W53")
  throw new Error("week 53 crosses the year");
if (periodOf("week", new Date(2024, 11, 30)) !== "2025-W01")
  throw new Error("week 1 starts in december");
const december = weeksOfMonth(2026, 11);
if (december.length !== 5 || december[4]?.period !== "2026-W53")
  throw new Error("weeks of month");
if (december[0]?.start.getDate() !== 30 || december[0]?.end.getDate() !== 6)
  throw new Error("week range");

console.log("student-documents.check ok");
