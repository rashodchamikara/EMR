require("reflect-metadata");
const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  path = require("node:path");
const root = path.join(__dirname, "../.care-test/src/modules/care");
const { CareService } = require(path.join(root, "care.service.js"));
const { CareController } = require(path.join(root, "care.controller.js"));
const { CareAiService, parseSuggestions, allowedSource } = require(
  path.join(root, "care-ai.service.js"),
);
const rules = require(path.join(root, "care-rules.js")),
  dto = require(path.join(root, "care.dto.js"));
const { ValidationPipe } = require("@nestjs/common");
const pipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
});
const validate = (data, type = dto.OrderDto) =>
  pipe.transform(data, { type: "body", metatype: type });
const uuid = "11111111-1111-4111-8111-111111111111";
const medication = {
  name: "Fictional medicine",
  strength: "Example strength",
  form: "tablet",
  dose: "test only",
  route: "test",
  frequency: "test",
  duration: "test",
  quantity: 10,
  quantityUnit: "tablets",
  instructions: "Not for clinical use",
};
const body = (patch = {}) => ({
  expectedVersion: 0,
  requestId: uuid,
  kind: "MEDICATION",
  medication: { ...medication },
  ...patch,
});
const actor = {
  userId: "user",
  firstName: "Test",
  lastName: "Doctor",
  roles: ["DOCTOR"],
  permissions: ["care.read", "care.write", "care.ai", "care.reports.upload"],
};
const fakePdf = {
  buffer: Buffer.from("%PDF-1.7\nTest fixture only"),
  originalname: '../a".pdf',
  mimetype: "application/pdf",
  size: 26,
};
function fixture() {
  let state = {
    orders: [],
    reports: [],
    events: [],
    profile: null,
    allergyEvents: [],
  };
  let status = "IN_PROGRESS",
    eligible = true,
    assigned = true,
    fail = false,
    queue = Promise.resolve();
  const clone = (x) => (x == null ? x : structuredClone(x));
  const full = (o) =>
    o
      ? {
          ...clone(o),
          reports: clone(
            state.reports
              .filter((r) => r.orderId === o.id)
              .map(({ bytes, ...r }) => r),
          ),
          events: clone(state.events.filter((e) => e.orderId === o.id)),
        }
      : null;
  const tx = {
    pharmacyFulfillment: { findUnique: async () => null },
    encounter: {
      findFirst: async ({ where }) =>
        where.organizationId === "org" && where.id === "visit"
          ? {
              id: "visit",
              organizationId: "org",
              patientId: "patient",
              facilityId: "facility",
              practitionerId: "lead",
              participants: [{ practitionerId: "support" }],
              status,
            }
          : null,
      findMany: async ({ where, skip, take }) => {
        assert.equal(where.patientId, "patient");
        assert.equal(where.organizationId, "org");
        assert.equal(take, 10);
        assert.equal(skip, 10);
        return [];
      },
      count: async () => 0,
    },
    practitioner: {
      findFirst: async ({ where }) => {
        assert.equal(where.organizationId, "org");
        assert.equal(where.membership.userId, "user");
        assert.equal(
          where.membership.facilityAssignments.some.facilityId,
          "facility",
        );
        assert.deepEqual(where.id.in, ["lead", "support"]);
        return eligible ? { id: "lead" } : null;
      },
    },
    organizationMembership: {
      findFirst: async ({ where }) => {
        assert.equal(where.facilityAssignments.some.facilityId, "facility");
        return assigned ? { id: "member" } : null;
      },
    },
    careOrder: {
      findMany: async ({ where }) =>
        state.orders
          .filter((o) => o.encounterId === where.encounterId)
          .map(full),
      findFirst: async ({ where }) =>
        clone(
          state.orders.find(
            (o) => o.id === where.id && o.encounterId === where.encounterId,
          ),
        ),
      findUnique: async ({ where, include }) => {
        const o = state.orders.find((o) =>
          where.id ? o.id === where.id : o.requestId === where.requestId,
        );
        return include ? full(o) : clone(o);
      },
      findUniqueOrThrow: async ({ where }) =>
        full(state.orders.find((o) => o.id === where.id)),
      count: async () => state.orders.length,
      create: async ({ data }) => {
        const o = {
          id: "order" + state.orders.length,
          status: "DRAFT",
          version: 1,
          ...clone(data),
        };
        state.orders.push(o);
        return clone(o);
      },
      update: async ({ where, data }) => {
        const o = state.orders.find((o) => o.id === where.id),
          { version, ...rest } = data;
        Object.assign(o, clone(rest));
        o.version += version.increment;
        return clone(o);
      },
    },
    careOrderEvent: {
      create: async ({ data }) => {
        if (fail) throw Error("audit failure");
        state.events.push(clone(data));
        return data;
      },
    },
    careReport: {
      count: async ({ where }) =>
        state.reports.filter((r) => r.orderId === where.orderId).length,
      findUnique: async ({ where }) =>
        clone(state.reports.find((r) => r.requestId === where.requestId)),
      findFirst: async ({ where }) =>
        clone(
          state.reports.find(
            (r) => r.id === where.id && r.orderId === where.orderId,
          ),
        ),
      create: async ({ data }) => {
        const r = {
          id: "report" + state.reports.length,
          status: "AVAILABLE",
          ...clone(data),
        };
        state.reports.push(r);
        return clone(r);
      },
      update: async ({ where, data }) => {
        const r = state.reports.find((r) => r.id === where.id);
        Object.assign(r, data);
        return clone(r);
      },
    },
    careAllergyProfile: {
      findUnique: async ({ where }) => {
        assert.equal(where.patientId, "patient");
        return clone(state.profile);
      },
      upsert: async ({ create, update }) => {
        state.profile = state.profile
          ? {
              ...state.profile,
              ...clone(update),
              version: state.profile.version + 1,
            }
          : { id: "profile", version: 1, ...clone(create) };
        return clone(state.profile);
      },
      findUniqueOrThrow: async () => ({
        ...clone(state.profile),
        events: clone(state.allergyEvents),
      }),
    },
    careAllergyEvent: {
      create: async ({ data }) => {
        if (fail) throw Error("audit failure");
        state.allergyEvents.push(clone(data));
        return data;
      },
    },
  };
  tx.$transaction = async (fn) => fn(tx);
  const repo = {
    db: tx,
    transaction: (_, fn) => {
      const result = queue.then(async () => {
        const before = clone(state);
        try {
          return await fn(tx);
        } catch (e) {
          state = before;
          throw e;
        }
      });
      queue = result.catch(() => {});
      return result;
    },
  };
  return {
    service: new CareService(repo),
    state: () => state,
    setStatus: (v) => (status = v),
    setEligible: (v) => (eligible = v),
    setAssigned: (v) => (assigned = v),
    failAudit: () => (fail = true),
  };
}
test("order DTO trims names and accepts multipart numeric version", async () => {
  assert.equal(
    (
      await validate(
        body({
          expectedVersion: "0",
          medication: { ...medication, name: "  Test  " },
        }),
      )
    ).medication.name,
    "Test",
  );
});
for (const [label, patch] of Object.entries({
  nullVersion: { expectedVersion: null },
  blankVersion: { expectedVersion: "" },
  fraction: { expectedVersion: 1.5 },
  negative: { expectedVersion: -1 },
  badKind: { kind: "X" },
  forgedStatus: { status: "ISSUED" },
  forgedActor: { actorUserId: "x" },
  badId: { requestId: "bad" },
  oversized: { medication: { ...medication, name: "x".repeat(201) } },
  negativeQuantity: { medication: { ...medication, quantity: -1 } },
  stringQuantity: { medication: { ...medication, quantity: "10" } },
  unknownField: { medication: { ...medication, extra: "x" } },
}))
  test("DTO rejects " + label, async () =>
    assert.rejects(validate(body(patch))),
  );
