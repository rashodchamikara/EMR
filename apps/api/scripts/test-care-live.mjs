import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const base = (
  process.env.EMR_API_URL ?? "http://localhost:3000/api/v1"
).replace(/\/$/, "");
for (const k of ["EMR_ORG_ID", "EMR_ENCOUNTER_ID", "EMR_EMAIL", "EMR_PASSWORD"])
  if (!process.env[k]) throw Error("Missing " + k);
if (process.env.EMR_TEST_CONFIRM !== "FICTIONAL_PATIENT_ONLY")
  throw Error(
    "Set EMR_TEST_CONFIRM=FICTIONAL_PATIENT_ONLY for a dedicated synthetic IN_PROGRESS encounter. This creates retained test records.",
  );
let token = "";
async function req(path, method = "GET", body) {
  const form = body instanceof FormData;
  const r = await fetch(base + path, {
    method,
    headers: {
      ...(form ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? (form ? body : JSON.stringify(body)) : undefined,
  });
  return { status: r.status, body: await r.json().catch(() => null) };
}
async function ok(path, method = "GET", body) {
  const r = await req(path, method, body);
  assert.ok(
    r.status >= 200 && r.status < 300,
    `${method} ${path}: HTTP ${r.status} ${r.body?.message ?? ""}`,
  );
  return r.body;
}
token = (
  await ok("/auth/login", "POST", {
    email: process.env.EMR_EMAIL,
    password: process.env.EMR_PASSWORD,
  })
).accessToken;
const org = process.env.EMR_ORG_ID,
  id = process.env.EMR_ENCOUNTER_ID,
  session = await ok("/auth/switch-organization", "POST", {
    organizationId: org,
  });
token = session.accessToken;
const path = `/organizations/${org}/encounters/${id}/care`;
const encounter = await ok(`/organizations/${org}/encounters/${id}`);
assert.equal(
  encounter.status,
  "IN_PROGRESS",
  "Use a started synthetic encounter.",
);
assert.equal(
  (await ok(`${path}/orders`)).length,
  0,
  "Use an encounter with no orders.",
);
let o = await ok(`${path}/orders`, "POST", {
  expectedVersion: 0,
  requestId: randomUUID(),
  kind: "LAB",
  investigation: {
    name: "AUTOMATED TEST laboratory request",
    indication: "Synthetic test only",
    priority: "ROUTINE",
    instructions: "Do not perform clinical testing.",
  },
});
const original = { ...o };
const upload = (version) => {
  const form = new FormData();
  form.set("expectedVersion", String(version));
  form.set("requestId", randomUUID());
  form.set(
    "file",
    new Blob(["%PDF-1.4\n% Synthetic test fixture only\n%%EOF"], {
      type: "application/pdf",
    }),
    "test-report.pdf",
  );
  return form;
};
assert.equal(
  (await req(`${path}/orders/${o.id}/reports`, "POST", upload(o.version)))
    .status,
  409,
  "Draft must not accept report.",
);
o = await ok(`${path}/orders/${o.id}/action`, "POST", {
  expectedVersion: o.version,
  action: "ISSUE",
  reason: "",
  reviewed: true,
});
assert.equal(
  (
    await req(`${path}/orders/${o.id}`, "PUT", {
      expectedVersion: o.version,
      requestId: o.requestId,
      kind: o.kind,
      investigation: o.content,
    })
  ).status,
  409,
  "Issued item must be immutable.",
);
const concurrent = await Promise.all([
  req(`${path}/orders/${o.id}/reports`, "POST", upload(o.version)),
  req(`${path}/orders/${o.id}/reports`, "POST", upload(o.version)),
]);
assert.equal(
  concurrent.filter((r) => r.status >= 200 && r.status < 300).length,
  1,
  "Exactly one same-version upload should commit.",
);
assert.equal(concurrent.filter((r) => r.status === 409).length, 1);
o = (await ok(`${path}/orders`)).find((r) => r.id === o.id);
assert.equal(o.reports.length, 1);
assert.equal(o.reports[0].bytes, undefined);
const file = await fetch(
  base + `${path}/orders/${o.id}/reports/${o.reports[0].id}`,
  { headers: { Authorization: `Bearer ${token}` } },
);
assert.equal(file.status, 200);
assert.ok(file.headers.get("content-disposition").startsWith("attachment"));
assert.ok((await file.text()).startsWith("%PDF-"));
o = await ok(
  `${path}/orders/${o.id}/reports/${o.reports[0].id}/entered-in-error`,
  "POST",
  { expectedVersion: o.version, reason: "Automated synthetic attachment test" },
);
const blocked = await fetch(
  base + `${path}/orders/${o.id}/reports/${o.reports[0].id}`,
  { headers: { Authorization: `Bearer ${token}` } },
);
assert.equal(blocked.status, 409);
o = await ok(`${path}/orders/${o.id}/action`, "POST", {
  expectedVersion: o.version,
  action: "CANCEL",
  reason: "Automated synthetic test complete",
  reviewed: false,
});
assert.equal(o.status, "CANCELLED");
assert.equal(o.events[0].snapshot.content.name, original.content.name);
if (process.env.EMR_OTHER_ORG_ID) {
  const r = await req(
    `/organizations/${process.env.EMR_OTHER_ORG_ID}/encounters/${id}/care/orders`,
  );
  assert.ok([403, 404].includes(r.status));
}
console.log(
  "PASS: real HTTP and database order issue/lock, multipart upload, same-version race, private download, report error retention and cancellation. Test order retained: " +
    o.id,
);
