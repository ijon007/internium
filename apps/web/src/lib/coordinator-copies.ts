import JSZip from "jszip";
import type {
  ClassGroup,
  Company,
  DocumentType,
  Student,
} from "@/constants/coordinator";
import { fillDocument } from "@/lib/fill-document";
import { catalogByType, templateUrl } from "@/lib/student-documents";

export async function generateCopies(
  template: { id: DocumentType; label: string },
  students: Student[],
  classes: ClassGroup[],
  companies: Company[],
) {
  if (!students.length) throw new Error("No students selected");
  const response = await fetch(templateUrl(catalogByType(template.id).id));
  if (!response.ok) throw new Error("Template unavailable");
  const source = await response.arrayBuffer();
  const archive = new JSZip();
  const month = new Date().toLocaleString("en", { month: "long" });
  for (const [index, student] of students.entries()) {
    const group = classes.find((c) => c.id === student.classId);
    const company = companies.find((c) => c.id === student.companyId);
    const blob = await fillDocument(source, {
      studentName: student.name,
      birthDate: student.birthDate || "",
      schoolYear: group?.year ?? "",
      company: company?.name ?? "",
      representative: company?.contact ?? "",
      month,
    });
    const studentName = student.name
      .replace(/[^\p{L}\p{M}\p{N} .'-]/gu, "-")
      .slice(0, 100);
    const name = template.label + " - " + studentName + ".docx";
    if (students.length === 1) return { name, blob };
    archive.file(index + 1 + " - " + name, await blob.arrayBuffer());
  }
  return {
    name: template.label + ".zip",
    blob: await archive.generateAsync({ type: "blob" }),
  };
}
