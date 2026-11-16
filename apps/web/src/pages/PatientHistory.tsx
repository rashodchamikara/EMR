import { useEffect, useState } from "react";
import { apiJson } from "../api/api-client";
import { careError, carePath } from "./care.types";
import type { Allergy, AllergyProfile, Order } from "./care.types";
import type { ClinicalDocument } from "./clinical.types";
import { downloadReport, useCareDirty } from "./care-ui";
import { OrderSummary } from "./CareOrders";
type Visit = {
  id: string;
  number: string;
  status: string;
  reason: string;
  createdAt: string;
  facility: { name: string };
  clinicalDocument: ClinicalDocument | null;
  careOrders: Order[];
};
type History = {
  visits: Visit[];
  total: number;
  page: number;
  allergies: AllergyProfile | null;
};
export function PatientHistory({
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
  const base = carePath(org, encounterId);
  const [data, setData] = useState<History | null>(null),
    [page, setPage] = useState(1),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [edit, setEdit] = useState(false),
    [reload, setReload] = useState(0);
  const canWrite =
    permissions.includes("care.write") &&
    (roles.some(r=>["SYSTEM_ADMIN", "ORG_ADMIN"].includes(r)) ? ["OPEN", "IN_PROGRESS", "COMPLETED"] : ["IN_PROGRESS", "COMPLETED"]).includes(status);
  useEffect(() => {
    const c = new AbortController();
    setBusy(true);
    setError("");
    apiJson<History>(`${base}/history?page=${page}`, { signal: c.signal })
      .then((r) => {
        if (!c.signal.aborted) setData(r);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(careError(e));
      })
      .finally(() => {
        if (!c.signal.aborted) setBusy(false);
      });
    return () => c.abort();
  }, [base, page, reload]);
  return (
    <aside className="care-history" aria-label="Patient history">
      <header>
        <h3>Patient history & allergies</h3>
        <button disabled={busy || edit} onClick={() => setReload((v) => v + 1)}>
          Refresh history
        </button>
      </header>
      {error && <p role="alert">{error}</p>}
      <div
        className={
          "care-allergies " +
          (data?.allergies?.status === "RECORDED" ? "care-allergy-alert" : "")
        }
      >
        <strong>
          Allergies:{" "}
          {data?.allergies?.status === "NONE_KNOWN"
            ? "No known allergies"
            : data?.allergies?.status === "RECORDED"
              ? "Recorded"
              : "Not yet recorded / unknown"}
        </strong>
        {data?.allergies?.entries.map((a, i) => (
          <p key={i}>
            <strong>{a.substance}</strong> · {a.reaction} · {a.severity}
          </p>
        ))}
        {canWrite && !edit && data && (
          <button onClick={() => setEdit(true)}>Update allergies</button>
        )}
        {edit && data && (
          <AllergyEditor
            base={base}
            initial={data.allergies}
            onSaved={(a) => {
              setData((v) => (v ? { ...v, allergies: a } : v));
              setEdit(false);
            }}
            onClose={() => setEdit(false)}
          />
        )}
        {data?.allergies && (
          <details>
            <summary>Allergy history</summary>
            {data.allergies.events.map((e) => (
              <div key={e.id}>
                <p>
                  {e.actorName} · {new Date(e.createdAt).toLocaleString()}
                </p>
                <pre>{JSON.stringify(e.snapshot, null, 2)}</pre>
              </div>
            ))}
          </details>
        )}
      </div>
      <details open>
        <summary>Previous encounters ({data?.total ?? 0})</summary>
        {busy && <p role="status">Loading history…</p>}
        {!busy && data?.total === 0 && (
          <p>
            No previous encounters recorded for this patient in this
            organization.
          </p>
        )}
        {data?.visits.map((v) => (
          <details key={v.id} className="care-previous">
            <summary>
              {new Date(v.createdAt).toLocaleDateString()} · {v.number} ·{" "}
              {v.status} · {v.facility.name}
            </summary>
            <p>{v.reason}</p>
            {v.clinicalDocument ? (
              <div>
                <strong>Clinical note: {v.clinicalDocument.status}</strong>
                {v.clinicalDocument.status === "ENTERED_IN_ERROR" ? (
                  <p>
                    Entered in error — do not use as current clinical
                    information.
                  </p>
                ) : (
                  <>
                    {v.clinicalDocument.status === "DRAFT" && (
                      <p>Unsigned draft — not a finalized note.</p>
                    )}
                    <ul>
                      {v.clinicalDocument.diagnoses.map((d, i) => (
                        <li key={i}>
                          {d.description} · {d.certainty}
                        </li>
                      ))}
                    </ul>
                    {(
                      ["subjective", "objective", "assessment", "plan"] as const
                    ).map((k) => (
                      <div key={k}>
                        <strong>{k}</strong>
                        <p className="care-text">
                          {v.clinicalDocument![k] || "—"}
                        </p>
                      </div>
                    ))}
                  </>
                )}
              </div>
            ) : (
              <p>No clinical note recorded.</p>
            )}
            {v.careOrders.map((o) => (
              <div className="care-order" key={o.id}>
                <strong>
                  {o.content.name} · {o.kind} · {o.status}
                </strong>
                <OrderSummary row={o} />
                {o.reports.map((r) => (
                  <p key={r.id}>
                    {r.name} · {r.status}
                    {r.status === "AVAILABLE" && (
                      <button
                        onClick={() =>
                          void downloadReport(
                            carePath(org, v.id),
                            o.id,
                            r,
                          ).catch((e) => setError(careError(e)))
                        }
                      >
                        Download report
                      </button>
                    )}
                  </p>
                ))}
              </div>
            ))}
          </details>
        ))}
        <div className="care-actions">
          <button
            disabled={busy || edit || page <= 1}
            onClick={() => setPage((v) => v - 1)}
          >
            Newer
          </button>
          <span>Page {page}</span>
          <button
            disabled={busy || edit || page * 10 >= (data?.total ?? 0)}
            onClick={() => setPage((v) => v + 1)}
          >
            Older
          </button>
        </div>
      </details>
    </aside>
  );
}
export function AllergyEditor({
  base,
  initial,
  onSaved,
  onClose,
}: {
  base: string;
  initial: AllergyProfile | null;
  onSaved: (a: AllergyProfile) => void;
  onClose: () => void;
}) {
  const [status, setStatus] = useState(initial?.status ?? "UNKNOWN"),
    [entries, setEntries] = useState<Allergy[]>(initial?.entries ?? []),
    [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const dirty =
    !!reason ||
    status !== (initial?.status ?? "UNKNOWN") ||
    JSON.stringify(entries) !== JSON.stringify(initial?.entries ?? []);
  useCareDirty(dirty || busy);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      onSaved(
        await apiJson<AllergyProfile>(`${base}/allergies`, {
          method: "PUT",
          body: JSON.stringify({
            expectedVersion: initial?.version ?? 0,
            status,
            entries,
            reason,
          }),
        }),
      );
    } catch (e) {
      setError(careError(e));
    } finally {
      setBusy(false);
    }
  }
  function patch(i: number, p: Partial<Allergy>) {
    setEntries((v) => v.map((e, n) => (n === i ? { ...e, ...p } : e)));
  }
  return (
    <form onSubmit={(e) => void save(e)}>
      <fieldset disabled={busy}>
        <label>
          Allergy status
          <select
            value={status}
            onChange={(e) => {
              const next = e.target.value;
              if (
                entries.length &&
                next !== "RECORDED" &&
                !window.confirm(
                  "Clear the active allergy list? Previous versions remain in history.",
                )
              )
                return;
              setStatus(next);
              if (next !== "RECORDED") setEntries([]);
            }}
          >
            <option value="UNKNOWN">Unknown / not reviewed</option>
            <option value="NONE_KNOWN">No known allergies</option>
            <option value="RECORDED">Recorded allergies</option>
          </select>
        </label>
        {status === "RECORDED" && (
          <>
            {entries.map((a, i) => (
              <div className="care-fields" key={i}>
                <label>
                  Substance
                  <input
                    required
                    maxLength={200}
                    value={a.substance}
                    onChange={(e) => patch(i, { substance: e.target.value })}
                  />
                </label>
                <label>
                  Reaction
                  <input
                    required
                    maxLength={500}
                    value={a.reaction}
                    onChange={(e) => patch(i, { reaction: e.target.value })}
                  />
                </label>
                <label>
                  Severity
                  <select
                    value={a.severity}
                    onChange={(e) => patch(i, { severity: e.target.value })}
                  >
                    {["UNKNOWN", "MILD", "MODERATE", "SEVERE"].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => setEntries((v) => v.filter((_, n) => n !== i))}
                >
                  Remove
                </button>
              </div>
            ))}
            <button
              type="button"
              disabled={entries.length >= 50}
              onClick={() =>
                setEntries((v) => [
                  ...v,
                  { substance: "", reaction: "", severity: "UNKNOWN" },
                ])
              }
            >
              Add allergy
            </button>
          </>
        )}
        <label>
          Reason / review note
          <textarea
            required
            minLength={5}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button>Save allergies</button>
        <button
          type="button"
          onClick={() => {
            if (!dirty || window.confirm("Discard allergy changes?")) onClose();
          }}
        >
          Close
        </button>
      </fieldset>
    </form>
  );
}