test("order details are mutually exclusive", () => {
  assert.throws(() => rules.content(body({ investigation: { name: "Test" } })));
  assert.throws(() => rules.content(body({ medication: null })));
  assert.throws(() => rules.content(body({ kind: "LAB" })));
});
test("issue requires complete prescribing fields and review", () => {
  assert.throws(() => rules.validateIssue("MEDICATION", medication, false));
  for (const k of [
    "strength",
    "dose",
    "route",
    "frequency",
    "duration",
    "quantityUnit",
  ])
    assert.throws(() =>
      rules.validateIssue("MEDICATION", { ...medication, [k]: "" }, true),
    );
  assert.throws(() =>
    rules.validateIssue("MEDICATION", { ...medication, quantity: 0 }, true),
  );
  rules.validateIssue("MEDICATION", medication, true);
});
test("investigation issue needs indication", () =>
  assert.throws(() =>
    rules.validateIssue("LAB", { name: "test", indication: "" }, true),
  ));
test("allergy status invariants", () => {
  assert.throws(() =>
    rules.validateAllergies({ status: "RECORDED", entries: [] }),
  );
  assert.throws(() =>
    rules.validateAllergies({
      status: "NONE_KNOWN",
      entries: [{ substance: "x" }],
    }),
  );
  assert.throws(() =>
    rules.validateAllergies({
      status: "RECORDED",
      entries: [{ substance: "a" }, { substance: "A" }],
    }),
  );
});
test("allergy DTO rejects forged fields and short reason", async () => {
  await assert.rejects(
    validate(
      { expectedVersion: 0, status: "UNKNOWN", entries: [], reason: "x" },
      dto.AllergyDto,
    ),
  );
  await assert.rejects(
    validate(
      {
        expectedVersion: 0,
        status: "RECORDED",
        entries: [
          { substance: "a", reaction: "rash", severity: "SEVERE", fake: 1 },
        ],
        reason: "Reviewed",
      },
      dto.AllergyDto,
    ),
  );
});
test("file content determines MIME, filename cannot traverse", () => {
  assert.equal(
    rules.reportType({ ...fakePdf, mimetype: "image/png" }).mime,
    "application/pdf",
  );
  assert.equal(rules.safeName('../bad".pdf', "pdf"), "bad_.pdf");
});
for (const [label, file] of Object.entries({
  missing: undefined,
  empty: { buffer: Buffer.alloc(0) },
  html: { buffer: Buffer.from("<html>test</html>") },
  oversize: { buffer: Buffer.alloc(8 * 1024 * 1024 + 1) },
}))
  test("file rejects " + label, () =>
    assert.throws(() => rules.reportType(file)),
  );
