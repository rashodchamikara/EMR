import { NoteSummary } from './NoteSummary';
import { CareOrders } from "./CareOrders";
import { PatientHistory } from "./PatientHistory";
import { VoiceInput } from "./VoiceInput";
import { carePath } from "./care.types";
import { useCareDirty } from "./care-ui";
import "./care.css";
import { useEffect, useState } from "react";
import { apiJson, apiFetch } from "../api/api-client";
import type {
  ClinicalContent,
  ClinicalDocument,
  ClinicalSnapshot,
  Diagnosis,
} from "./clinical.types";
import { blankClinical, clinicalContent } from "./clinical.types";
import "./clinical.css";
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Request failed.";
const time = (v: string) => new Date(v).toLocaleString();
export function ClinicalPanel({
  org,
  encounterId,
  status,
  permissions,
  roles = [],
}: {
  org: string;
  encounterId: string;
  status: string;
  permissions: string[];
  roles?: string[];
}) {
  const base = `/organizations/${org}/encounters/${encounterId}/clinical`;
  const [doc, setDoc] = useState<ClinicalDocument | null>(null);
  const [draft, setDraft] = useState<ClinicalContent>(blankClinical);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [amending, setAmending] = useState(false),
    [reason, setReason] = useState(""),
    [signConfirm, setSignConfirm] = useState(false);
  const canRead = permissions.includes("clinical.read"),
    canWrite = permissions.includes("clinical.write"),
    canSign = permissions.includes("clinical.sign");
  const ai =
    permissions.includes("care.ai") && permissions.includes("care.write");
  const careBase = carePath(org, encounterId);
  const dirty =
    JSON.stringify(draft) !==
    JSON.stringify(doc ? clinicalContent(doc) : blankClinical());
  useCareDirty(dirty || busy);
  const editable =
    ready &&
    !loading &&
    status !== "CANCELLED" &&
    (((!doc || doc.status === "DRAFT") && canWrite) || (amending && canSign));
  async function readDocument(signal?: AbortSignal): Promise<ClinicalDocument | null> {
    const response = await apiFetch(base, {signal});
    const text = await response.text();
    if (!response.ok) {
      let detail = `Clinical record could not be loaded (HTTP ${response.status}).`;
      try { const data = JSON.parse(text); if(data.message) detail = Array.isArray(data.message) ? data.message.join(', ') : data.message; } catch { /* retain status message */ }
      throw new Error(detail);
    }
    // Older API versions returned a zero-byte 200 for a missing document.
    if (response.status === 204 || !text.trim()) return null;
    const row = JSON.parse(text) as ClinicalDocument | null;
    if (row !== null && (!row.id || !Array.isArray(row.diagnoses) || !Array.isArray(row.revisions))) throw new Error('Invalid clinical record response. Please reload after the API is updated.');
    return row;
  }
  const adopt = (row: ClinicalDocument | null) => {
    setReady(true);
    setDoc(row);
    setDraft(row ? clinicalContent(row) : blankClinical());
    setAmending(false);
    setReason("");
    setSignConfirm(false);
  };
  useEffect(() => {
    const c = new AbortController();
    if (!canRead) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setReady(false);
    setError("");
    readDocument(c.signal)
      .then((row) => {
        if (!c.signal.aborted) adopt(row);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(message(e));
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [base, canRead]);
  async function reload() {
    if (
      dirty &&
      !window.confirm("Discard your unsaved clinical changes and reload?")
    )
      return;
    setBusy(true);
    setError("");
    try {
      adopt(await readDocument());
      setNotice("Latest record loaded.");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function mutate(
    action: "save" | "sign" | "amend" | "entered-in-error",
  ) {
    if (
      action === "entered-in-error" &&
      !window.confirm(
        "Mark this document entered in error? It will remain visible in history and cannot be reopened.",
      )
    )
      return;
    setBusy(true);
    setError("");
    setNotice("");
    const payload = {
      expectedVersion: doc?.version ?? 0,
      ...(action === "save" || action === "amend" ? draft : {}),
      ...(action === "amend" || action === "entered-in-error"
        ? { reason: reason.trim() }
        : {}),
    };
    try {
      adopt(
        await apiJson<ClinicalDocument>(
          action === "save" ? base : `${base}/${action}`,
          {
            method: action === "save" ? "PUT" : "POST",
            body: JSON.stringify(payload),
          },
        ),
      );
      setNotice(
        action === "save"
          ? "Draft saved."
          : action === "sign"
            ? "Note signed."
            : action === "amend"
              ? "Amendment signed and saved."
              : "Record marked entered in error.",
      );
    } catch (e) {
      setError(message(e));
      setSignConfirm(false);
    } finally {
      setBusy(false);
    }
  }
  function diagnosis(index: number, patch: Partial<Diagnosis>) {
    setDraft((v) => ({
      ...v,
      diagnoses: v.diagnoses.map((d, i) =>
        i === index
          ? { ...d, ...patch }
          : patch.primary
            ? { ...d, primary: false }
            : d,
      ),
    }));
  }
  if (!canRead)
    return (
      <CareOrders
        org={org}
        encounterId={encounterId}
        status={status}
        permissions={permissions}
      />
    );
  if (loading) return <p role="status">Loading clinical documentation…</p>;
  return (
    <section className="clinical-panel" aria-label="Clinical documentation">
      <header>
        <h3>Encounter workspace</h3>
        <span>
          {doc?.status.replaceAll("_", " ") ?? "Not started"}
          {doc && ` · v${doc.version}`}
        </span>
      </header>
      <p>
        Save your notes as you work. Review and sign when complete. Orders are
        saved and issued separately.
      </p>
      {permissions.includes("care.read") && (
        <PatientHistory
          org={org}
          encounterId={encounterId}
          status={status}
          permissions={permissions}
          roles={roles}
        />
      )}
      {status === "CANCELLED" && (
        <p>This visit is cancelled. Clinical content is read-only.</p>
      )}
      {ready && !canWrite && !amending && <p>Typing requires clinical.write permission. If permissions were just updated, sign out and sign in again.</p>}
      {ready && editable && !ai && <p>Dictation requires care.ai and care.write permissions. Manual typing remains available.</p>}
      {ready && editable && ai && status === 'OPEN' && <p>Start the visit before using dictation.</p>}
      {error && (
        <p role="alert" className="clinical-error">
          {error} Your form has not been cleared. Reload only when ready to
          discard it.
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {doc?.status === "ENTERED_IN_ERROR" && (
        <p className="clinical-error">
          <strong>
            Entered in error — do not use this document as current clinical
            information.
          </strong>{" "}
          Retained below for audit. A replacement document is not supported in
          this sprint.
        </p>
      )}
      {doc?.signedAt && (
        <p>
          Latest signature: {doc.signedByName} · {time(doc.signedAt)}. Original
          signed versions remain in history.
        </p>
      )}
      <button type="button" disabled={busy} onClick={() => void reload()}>
        Reload clinical record
      </button>
      {dirty && (
        <p role="status">
          <strong>Unsaved clinical changes.</strong> Saving is manual.
        </p>
      )}
      <fieldset disabled={busy || !editable}>
        <h3>1. Diagnosis</h3>
        <p>
          Add each diagnosis below. Select a primary diagnosis before signing.
        </p>
        {draft.diagnoses.map((d, i) => (
          <div key={i} className="clinical-diagnosis">
            <label>
              Description
              <input
                aria-label={`Diagnosis ${i + 1} description`}
                maxLength={200}
                value={d.description}
                onChange={(e) => diagnosis(i, { description: e.target.value })}
              />
            </label>
            {ai && editable && (
              <VoiceInput
                base={careBase}
                label={`diagnosis ${i + 1}`}
                onInsert={(text) => {
                  if ((d.description + " " + text).length > 200) {
                    setError(
                      "Diagnosis exceeds 200 characters. Shorten the transcript first.",
                    );
                    return false;
                  }
                  diagnosis(i, {
                    description: [d.description, text]
                      .filter(Boolean)
                      .join(" "),
                  });
                }}
              />
            )}
            <label>
              Coding
              <select
                value={d.system}
                onChange={(e) =>
                  diagnosis(i, {
                    system: e.target.value as Diagnosis["system"],
                    code: "",
                  })
                }
              >
                <option value="FREE_TEXT">Free text</option>
                <option value="ICD10">ICD-10 (manual)</option>
              </select>
            </label>
            {d.system === "ICD10" && (
              <label>
                Code
                <input
                  maxLength={40}
                  value={d.code}
                  onChange={(e) => diagnosis(i, { code: e.target.value })}
                />
              </label>
            )}
            <label>
              Certainty
              <select
                value={d.certainty}
                onChange={(e) =>
                  diagnosis(i, {
                    certainty: e.target.value as Diagnosis["certainty"],
                    ...(e.target.value === "RULED_OUT"
                      ? { primary: false }
                      : {}),
                  })
                }
              >
                <option value="PROVISIONAL">Provisional</option>
                <option value="CONFIRMED">Confirmed</option>
                <option value="RULED_OUT">Ruled out</option>
              </select>
            </label>
            <label className="clinical-check">
              <input
                type="checkbox"
                checked={d.primary}
                disabled={d.certainty === "RULED_OUT"}
                onChange={(e) => diagnosis(i, { primary: e.target.checked })}
              />
              Primary
            </label>
            <button
              type="button"
              onClick={() =>
                setDraft((v) => ({
                  ...v,
                  diagnoses: v.diagnoses.filter((_, n) => n !== i),
                }))
              }
            >
              Remove diagnosis {i + 1}
            </button>
          </div>
        ))}
        {editable && (
          <button
            type="button"
            disabled={draft.diagnoses.length >= 30}
            onClick={() =>
              setDraft((v) => ({
                ...v,
                diagnoses: [
                  ...v.diagnoses,
                  {
                    description: "",
                    system: "FREE_TEXT",
                    code: "",
                    certainty: "PROVISIONAL",
                    primary: !v.diagnoses.some((d) => d.primary),
                  },
                ],
              }))
            }
          >
            Add diagnosis
          </button>
        )}
        <h3>2. Doctor notes</h3>
        <label>
          Doctor notes / assessment
          <textarea
            aria-label="Doctor notes"
            rows={7}
            maxLength={10000}
            value={draft.assessment}
            onChange={(e) => {
              setDraft((v) => ({ ...v, assessment: e.target.value }));
              setSignConfirm(false);
            }}
          />
        </label>
        {ai && editable && (
          <VoiceInput
            base={careBase}
            label="doctor notes"
            onInsert={(text) => {
              if ((draft.assessment + " " + text).length > 10000) {
                setError(
                  "Notes exceed 10,000 characters. Shorten the transcript first.",
                );
                return false;
              }
              setDraft((v) => ({
                ...v,
                assessment: [v.assessment, text].filter(Boolean).join("\n"),
              }));
            }}
          />
        )}
        {ai && editable && <NoteSummary base={careBase} text={draft.assessment} onApply={text=>setDraft(v=>({...v,assessment:text}))}/>}
        <label>
          Plan / follow-up
          <textarea
            aria-label="Plan"
            rows={3}
            maxLength={10000}
            value={draft.plan}
            onChange={(e) => setDraft((v) => ({ ...v, plan: e.target.value }))}
          />
        </label>
        {ai && editable && (
          <VoiceInput
            base={careBase}
            label="plan"
            onInsert={(text) => {
              if ((draft.plan + " " + text).length > 10000) {
                setError(
                  "Plan exceeds 10,000 characters. Shorten the transcript first.",
                );
                return false;
              }
              setDraft((v) => ({
                ...v,
                plan: [v.plan, text].filter(Boolean).join("\n"),
              }));
            }}
          />
        )}
        <details>
          <summary>
            Additional SOAP details{" "}
            {draft.subjective || draft.objective ? "(existing content)" : ""}
          </summary>
          <p>Subjective records what the patient reports. Objective records measurements, examination findings and test results.</p>
          {(["subjective", "objective"] as const).map((field) => (
            <div key={field}>
              <label>{field}<textarea aria-label={field} maxLength={10000} rows={4} value={draft[field]}
                onChange={e=>setDraft(v=>({...v,[field]:e.target.value}))}/></label>
              {ai && editable && <VoiceInput base={careBase} label={field} onInsert={text=>{
                if ((draft[field] + '\n' + text).length > 10000) {setError('This field exceeds 10,000 characters. Shorten the transcript first.');return false;}
                setDraft(v=>({...v,[field]:[v[field],text].filter(Boolean).join('\n')}));
              }}/>}
            </div>
          ))}
        </details>
      </fieldset>
      {editable && !amending && (
        <button disabled={busy} onClick={() => void mutate("save")}>
          {busy ? "Saving…" : "Save clinical draft"}
        </button>
      )}
      {canSign &&
        doc?.status === "DRAFT" &&
        ["IN_PROGRESS", "COMPLETED"].includes(status) && (
          <div>
            <button
              disabled={busy || dirty}
              onClick={() => setSignConfirm(true)}
            >
              Review and sign
            </button>
            {signConfirm && (
              <p>
                I have reviewed the saved SOAP note and diagnoses. This records
                my identity and locks this version.{" "}
                <button
                  disabled={busy || dirty}
                  onClick={() => void mutate("sign")}
                >
                  Confirm signature
                </button>
              </p>
            )}
          </div>
        )}
      {canSign &&
        doc &&
        ["SIGNED", "AMENDED"].includes(doc.status) &&
        ["IN_PROGRESS", "COMPLETED"].includes(status) &&
        !amending && (
          <button
            disabled={busy}
            onClick={() => {
              setAmending(true);
              setReason("");
            }}
          >
            Create amendment
          </button>
        )}
      {(amending ||
        (doc &&
          doc.status !== "ENTERED_IN_ERROR" &&
          permissions.includes("clinical.error"))) && (
        <label>
          Reason (5–500 characters)
          <textarea
            aria-label="Clinical change reason"
            disabled={busy}
            minLength={5}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
      )}
      {amending && (
        <p>
          Review all fields. This saves and signs a new version immediately; the
          previous signed version remains in history.{" "}
          <button
            disabled={busy || reason.trim().length < 5}
            onClick={() => void mutate("amend")}
          >
            Sign amendment
          </button>{" "}
          <button
            disabled={busy}
            onClick={() => {
              if (!dirty || window.confirm("Discard this amendment?"))
                adopt(doc);
            }}
          >
            Cancel amendment
          </button>
        </p>
      )}
      {!amending &&
        doc &&
        doc.status !== "ENTERED_IN_ERROR" &&
        permissions.includes("clinical.error") && (
          <button
            disabled={busy || dirty || reason.trim().length < 5}
            onClick={() => void mutate("entered-in-error")}
          >
            Mark entered in error
          </button>
        )}
      {permissions.includes("care.read") && (
        <CareOrders
          org={org}
          encounterId={encounterId}
          status={status}
          permissions={permissions}
        />
      )}
      <details>
        <summary>Clinical revision history</summary>
        <h4>Revision history</h4>
        <p>
          Every saved version is retained. Timestamps use your browser timezone.
        </p>
        {doc?.revisions.map((r) => (
          <details key={r.id}>
            <summary>
              v{r.version} · {r.action.replaceAll("_", " ")} · {r.actorName} ·{" "}
              {time(r.createdAt)}
            </summary>
            {r.reason && (
              <p>
                <strong>Reason:</strong> {r.reason}
              </p>
            )}
            <Snapshot row={r.snapshot} />
          </details>
        ))}
      </details>
    </section>
  );
}
function Snapshot({ row }: { row: ClinicalSnapshot }) {
  return (
    <div>
      <p>
        Status: {row.status}
        {row.signedAt &&
          ` · Signed by ${row.signedByName} at ${time(row.signedAt)}`}
      </p>
      {(["subjective", "objective", "assessment", "plan"] as const).map((k) => (
        <div key={k}>
          <h5>{k}</h5>
          <p className="clinical-text">{row[k] || "—"}</p>
        </div>
      ))}
      <ul>
        {row.diagnoses.map((d, i) => (
          <li key={i}>
            {d.description} {d.code && `(${d.system}: ${d.code})`} ·{" "}
            {d.certainty} · {d.primary ? "Primary" : "Secondary"}
          </li>
        ))}
      </ul>
    </div>
  );
}
