import JSZip from "jszip";
import type { FieldValues } from "@/constants/document-fields";

export const WORD_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function fieldText(value: string | boolean | undefined) {
  const text =
    typeof value === "boolean" ? (value ? "Yes" : "No") : (value ?? "");
  return (
    text
      // biome-ignore lint/suspicious/noControlCharactersInRegex: XML disallows these control characters.
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replace(/\r\n?|\n/g, '</w:t><w:br/><w:t xml:space="preserve">')
  );
}

export async function fillDocument(template: ArrayBuffer, values: FieldValues) {
  const zip = await JSZip.loadAsync(template);
  const path = "word/document.xml";
  const xml = await zip.file(path)?.async("string");
  if (!xml || !/{{[\w.-]+}}/.test(xml))
    throw new Error("Invalid document template");
  const filled = xml.replace(/{{([\w.-]+)}}/g, (_, key: string) =>
    fieldText(Object.hasOwn(values, key) ? values[key] : undefined),
  );
  zip.file(path, filled);
  return zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    mimeType: WORD_MIME,
  });
}
