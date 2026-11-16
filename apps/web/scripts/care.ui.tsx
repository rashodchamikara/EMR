import { NoteSummary } from '../src/pages/NoteSummary';
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
  act,
} from "@testing-library/react";
import { OrderEditor, CareOrders } from "../src/pages/CareOrders";
import { AllergyEditor, PatientHistory } from "../src/pages/PatientHistory";
import { MedicationLookup } from "../src/pages/MedicationLookup";
import { VoiceInput } from "../src/pages/VoiceInput";
import { ClinicalPanel } from "../src/pages/ClinicalPanel";
import { calculateQuantity } from "../src/pages/care.types";
const base = "/organizations/org/encounters/visit/care";
const originalFetch = globalThis.fetch;
afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});
const response = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
test("quantity arithmetic supports fractional units but not missing or invalid schedules", () => {
  assert.equal(calculateQuantity(0.5, 2, 7), 7);
  assert.equal(calculateQuantity(1, 0, 3), null);
  assert.equal(calculateQuantity(1, 1.2, 3), null);
  assert.equal(calculateQuantity(1, 1, -3), null);
});
test("medication draft saves individual structured fields", async () => {
  let sent: any, saved: any;
  globalThis.fetch = async (_url, options) => {
    sent = JSON.parse(options!.body as string);
    return response({
      id: "order",
      version: 1,
      status: "DRAFT",
      content: sent.medication,
      reports: [],
    });
  };
  render(
    <OrderEditor
      base={base}
      initial={null}
      kind="MEDICATION"
      ai={false}
      onSaved={(r) => (saved = r)}
      onClose={() => {}}
    />,
  );
  fireEvent.change(screen.getByLabelText("Medicine name"), {
    target: { value: "Test medicine" },
  });
  fireEvent.change(screen.getByLabelText("Quantity to dispense"), {
    target: { value: "12" },
  });
  fireEvent.click(screen.getByText("Save draft item"));
  await waitFor(() => assert.ok(saved));
  assert.equal(sent.kind, "MEDICATION");
  assert.equal(sent.medication.quantity, 12);
  assert.equal(sent.investigation, undefined);
  assert.ok(sent.requestId);
});
test("failed save retains draft and stable request id on retry", async () => {
  const ids: string[] = [];
  globalThis.fetch = async (_u, o) => {
    ids.push(JSON.parse(o!.body as string).requestId);
    return response({ message: "Record changed" }, 409);
  };
  render(
    <OrderEditor
      base={base}
      initial={null}
      kind="MEDICATION"
      ai={false}
      onSaved={() => {}}
      onClose={() => {}}
    />,
  );
  fireEvent.change(screen.getByLabelText("Medicine name"), {
    target: { value: "My draft" },
  });
  fireEvent.click(screen.getByText("Save draft item"));
  await screen.findByRole("alert");
  assert.equal(
    (screen.getByLabelText("Medicine name") as HTMLInputElement).value,
    "My draft",
  );
  fireEvent.click(screen.getByText("Save draft item"));
  await waitFor(() => assert.equal(ids.length, 2));
  assert.equal(ids[0], ids[1]);
});
test("investigation editor saves separate test request", async () => {
  let sent: any;
  globalThis.fetch = async (_u, o) => {
    sent = JSON.parse(o!.body as string);
    return response({ id: "o", content: sent.investigation });
  };
  render(
    <OrderEditor
      base={base}
      initial={null}
      kind="LAB"
      ai={false}
      onSaved={() => {}}
      onClose={() => {}}
    />,
  );
  fireEvent.change(screen.getByLabelText("Test / scan name"), {
    target: { value: "Example lab" },
  });
  fireEvent.change(screen.getByLabelText("Clinical indication"), {
    target: { value: "Example indication" },
  });
  fireEvent.click(screen.getByText("Save draft item"));
  await waitFor(() => assert.ok(sent));
  assert.equal(sent.kind, "LAB");
  assert.equal(sent.medication, undefined);
  assert.equal(sent.investigation.priority, "ROUTINE");
});
test("quantity calculation needs explicit application", () => {
  render(
    <OrderEditor
      base={base}
      initial={null}
      kind="MEDICATION"
      ai={false}
      onSaved={() => {}}
      onClose={() => {}}
    />,
  );
  for (const [label, value] of [
    ["Units per dose", "1"],
    ["Doses per day", "2"],
    ["Number of days", "5"],
  ])
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  assert.equal(
    (screen.getByLabelText("Quantity to dispense") as HTMLInputElement).value,
    "",
  );
  fireEvent.click(screen.getByText("Use calculated quantity 10"));
  assert.equal(
    (screen.getByLabelText("Quantity to dispense") as HTMLInputElement).value,
    "10",
  );
});
test("allergies distinguish unknown and no known and include reason", async () => {
  let sent: any;
  globalThis.fetch = async (_u, o) => {
    sent = JSON.parse(o!.body as string);
    return response({ ...sent, version: 1, events: [] });
  };
  render(
    <AllergyEditor
      base={base}
      initial={null}
      onSaved={() => {}}
      onClose={() => {}}
    />,
  );
  assert.equal(
    (screen.getByLabelText("Allergy status") as HTMLSelectElement).value,
    "UNKNOWN",
  );
  fireEvent.change(screen.getByLabelText("Allergy status"), {
    target: { value: "NONE_KNOWN" },
  });
  fireEvent.change(screen.getByLabelText("Reason / review note"), {
    target: { value: "Reviewed with patient" },
  });
  fireEvent.click(screen.getByText("Save allergies"));
  await waitFor(() => assert.ok(sent));
  assert.equal(sent.status, "NONE_KNOWN");
  assert.deepEqual(sent.entries, []);
});
test("recorded allergy can be added item by item", () => {
  render(
    <AllergyEditor
      base={base}
      initial={null}
      onSaved={() => {}}
      onClose={() => {}}
    />,
  );
  fireEvent.change(screen.getByLabelText("Allergy status"), {
    target: { value: "RECORDED" },
  });
  fireEvent.click(screen.getByText("Add allergy"));
  fireEvent.change(screen.getByLabelText("Substance"), {
    target: { value: "Example substance" },
  });
  assert.equal(
    (screen.getByLabelText("Substance") as HTMLInputElement).value,
    "Example substance",
  );
});
test("history loads patient-scoped endpoint and displays previous draft status", async () => {
  globalThis.fetch = async (url) => {
    assert.ok(String(url).endsWith("/care/history?page=1"));
    return response({
      page: 1,
      total: 1,
      allergies: null,
      visits: [
        {
          id: "old",
          number: "E-001",
          status: "COMPLETED",
          createdAt: "2026-01-01",
          facility: { name: "Test facility" },
          reason: "Test",
          careOrders: [],
          clinicalDocument: {
            status: "DRAFT",
            diagnoses: [],
            subjective: "",
            objective: "",
            assessment: "Past note",
            plan: "",
          },
        },
      ],
    });
  };
  render(
    <PatientHistory
      org="org"
      encounterId="visit"
      status="IN_PROGRESS"
      permissions={["care.read"]}
    />,
  );
  await screen.findByText("Past note");
  assert.ok(screen.getByText("Unsigned draft — not a finalized note."));
  assert.ok(screen.getByText(/Not yet recorded \/ unknown/));
  assert.equal(screen.queryByText("Update allergies"), null);
});
test("report-only staff can see orders without clinical-note permission", async () => {
  globalThis.fetch = async () => response([]);
  render(
    <ClinicalPanel
      org="org"
      encounterId="visit"
      status="COMPLETED"
      permissions={["care.read", "care.reports.upload"]}
    />,
  );
  await screen.findByText("3. Prescriptions & investigations");
  assert.equal(screen.queryByText("Patient history & allergies"), null);
});
test("clinical screen exposes three areas and retains old SOAP content", async () => {
  globalThis.fetch = async (url) =>
    String(url).endsWith("/clinical")
      ? response({
          id: "d",
          status: "DRAFT",
          version: 1,
          subjective: "Existing symptoms",
          objective: "Existing observations",
          assessment: "Old assessment",
          plan: "Old plan",
          diagnoses: [],
          revisions: [],
        })
      : String(url).includes("/history")
        ? response({ page: 1, total: 0, allergies: null, visits: [] })
        : response([]);
  render(
    <ClinicalPanel
      org="org"
      encounterId="visit"
      status="IN_PROGRESS"
      permissions={["clinical.read", "clinical.write", "care.read"]}
    />,
  );
  await screen.findByText("1. Diagnosis");
  assert.ok(screen.getByText("2. Doctor notes"));
  assert.ok(screen.getByText("3. Prescriptions & investigations"));
  assert.equal(
    (screen.getByLabelText("Doctor notes") as HTMLTextAreaElement).value,
    "Old assessment",
  );
  assert.equal(
    (screen.getByLabelText("subjective") as HTMLTextAreaElement).value,
    "Existing symptoms",
  );
});
test("issue confirmation requires review checkbox and sends version", async () => {
  let action: any;
  const order = {
    id: "o",
    kind: "LAB",
    status: "DRAFT",
    version: 3,
    requestId: "r",
    content: {
      name: "Test investigation",
      indication: "Test",
      priority: "ROUTINE",
      instructions: "",
    },
    reports: [],
    events: [],
  };
  globalThis.fetch = async (_u, o) => {
    if (o?.method === "POST") {
      action = JSON.parse(o.body as string);
      return response({ ...order, status: "ISSUED", version: 4 });
    }
    return response([order]);
  };
  render(
    <CareOrders
      org="org"
      encounterId="visit"
      status="IN_PROGRESS"
      permissions={["care.read", "care.write"]}
    />,
  );
  fireEvent.click(await screen.findByText("Review & issue"));
  assert.equal(
    (screen.getByText("Confirm & issue") as HTMLButtonElement).disabled,
    true,
  );
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByText("Confirm & issue"));
  await waitFor(() => assert.ok(action));
  assert.equal(action.expectedVersion, 3);
  assert.equal(action.reviewed, true);
});
test("AI lookup is opt-in, debounced and shows source links", async () => {
  let count = 0,
    selected: any;
  globalThis.fetch = async () => {
    count++;
    return response({
      items: [
        {
          name: "Test match",
          strength: "x",
          form: "tablet",
          reference: "Reference only",
          sourceUrl: "https://nhs.uk/test",
        },
      ],
    });
  };
  render(
    <MedicationLookup
      base={base}
      query="Test"
      onSelect={(s) => (selected = s)}
    />,
  );
  assert.equal(count, 0);
  fireEvent.click(screen.getByRole("checkbox"));
  await waitFor(() => assert.ok(screen.getByText("Reference only")), {
    timeout: 3000,
  });
  assert.equal(
    (screen.getByText("Read product reference") as HTMLAnchorElement).href,
    "https://nhs.uk/test",
  );
  fireEvent.click(screen.getByText("Use name, strength & form"));
  assert.equal(selected.name, "Test match");
});
test("AI query change aborts outdated results", async () => {
  let resolveFirst: (r: Response) => void = () => {};
  globalThis.fetch = async (_u, o) => {
    const query = JSON.parse(o!.body as string).query;
    if (query === "First") return new Promise((r) => (resolveFirst = r));
    return response({ items: [] });
  };
  const view = render(
    <MedicationLookup base={base} query="First" onSelect={() => {}} />,
  );
  fireEvent.click(screen.getByRole("checkbox"));
  await act(async () => {
    await new Promise((r) => setTimeout(r, 1250));
  });
  view.rerender(
    <MedicationLookup base={base} query="Second" onSelect={() => {}} />,
  );
  await act(async () => {
    resolveFirst(
      response({
        items: [
          {
            name: "Stale product",
            strength: "",
            form: "",
            reference: "Stale reference",
            sourceUrl: "https://nhs.uk/test",
          },
        ],
      }),
    );
    await new Promise((r) => setTimeout(r, 30));
  });
  assert.equal(screen.queryByText("Stale reference"), null);
});
test("voice transcript is editable and only inserted after review", async () => {
  let inserted = "";
  const track = { stop: () => {} };
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: async () => ({ getTracks: () => [track] }) },
  });
  class FakeRecorder {
    static isTypeSupported() {
      return true;
    }
    state = "inactive";
    mimeType = "audio/webm";
    ondataavailable: any;
    onstop: any;
    start() {
      this.state = "recording";
    }
    stop() {
      this.state = "inactive";
      this.ondataavailable({ data: new Blob(["audio"]) });
      this.onstop();
    }
  }
  (globalThis as any).MediaRecorder = FakeRecorder;
  globalThis.fetch = async () => response({ text: "Recognized words" });
  render(
    <VoiceInput
      base={base}
      label="notes"
      onInsert={(t) => {
        inserted = t;
      }}
    />,
  );
  fireEvent.click(screen.getByText("Dictate notes"));
  fireEvent.click(await screen.findByText("Stop & transcribe"));
  const input = await screen.findByLabelText("Review notes transcript");
  assert.equal(inserted, "");
  fireEvent.change(input, { target: { value: "Corrected words" } });
  fireEvent.click(screen.getByText("Insert reviewed text"));
  assert.equal(inserted, "Corrected words");
});

