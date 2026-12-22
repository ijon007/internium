import {
  docsApproved,
  hasMissingDocs,
  reviewQueue,
  TEACHER_DOC_TYPES,
  typeStatus,
} from "@/constants/teacher";
import { type TeacherWorkspace, toTeacherStudents } from "./teacher-workspace";

const data = {
  me: { id: "t1", name: "Mira", email: "mira@internium.app" },
  classes: [{ id: "c1", name: "12A", year: "2026/27", archived: false }],
  students: [
    {
      id: "s1",
      email: "noah@internium.app",
      name: "Noah Keller",
      phone: "",
      classId: "c1",
      className: "12A",
      classYear: "2026/27",
      companyId: "co1",
      companyName: "Acme",
      companyAddress: "",
      mentor: { name: "Tom", email: "tom@acme.com", phone: "" },
      followed: true,
    },
  ],
  files: [
    {
      id: "d1",
      studentEmail: "noah@internium.app",
      type: "agreement" as const,
      status: "uploaded" as const,
      name: "contract.pdf",
      updatedAt: "2026-10-01",
      url: "https://example.com/contract.pdf",
      versions: [
        {
          id: "v1",
          file: "contract.pdf",
          size: "12 KB",
          date: "2026-10-01",
          url: "https://example.com/contract.pdf",
        },
      ],
      reviews: [],
    },
    {
      id: "d2",
      studentEmail: "noah@internium.app",
      type: "diary" as const,
      period: "2026-10",
      status: "returned" as const,
      name: "notebook",
      comment: "Add hours",
      updatedAt: "2026-10-24",
      url: "",
      versions: [],
      reviews: [],
    },
  ],
  absences: [
    {
      id: "a1",
      studentEmail: "noah@internium.app",
      date: "2026-10-21",
      hours: 8,
      excused: true,
      reason: "Sick",
      recordedBy: "Teacher" as const,
      recorder: "Mira",
    },
  ],
} as unknown as TeacherWorkspace;

const [student] = toTeacherStudents(data);
if (!student) throw new Error("student");
if (student.files[0]?.type !== "contract") throw new Error("type map");
if (student.files[1]?.label !== "Monthly Notebook · October 2026") {
  throw new Error(`period label: ${student.files[1]?.label}`);
}
if (student.files[1]?.comments[0]?.body !== "Add hours") {
  throw new Error("legacy comment");
}
if (docsApproved(student) !== 0) throw new Error("approved count");
if (typeStatus(student, "contract") !== "uploaded")
  throw new Error("type status");
if (!hasMissingDocs(student)) throw new Error("missing types");
const complete = TEACHER_DOC_TYPES.map((t) => ({
  ...student.files[0],
  type: t.id,
})) as typeof student.files;
if (hasMissingDocs({ ...student, files: complete }))
  throw new Error("nothing missing");
if (reviewQueue([student]).length !== 1) throw new Error("queue");
if (student.absences[0]?.recordedBy !== "Teacher") throw new Error("absence");

console.log("teacher-workspace.check ok");
