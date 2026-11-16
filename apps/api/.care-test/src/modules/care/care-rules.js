"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.version = version;
exports.content = content;
exports.validateIssue = validateIssue;
exports.validateAllergies = validateAllergies;
exports.reportType = reportType;
exports.safeName = safeName;
exports.canonical = canonical;
const common_1 = require("@nestjs/common");
function version(actual, expected) {
    if (actual !== expected)
        throw new common_1.ConflictException("This record changed. Reload before retrying; your unsaved input has been preserved.");
}
function content(dto) {
    if (dto.kind === "MEDICATION") {
        if (!dto.medication || dto.investigation)
            throw new common_1.BadRequestException("Medication details required; investigation details are not allowed.");
        return { ...dto.medication };
    }
    if (!dto.investigation || dto.medication)
        throw new common_1.BadRequestException("Investigation details required; medication details are not allowed.");
    return { ...dto.investigation };
}
function validateIssue(kind, data, reviewed) {
    if (!reviewed)
        throw new common_1.BadRequestException("Review the order and patient allergies before issuing.");
    const required = kind === "MEDICATION"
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
    if (required.some((k) => typeof data[k] !== "string" || !String(data[k]).trim()))
        throw new common_1.BadRequestException("Complete all prescribing fields or the investigation indication before issuing.");
    if (kind === "MEDICATION" &&
        (!(typeof data.quantity === "number") || data.quantity <= 0))
        throw new common_1.BadRequestException("Enter the quantity to dispense.");
}
function validateAllergies(dto) {
    if ((dto.status === "RECORDED") !== dto.entries.length > 0)
        throw new common_1.BadRequestException("Recorded allergies need at least one entry; other statuses require an empty list.");
    const keys = dto.entries.map((e) => e.substance.toLowerCase());
    if (new Set(keys).size !== keys.length)
        throw new common_1.BadRequestException("Duplicate allergy substance.");
}
function reportType(file) {
    if (!file || !file.buffer.length || file.buffer.length > 8 * 1024 * 1024)
        throw new common_1.BadRequestException("Attach a PDF, PNG or JPEG report up to 8 MiB.");
    const b = file.buffer;
    if (b.subarray(0, 5).toString() === "%PDF-")
        return { mime: "application/pdf", ext: "pdf" };
    if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
        return { mime: "image/png", ext: "png" };
    if (b[0] === 255 && b[1] === 216 && b[2] === 255)
        return { mime: "image/jpeg", ext: "jpg" };
    throw new common_1.BadRequestException("File content must be PDF, PNG or JPEG.");
}
function safeName(name, ext) {
    return ((name
        .replace(/^.*[\\/]/, "")
        .replace(/[^a-zA-Z0-9 ._-]/g, "_")
        .replace(/\.[^.]*$/, "")
        .slice(0, 160) || "report") +
        "." +
        ext);
}
function canonical(value) {
    if (Array.isArray(value))
        return "[" + value.map(canonical).join(",") + "]";
    if (value && typeof value === "object")
        return ("{" +
            Object.entries(value)
                .filter(([, v]) => v !== undefined)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([k, v]) => JSON.stringify(k) + ":" + canonical(v))
                .join(",") +
            "}");
    return JSON.stringify(value);
}