test("rejected transcript insertion preserves editable transcript", async () => {
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: async () => ({ getTracks: () => [{ stop: () => {} }] }),
    },
  });
  class Recorder {
    static isTypeSupported() {
      return true;
    }
    state = "inactive";
    mimeType = "audio/webm";
    ondataavailable: any;
    onstop: any;
    start() {
      this.state = "recording";
    }
    stop() {
      this.state = "inactive";
      this.ondataavailable({ data: new Blob(["audio"]) });
      this.onstop();
    }
  }
  (globalThis as any).MediaRecorder = Recorder;
  globalThis.fetch = async () => response({ text: "Long transcript" });
  render(<VoiceInput base={base} label="diagnosis" onInsert={() => false} />);
  fireEvent.click(screen.getByText("Dictate diagnosis"));
  fireEvent.click(await screen.findByText("Stop & transcribe"));
  await screen.findByLabelText("Review diagnosis transcript");
  fireEvent.click(screen.getByText("Insert reviewed text"));
  assert.equal(
    (
      screen.getByLabelText(
        "Review diagnosis transcript",
      ) as HTMLTextAreaElement
    ).value,
    "Long transcript",
  );
});

for(const body of ['null',''])test('new encounter remains editable with clinical response '+JSON.stringify(body),async()=>{
 globalThis.fetch=async url=>String(url).endsWith('/clinical')?new Response(body,{status:200,headers:{'Content-Type':'application/json'}}):String(url).includes('/history')?response({page:1,total:0,allergies:null,visits:[]}):response([]);
 render(<ClinicalPanel org="org" encounterId="visit" status="IN_PROGRESS" roles={['SYSTEM_ADMIN']} permissions={['clinical.read','clinical.write','care.read','care.write','care.ai']}/>);
 const notes=await screen.findByLabelText('Doctor notes');assert.equal(notes.closest('fieldset')?.disabled,false);fireEvent.change(notes,{target:{value:'Test note'}});assert.equal((notes as HTMLTextAreaElement).value,'Test note');
 assert.ok(screen.getByText('Dictate doctor notes'));assert.ok(screen.getByText('Dictate subjective'));assert.ok(screen.getByText('Dictate objective'));assert.ok(screen.getByText('Draft AI summary'));assert.equal(screen.queryByRole('alert'),null);
});
test('administrator allergy button visible before encounter start',async()=>{globalThis.fetch=async()=>response({page:1,total:0,allergies:null,visits:[]});render(<PatientHistory org="org" encounterId="visit" status="OPEN" roles={['ORG_ADMIN']} permissions={['care.read','care.write']}/>);assert.ok(await screen.findByText('Update allergies'));});

test('AI summary requires explicit review and does not overwrite newer notes',async()=>{let applied='';globalThis.fetch=async()=>response({text:'Draft summary'});const view=render(<NoteSummary base={base} text="Original note" onApply={v=>{applied=v;}}/>);fireEvent.click(screen.getByText('Draft AI summary'));await screen.findByLabelText('Review AI summary');assert.equal(applied,'');view.rerender(<NoteSummary base={base} text="Changed note" onApply={v=>{applied=v;}}/>);assert.equal((screen.getByText('Use reviewed summary') as HTMLButtonElement).disabled,true);view.rerender(<NoteSummary base={base} text="Original note" onApply={v=>{applied=v;}}/>);fireEvent.click(screen.getByText('Use reviewed summary'));assert.equal(applied,'Draft summary');});
