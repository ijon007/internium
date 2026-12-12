import { attachmentKind, fileSizeLabel } from "@/utils/chat";

if (attachmentKind("report.pdf") !== "pdf") {
  throw new Error("pdf kind");
}
if (attachmentKind("photo.png", "image/png") !== "image") {
  throw new Error("image kind");
}
if (attachmentKind("hours.xlsx") !== "sheet") {
  throw new Error("sheet kind");
}
if (fileSizeLabel(2048) !== "2 KB") {
  throw new Error("size label");
}
