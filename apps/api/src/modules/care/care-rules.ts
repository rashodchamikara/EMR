import { BadRequestException, ConflictException } from "@nestjs/common";
import type { AllergyDto, OrderDto } from "./care.dto";
export interface IncomingFile {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}
export function version(actual: number, expected: number) {
  if (actual !== expected)
    throw new ConflictException(
      "This record changed. Reload before retrying; your unsaved input has been preserved.",
    );
}
export function content(dto: OrderDto) {
  if (dto.kind === "MEDICATION") {
    if (!dto.medication || dto.investigation)
      throw new BadRequestException(
        "Medication details required; investigation details are not allowed.",
      );
    return { ...dto.medication };
  }
  if (!dto.investigation || dto.medication)
    throw new BadRequestException(
      "Investigation details required; medication details are not allowed.",
    );
  return { ...dto.investigation };
}
export function validateIssue(
  kind: string,
  data: Record<string, unknown>,
  reviewed: boolean,
) {
  if (!reviewed)
    throw new BadRequestException(
      "Review the order and patient allergies before issuing.",
    );
  const required =
    kind === "MEDICATION"
      ? [
          "name",
          "strength",
          "form",
          "dose",
          "route",
          "frequency",
          "duration",
          "quantityUnit",
        ]
      : ["name", "indication"];
  if (
    required.some((k) => typeof data[k] !== "string" || !String(data[k]).trim())
  )
    throw new BadRequestException(
      "Complete all prescribing fields or the investigation indication before issuing.",
    );
  if (
    kind === "MEDICATION" &&
    (!(typeof data.quantity === "number") || data.quantity <= 0)
  )
    throw new BadRequestException("Enter the quantity to dispense.");
}
export function validateAllergies(dto: AllergyDto) {
  if ((dto.status === "RECORDED") !== dto.entries.length > 0)
    throw new BadRequestException(
      "Recorded allergies need at least one entry; other statuses require an empty list.",
    );
  const keys = dto.entries.map((e) => e.substance.toLowerCase());
  if (new Set(keys).size !== keys.length)
    throw new BadRequestException("Duplicate allergy substance.");
}
export function reportType(file: IncomingFile | undefined) {
  if (!file || !file.buffer.length || file.buffer.length > 8 * 1024 * 1024)
    throw new BadRequestException(
      "Attach a PDF, PNG or JPEG report up to 8 MiB.",
    );
  const b = file.buffer;
  if (b.subarray(0, 5).toString() === "%PDF-")
    return { mime: "application/pdf", ext: "pdf" };
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return { mime: "image/png", ext: "png" };
  if (b[0] === 255 && b[1] === 216 && b[2] === 255)
    return { mime: "image/jpeg", ext: "jpg" };
  throw new BadRequestException("File content must be PDF, PNG or JPEG.");
}
export function safeName(name: string, ext: string) {
  return (
    (name
      .replace(/^.*[\\/]/, "")
      .replace(/[^a-zA-Z0-9 ._-]/g, "_")
      .replace(/\.[^.]*$/, "")
      .slice(0, 160) || "report") +
    "." +
    ext
  );
}

export function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object")
    return (
      "{" +
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => JSON.stringify(k) + ":" + canonical(v))
        .join(",") +
      "}"
    );
  return JSON.stringify(value);
}
