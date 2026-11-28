export function parseStudentCsv(source: string) {
  const lines: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const text = source.replace(/^\uFEFF/, "");
  const delimiter = text.split(/\r?\n/, 1)[0]?.includes(";") ? ";" : ",";
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && char === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (!quoted && (char === "\r" || char === "\n")) {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field.trim());
      if (row.some(Boolean)) lines.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error("The CSV contains an unclosed quoted field.");
  row.push(field.trim());
  if (row.some(Boolean)) lines.push(row);
  const headers = lines.shift()?.map((value) => value.toLowerCase()) ?? [];
  const nameIndex = headers.indexOf("name");
  const emailIndex = headers.indexOf("email");
  const classIndex = headers.indexOf("class");
  if (nameIndex < 0 || emailIndex < 0 || classIndex < 0) {
    throw new Error("Include name, email, and class columns in the CSV.");
  }
  if (lines.length < 1 || lines.length > 250) {
    throw new Error("Import 1 to 250 students at a time.");
  }
  const seen = new Set<string>();
  return lines.map((line, index) => {
    const name = line[nameIndex];
    const email = line[emailIndex]?.toLowerCase();
    if (
      !name ||
      !email ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      seen.has(email)
    ) {
      throw new Error(
        `Check the name or email on row ${index + 2}. Follow each student with a unique email.`,
      );
    }
    seen.add(email);
    return { name, email, className: line[classIndex] ?? "" };
  });
}