test("PNG and JPEG signatures accepted", () => {
  assert.equal(
    rules.reportType({ buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]) })
      .ext,
    "png",
  );
  assert.equal(
    rules.reportType({ buffer: Buffer.from([255, 216, 255]) }).ext,
    "jpg",
  );
});
test("draft creation records atomic audit and no report bytes in list", async () => {
  const f = fixture(),
    o = await f.service.save("org", "visit", null, body(), actor);
  assert.equal(o.status, "DRAFT");
  assert.equal(o.events[0].actorUserId, "user");
  assert.deepEqual(o.content, medication);
});
test("create retry handles MySQL JSON key reordering", async () => {
  const f = fixture();
  await f.service.save("org", "visit", null, body(), actor);
  f.state().orders[0].content = Object.fromEntries(
    Object.entries(medication).reverse(),
  );
  const o = await f.service.save("org", "visit", null, body(), actor);
  assert.equal(o.version, 1);
  assert.equal(f.state().orders.length, 1);
});
test("request ID reuse with different content conflicts", async () => {
  const f = fixture();
  await f.service.save("org", "visit", null, body(), actor);
  await assert.rejects(
    f.service.save(
      "org",
      "visit",
      null,
      body({ medication: { ...medication, name: "different" } }),
      actor,
    ),
    /identifier/,
  );
});
test("foreign organization and wrong encounter are hidden", async () => {
  const f = fixture();
  await assert.rejects(f.service.list("other", "visit", actor), /not found/);
  await assert.rejects(
    f.service.save("org", "other", null, body(), actor),
    /not found/,
  );
});
test("non care team cannot write including administrators", async () => {
  const f = fixture();
  f.setEligible(false);
  await assert.rejects(
    f.service.save("org", "visit", null, body(), {
      ...actor,
      roles: ["ORG_ADMIN"],
    }),
    /care team/,
  );
});
test("writer permission required by service", async () =>
  assert.rejects(
    fixture().service.save("org", "visit", null, body(), {
      ...actor,
      permissions: [],
    }),
    /permission/,
  ));
