export type Medication = {
  pharmacyProductId?: string;
  name: string;
  strength: string;
  form: string;
  dose: string;
  route: string;
  frequency: string;
  duration: string;
  quantity?: number;
  quantityUnit: string;
  instructions: string;
};
export type Investigation = {
  name: string;
  indication: string;
  priority: "ROUTINE" | "URGENT";
  instructions: string;
};
export type ReportFile = {
  id: string;
  name: string;
  mime: string;
  size: number;
  status: string;
  uploadedBy: string;
  createdAt: string;
};
export type PharmacyFulfillment = {orderId:string;issuedMilli:number;status:string;reason:string;updatedAt:string;actorId:string;productId?:string|null};
export type Order = {
  pharmacyFulfillment?: PharmacyFulfillment|null;
  id: string;
  kind: string;
  status: string;
  version: number;
  requestId: string;
  content: Medication | Investigation;
  reports: ReportFile[];
  events?: {
    id: string;
    version: number;
    action: string;
    actorName: string;
    createdAt: string;
    snapshot: unknown;
  }[];
};
export type Allergy = { substance: string; reaction: string; severity: string };
export type AllergyProfile = {
  status: string;
  version: number;
  entries: Allergy[];
  events: {
    id: string;
    actorName: string;
    createdAt: string;
    snapshot: unknown;
  }[];
};
export const blankMedication = (): Medication => ({
  name: "",
  strength: "",
  form: "",
  dose: "",
  route: "",
  frequency: "",
  duration: "",
  quantityUnit: "",
  instructions: "",
});
export const blankInvestigation = (): Investigation => ({
  name: "",
  indication: "",
  priority: "ROUTINE",
  instructions: "",
});
export const carePath = (org: string, id: string) =>
  `/organizations/${org}/encounters/${id}/care`;
export const careError = (e: unknown) =>
  e instanceof Error ? e.message : "Request failed.";
// Only arithmetic for fixed, countable units. Never infer a regimen from prose.
export function calculateQuantity(units: number, perDay: number, days: number) {
  if (
    ![units, perDay, days].every((n) => Number.isFinite(n) && n > 0) ||
    !Number.isInteger(perDay) ||
    !Number.isInteger(days)
  )
    return null;
  const q = units * perDay * days;
  return q <= 100000 ? Math.round(q * 1000) / 1000 : null;
}