for (const status of ["OPEN", "CANCELLED"])
  test(status + " encounter cannot write orders", async () => {
    const f = fixture();
    f.setStatus(status);
    await assert.rejects(f.service.save("org", "visit", null, body(), actor));
  });
test("completed encounter allows late documented order", async () => {
  const f = fixture();
  f.setStatus("COMPLETED");
  assert.equal(
    (await f.service.save("org", "visit", null, body(), actor)).status,
    "DRAFT",
  );
});
test("stale draft update cannot overwrite", async () => {
  const f = fixture(),
    o = await f.service.save("org", "visit", null, body(), actor);
  await assert.rejects(
    f.service.save("org", "visit", o.id, body(), actor),
    /changed/,
  );
  assert.equal(f.state().orders[0].version, 1);
});
test("order kind cannot be changed", async () => {
  const f = fixture(),
    o = await f.service.save("org", "visit", null, body(), actor);
  await assert.rejects(
    f.service.save(
      "org",
      "visit",
      o.id,
      body({
        expectedVersion: 1,
        kind: "LAB",
        medication: undefined,
        investigation: {
          name: "test",
          indication: "test",
          priority: "ROUTINE",
          instructions: "",
        },
      }),
      actor,
    ),
    /cannot change/,
  );
});
test("issued order immutable, cancellation retains original", async () => {
  const f = fixture(),
    o = await f.service.save("org", "visit", null, body(), actor);
  await f.service.action(
    "org",
    "visit",
    o.id,
    { expectedVersion: 1, action: "ISSUE", reason: "", reviewed: true },
    actor,
  );
  await assert.rejects(
    f.service.save("org", "visit", o.id, body({ expectedVersion: 2 }), actor),
    /immutable/,
  );
  const r = await f.service.action(
    "org",
    "visit",
    o.id,
    {
      expectedVersion: 2,
      action: "CANCEL",
      reason: "Wrong medication entry",
      reviewed: false,
    },
    actor,
  );
  assert.equal(r.status, "CANCELLED");
  assert.equal(r.events.length, 3);
  assert.deepEqual(r.content, medication);
});
test("cancellation requires explanation", async () => {
  const f = fixture(),
    o = await f.service.save("org", "visit", null, body(), actor);
  await assert.rejects(
    f.service.action(
      "org",
      "visit",
      o.id,
      { expectedVersion: 1, action: "CANCEL", reason: "x", reviewed: false },
      actor,
    ),
    /reason/,
  );
});
test("audit failure rolls back creation", async () => {
  const f = fixture();
  f.failAudit();
  await assert.rejects(f.service.save("org", "visit", null, body(), actor));
  assert.equal(f.state().orders.length, 0);
});
test("simulated parallel edits preserve one winner", async () => {
  const f = fixture(),
    o = await f.service.save("org", "visit", null, body(), actor);
  const result = await Promise.allSettled(
    [1, 2].map((n) =>
      f.service.save(
        "org",
        "visit",
        o.id,
        body({
          expectedVersion: 1,
          medication: { ...medication, instructions: String(n) },
        }),
        actor,
      ),
    ),
  );
  assert.equal(result.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(f.state().events.length, 2);
});
async function issuedInvestigation(f) {
  let o = await f.service.save(
    "org",
    "visit",
    null,
    body({
      kind: "LAB",
      medication: undefined,
      investigation: {
        name: "Test laboratory order",
        indication: "Test indication",
        priority: "ROUTINE",
        instructions: "",
      },
    }),
    actor,
  );
  return f.service.action(
    "org",
    "visit",
    o.id,
    { expectedVersion: 1, action: "ISSUE", reason: "", reviewed: true },
    actor,
  );
}
test("reports require an issued investigation, not medication/draft", async () => {
  const f = fixture(),
    o = await f.service.save("org", "visit", null, body(), actor);
  await assert.rejects(
    f.service.upload(
      "org",
      "visit",
      o.id,
      { expectedVersion: 1, requestId: uuid },
      fakePdf,
      actor,
    ),
    /issued investigation/,
  );
});
test("upload scopes report staff to assigned facility", async () => {
  const f = fixture(),
    o = await issuedInvestigation(f);
  f.setAssigned(false);
  await assert.rejects(
    f.service.upload(
      "org",
      "visit",
      o.id,
      { expectedVersion: 2, requestId: uuid },
      fakePdf,
      actor,
    ),
    /facility assignment/,
  );
});
test("report permission required in service", async () => {
  const f = fixture(),
    o = await issuedInvestigation(f);
  await assert.rejects(
    f.service.upload(
      "org",
      "visit",
      o.id,
      { expectedVersion: 2, requestId: uuid },
      fakePdf,
      { ...actor, permissions: [] },
    ),
    /permission/,
  );
});
test("completed encounter accepts report, metadata excludes bytes, retry deduplicates", async () => {
  const f = fixture(),
    o = await issuedInvestigation(f);
  f.setStatus("COMPLETED");
  let r = await f.service.upload(
    "org",
    "visit",
    o.id,
    { expectedVersion: 2, requestId: uuid },
    fakePdf,
    actor,
  );
  assert.equal(r.reports.length, 1);
  assert.equal(r.reports[0].bytes, undefined);
  r = await f.service.upload(
    "org",
    "visit",
    o.id,
    { expectedVersion: 2, requestId: uuid },
    fakePdf,
    actor,
  );
  assert.equal(r.version, 3);
  assert.equal(f.state().reports.length, 1);
  assert.equal(r.reports[0].sha256.length, 64);
});
test("upload audit failure rolls back bytes", async () => {
  const f = fixture(),
    o = await issuedInvestigation(f);
  f.failAudit();
  await assert.rejects(
    f.service.upload(
      "org",
      "visit",
      o.id,
      { expectedVersion: 2, requestId: uuid },
      fakePdf,
      actor,
    ),
  );
  assert.equal(f.state().reports.length, 0);
  assert.equal(f.state().orders[0].version, 2);
});
test("download requires correct order and organization; entered-error retained but blocked", async () => {
  const f = fixture(),
    o = await issuedInvestigation(f),
    r = await f.service.upload(
      "org",
      "visit",
      o.id,
      { expectedVersion: 2, requestId: uuid },
      fakePdf,
      actor,
    ),
    id = r.reports[0].id;
  assert.ok((await f.service.download("org", "visit", o.id, id, actor)).bytes);
  await assert.rejects(f.service.download("other", "visit", o.id, id, actor));
  await assert.rejects(f.service.download("org", "visit", "wrong", id, actor));
  await f.service.reportError(
    "org",
    "visit",
    o.id,
    id,
    { expectedVersion: 3, reason: "Wrong patient document" },
    actor,
  );
  await assert.rejects(
    f.service.download("org", "visit", o.id, id, actor),
    /entered in error/,
  );
  assert.ok(f.state().reports[0].bytes);
});
test("allergy updates versioned, unknown is not no-known, audit rollback", async () => {
  const f = fixture();
  const a = await f.service.allergies(
    "org",
    "visit",
    {
      expectedVersion: 0,
      status: "UNKNOWN",
      entries: [],
      reason: "Not yet assessed",
    },
    actor,
  );
  assert.equal(a.status, "UNKNOWN");
  await assert.rejects(
    f.service.allergies(
      "org",
      "visit",
      {
        expectedVersion: 0,
        status: "NONE_KNOWN",
        entries: [],
        reason: "Reviewed",
      },
      actor,
    ),
    /changed/,
  );
  f.failAudit();
  await assert.rejects(
    f.service.allergies(
      "org",
      "visit",
      {
        expectedVersion: 1,
        status: "NONE_KNOWN",
        entries: [],
        reason: "Reviewed",
      },
      actor,
    ),
  );
  assert.equal(f.state().profile.status, "UNKNOWN");
});
test("history patient and organization scoped, pagination applied", async () => {
  const r = await fixture().service.history("org", "visit", 2, actor);
  assert.equal(r.page, 2);
  assert.equal(r.allergies, null);
});
test("controller permission metadata protects every endpoint", () => {
  for (const method of [
    "list",
    "create",
    "update",
    "action",
    "upload",
    "reportError",
    "history",
    "allergies",
    "transcribe",
    "suggest",
    "download",
  ]) {
    const vals = Reflect.getMetadataKeys(CareController.prototype[method]).map(
      (k) => Reflect.getMetadata(k, CareController.prototype[method]),
    );
    assert.ok(
      vals.some(
        (v) =>
          Array.isArray(v) &&
          v.includes("care.read") &&
          v.includes("encounters.read"),
      ),
      method,
    );
  }
});
test("AI source URLs forbid unrelated domains, script URLs and lookalikes", () => {
  assert.ok(allowedSource("https://dailymed.nlm.nih.gov/dailymed/test"));
  for (const u of [
    "javascript:alert(1)",
    "https://nhs.uk.evil.test/a",
    "http://nhs.uk/a",
    "https://user:pass@nhs.uk/a",
  ])
    assert.equal(allowedSource(u), false);
});
const url = "https://dailymed.nlm.nih.gov/dailymed/test";
const suggestion = {
  name: "Test product",
  strength: "test",
  form: "test",
  reference: "Test-only reference",
  sourceUrl: url,
};
const searchResult = (items = [suggestion]) => ({
  status: "completed",
  output: [
    { type: "web_search_call", action: { sources: [{ url }] } },
    {
      type: "message",
      content: [{ type: "output_text", text: JSON.stringify({ items }) }],
    },
  ],
});
test("AI rejects invented/unconsulted sources", () => {
  assert.equal(parseSuggestions(searchResult()).length, 1);
  assert.equal(
    parseSuggestions(
      searchResult([
        { ...suggestion, sourceUrl: "https://nhs.uk/not-consulted" },
      ]),
    ).length,
    0,
  );
  assert.throws(() =>
    parseSuggestions({ ...searchResult(), status: "incomplete" }),
  );
  assert.throws(() => parseSuggestions({ status: "completed", output: [] }));
});
test("AI malformed data is handled", () => {
  assert.equal(
    parseSuggestions(searchResult([null, { ...suggestion, name: 42 }])).length,
    0,
  );
  assert.throws(() =>
    parseSuggestions({
      status: "completed",
      output: [
        { type: "web_search_call" },
        {
          type: "message",
          content: [{ type: "output_text", text: "bad json" }],
        },
      ],
    }),
  );
});
test("AI disabled fails without calling external provider", async () => {
  const old = process.env.CARE_AI_ENABLED;
  delete process.env.CARE_AI_ENABLED;
  const ai = new CareAiService({ scopeForAi: async () => {} });
  await assert.rejects(
    ai.suggest("org", "visit", "test", actor),
    /not configured/,
  );
  if (old !== undefined) process.env.CARE_AI_ENABLED = old;
});
test("transcription omits language hints, server key only, no patient context", async () => {
  const oldFetch = global.fetch,
    oldKey = process.env.OPENAI_API_KEY,
    oldEnabled = process.env.CARE_AI_ENABLED;
  process.env.OPENAI_API_KEY = "test-key";
  process.env.CARE_AI_ENABLED = "true";
  try {
    global.fetch = async (url, options) => {
      assert.equal(url, "https://api.openai.com/v1/audio/transcriptions");
      assert.equal(options.body.has("language"), false);
      assert.equal(options.body.has("languages"), false);
      assert.equal(options.body.has("patientId"), false);
      assert.equal(options.headers.Authorization, "Bearer test-key");
      return new Response(
        JSON.stringify({
          text: "Test transcription",
          languages: [{ code: "en" }],
        }),
      );
    };
    const ai = new CareAiService({ scopeForAi: async () => {} });
    assert.equal(
      (
        await ai.transcribe(
          "org",
          "visit",
          { ...fakePdf, mimetype: "audio/webm" },
          actor,
        )
      ).text,
      "Test transcription",
    );
  } finally {
    global.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldKey;
    if (oldEnabled === undefined) delete process.env.CARE_AI_ENABLED;
    else process.env.CARE_AI_ENABLED = oldEnabled;
  }
});

const admin={...actor,roles:['SYSTEM_ADMIN']};
test('system administrator can create and issue test medicine without practitioner profile',async()=>{const f=fixture();f.setEligible(false);const o=await f.service.save('org','visit',null,body(),admin);const issued=await f.service.action('org','visit',o.id,{expectedVersion:1,action:'ISSUE',reason:'',reviewed:true},admin);assert.equal(issued.status,'ISSUED');assert.equal(issued.events[1].actorUserId,admin.userId);});
for(const role of ['SYSTEM_ADMIN','ORG_ADMIN'])test(role+' can maintain allergies on an OPEN encounter',async()=>{const f=fixture();f.setEligible(false);f.setStatus('OPEN');const a=await f.service.allergies('org','visit',{expectedVersion:0,status:'RECORDED',entries:[{substance:'Example',reaction:'Example reaction',severity:'UNKNOWN'}],reason:'Administrator entry'}, {...actor,roles:[role]});assert.equal(a.status,'RECORDED');assert.equal(a.events.length,1);});
test('admin bypass does not bypass write permission, tenant scope, cancelled status or versions',async()=>{const f=fixture();f.setEligible(false);await assert.rejects(f.service.save('org','visit',null,body(),{...admin,permissions:[]}));await assert.rejects(f.service.save('other','visit',null,body(),admin));f.setStatus('CANCELLED');await assert.rejects(f.service.allergies('org','visit',{expectedVersion:0,status:'UNKNOWN',entries:[],reason:'Reviewed'},admin));f.setStatus('IN_PROGRESS');const o=await f.service.save('org','visit',null,body(),admin);await assert.rejects(f.service.save('org','visit',o.id,body(),admin),/changed/);});
test('system admin dictation authorization works without clinician; unrelated practitioner denied',async()=>{const f=fixture();f.setEligible(false);await f.service.scopeForAi('org','visit',admin);await assert.rejects(f.service.scopeForAi('org','visit',actor),/care team/);});
test('summary DTO rejects blank/oversized input',async()=>{await assert.rejects(validate({text:' '},dto.SummaryDto));await assert.rejects(validate({text:'x'.repeat(10001)},dto.SummaryDto));});
test('summary sends only explicit note, no web tools, and returns reviewable text',async()=>{const oldFetch=global.fetch,oldKey=process.env.OPENAI_API_KEY,oldEnabled=process.env.CARE_AI_ENABLED;process.env.OPENAI_API_KEY='test-key';process.env.CARE_AI_ENABLED='true';try{global.fetch=async(url,options)=>{const request=JSON.parse(options.body);assert.equal(request.store,false);assert.equal(request.tools,undefined);assert.deepEqual(JSON.parse(request.input),{note:'Synthetic source note'});return new Response(JSON.stringify({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({summary:'Synthetic summary'})}]}]}));};const ai=new CareAiService({scopeForAi:async()=>{}});assert.equal((await ai.summarize('org','visit','Synthetic source note',admin)).text,'Synthetic summary');}finally{global.fetch=oldFetch;if(oldKey===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=oldKey;if(oldEnabled===undefined)delete process.env.CARE_AI_ENABLED;else process.env.CARE_AI_ENABLED=oldEnabled;}});
test('missing clinical document returns JSON null over real Nest HTTP',async()=>{
 const {Module}=require('@nestjs/common'),{NestFactory}=require('@nestjs/core');
 const {ClinicalController}=require(path.join(root,'../clinical/clinical.controller.js'));
 const {ClinicalService}=require(path.join(root,'../clinical/clinical.service.js'));
 class TestModule{};Module({controllers:[ClinicalController],providers:[{provide:ClinicalService,useValue:{read:async()=>null}}]})(TestModule);
 const app=await NestFactory.create(TestModule,{logger:false});app.use((req,res,next)=>{req.user={roles:['SYSTEM_ADMIN']};next();});
 try{await app.listen(0,'127.0.0.1');const r=await fetch((await app.getUrl())+`/organizations/${uuid}/encounters/${uuid}/clinical`);assert.equal(r.status,200);assert.ok(r.headers.get('content-type').includes('application/json'));assert.equal(await r.text(),'null');}finally{await app.close();}
});
