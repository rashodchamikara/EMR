import { PharmacyAvailability, PharmacyCataloguePicker } from "./PharmacyAvailability";
import "./pharmacy.css";
import { StructuredResults } from "./StructuredResults";
import { useEffect, useState } from "react";
import { apiJson } from "../api/api-client";
import {
  blankInvestigation,
  blankMedication,
  calculateQuantity,
  careError,
  carePath,
} from "./care.types";
import type { Investigation, Medication, Order } from "./care.types";
import { downloadReport, useCareDirty } from "./care-ui";
import { MedicationLookup } from "./MedicationLookup";
import { VoiceInput } from "./VoiceInput";
export function CareOrders({
  org,
  encounterId,
  status,
  permissions,
}: {
  org: string;
  encounterId: string;
  status: string;
  permissions: string[];
}) {
  const base = carePath(org, encounterId),
    canWrite =
      permissions.includes("care.write") &&
      ["IN_PROGRESS", "COMPLETED"].includes(status),
    canUpload =
      permissions.includes("care.reports.upload") && status !== "CANCELLED";
  const [rows, setRows] = useState<Order[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<{
      row: Order | null;
      kind: string;
    } | null>(null),
    [review, setReview] = useState<Order | null>(null),
    [confirmed, setConfirmed] = useState(false),
    [notice, setNotice] = useState("");
  useEffect(() => {
    const c = new AbortController();
    apiJson<Order[]>(`${base}/orders`, { signal: c.signal })
      .then((r) => {
        if (!c.signal.aborted) setRows(r);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(careError(e));
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [base]);
  function adopt(row: Order) {
    setRows((v) =>
      v.some((x) => x.id === row.id)
        ? v.map((x) => (x.id === row.id ? row : x))
        : [...v, row],
    );
    setReview(null);
    setConfirmed(false);
  }
  async function action(row: Order, action: "ISSUE" | "CANCEL") {
    const reason =
      action === "CANCEL"
        ? window.prompt("Cancel this order (remaining quantity only; previously dispensed stock is not restored). Reason (at least 5 characters):")
        : "";
    if (reason === null) return;
    setBusy(true);
    setError("");
    try {
      adopt(
        await apiJson<Order>(`${base}/orders/${row.id}/action`, {
          method: "POST",
          body: JSON.stringify({
            expectedVersion: row.version,
            action,
            reason,
            reviewed: action === "ISSUE" && confirmed,
          }),
        }),
      );
      setNotice(
        action === "ISSUE"
          ? "Order issued."
          : "Order cancelled; original retained.",
      );
    } catch (e) {
      setError(careError(e));
    } finally {
      setBusy(false);
    }
  }
  async function reload() {
    setBusy(true);
    try {
      setRows(await apiJson<Order[]>(`${base}/orders`));
      setReview(null);
      setError("");
    } catch (e) {
      setError(careError(e));
    } finally {
      setBusy(false);
    }
  }
  if (!permissions.includes("care.read"))
    return <p>Order access requires care.read permission.</p>;
  return (
    <section
      className="care-section"
      aria-label="Prescriptions and investigations"
    >
      <header>
        <h3>3. Prescriptions & investigations</h3>
        <button
          type="button"
          disabled={busy || !!editor}
          onClick={() => void reload()}
        >
          Refresh orders
        </button>
      </header>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {loading ? (
        <p>Loading orders…</p>
      ) : (
        <>
          {!canWrite && (
            <p>
              Start the encounter and use its assigned practitioner account to
              write orders.
            </p>
          )}
          {["MEDICATION", "INVESTIGATION"].map((group) => (
            <section key={group}>
              <h4>
                {group === "MEDICATION"
                  ? "Medication prescriptions"
                  : "Scans, imaging & laboratory requests"}
              </h4>
              {canWrite && !editor && (
                <div className="care-actions">
                  {(group === "MEDICATION"
                    ? ["MEDICATION"]
                    : ["LAB", "IMAGING", "OTHER"]
                  ).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      disabled={busy}
                      onClick={() => setEditor({ row: null, kind })}
                    >
                      Add{" "}
                      {kind === "MEDICATION"
                        ? "medicine"
                        : kind === "LAB"
                          ? "blood / lab work"
                          : kind === "IMAGING"
                            ? "scan / imaging"
                            : "other investigation"}
                    </button>
                  ))}
                </div>
              )}
              {rows
                .filter(
                  (r) => (r.kind === "MEDICATION") === (group === "MEDICATION"),
                )
                .map((row) => (
                  <article className="care-order" key={row.id}>
                    <header>
                      <strong>{row.content.name}</strong>
                      <span>
                        {row.kind} · {row.status} · v{row.version}
                      </span>
                    </header>
                    <OrderSummary row={row} />
                    {canWrite && row.status === "DRAFT" && !editor && (
                      <>
                        <button
                          disabled={busy}
                          onClick={() => setEditor({ row, kind: row.kind })}
                        >
                          Edit draft
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => {
                            setReview(row);
                            setConfirmed(false);
                          }}
                        >
                          Review & issue
                        </button>
                      </>
                    )}
                    {canWrite && row.status !== "CANCELLED" && row.pharmacyFulfillment?.status !== "DISPENSED" && !editor && (
                      <button
                        disabled={busy}
                        onClick={() => void action(row, "CANCEL")}
                      >
                        Cancel order
                      </button>
                    )}
                    {row.kind !== "MEDICATION" && (
                      <Reports
                        base={base}
                        row={row}
                        canUpload={canUpload}
                        busy={busy}
                        setBusy={setBusy}
                        onUpdate={adopt}
                        onError={setError}
                      />
                    )}
                    {row.kind !== "MEDICATION" && (
                      <StructuredResults
                        key={row.id}
                        base={base}
                        orderId={row.id}
                        orderStatus={row.status}
                        canEnter={canUpload}
                        canReview={canWrite}
                      />
                    )}
                    <details>
                      <summary>Order audit history</summary>
                      {row.events?.map((e) => (
                        <div key={e.id}>
                          <p>
                            v{e.version} · {e.action} · {e.actorName} ·{" "}
                            {new Date(e.createdAt).toLocaleString()}
                          </p>
                          <pre>{JSON.stringify(e.snapshot, null, 2)}</pre>
                        </div>
                      ))}
                    </details>
                  </article>
                ))}
              {!rows.some(
                (r) => (r.kind === "MEDICATION") === (group === "MEDICATION"),
              ) && <p>No items recorded.</p>}
            </section>
          ))}
        </>
      )}
      {editor && (
        <OrderEditor
          key={editor.row?.id ?? editor.kind}
          base={base}
          initial={editor.row}
          kind={editor.kind}
          ai={permissions.includes("care.ai")}
          onSaved={(row) => {
            adopt(row);
            setEditor(null);
            setNotice("Draft saved. Review and issue when ready.");
          }}
          onClose={() => setEditor(null)}
        />
      )}
      {review && (
        <section className="care-review" aria-label="Review order">
          <h4>Review before issuing</h4>
          <OrderSummary row={review} />
          {review.kind === "MEDICATION" && <PharmacyAvailability base={base} med={review.content as Medication}/>}
          <label>
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />{" "}
            I reviewed this order, the patient’s allergies, and the prescribing
            / investigation details.
          </label>
          <button
            disabled={busy || !confirmed}
            onClick={() => void action(review, "ISSUE")}
          >
            Confirm & issue
          </button>
          <button disabled={busy} onClick={() => setReview(null)}>
            Back
          </button>
        </section>
      )}
    </section>
  );
}
export function OrderSummary({ row }: { row: Order }) {
  if (row.kind === "MEDICATION") {
    const m = row.content as Medication;
    return (
      <div>
        <p>
          {m.strength || "Strength not entered"} ·{" "}
          {m.form || "Form not entered"}
        </p>
        <p>
          {m.dose || "Dose not entered"} · {m.route || "Route not entered"} ·{" "}
          {m.frequency || "Frequency not entered"} ·{" "}
          {m.duration || "Duration not entered"}
        </p>
        <p>
          Dispense: {m.quantity ?? "—"} {m.quantityUnit}
        </p>
        <p className="care-text">{m.instructions}</p>
        {row.status !== "DRAFT" && <p className="ph-availability"><strong>Pharmacy:</strong> {row.pharmacyFulfillment?.status?.replaceAll('_',' ')??(row.status==='CANCELLED'?'CANCELLED':'PENDING')} · Issued {((row.pharmacyFulfillment?.issuedMilli??0)/1000)} of {m.quantity??'—'} {m.quantityUnit}{row.pharmacyFulfillment?.reason&&` · ${row.pharmacyFulfillment.reason}`}{row.status==='CANCELLED'&&' · Order cancelled; historical dispensing retained.'}</p>}
      </div>
    );
  }
  const i = row.content as Investigation;
  return (
    <div>
      <p>
        {i.priority} · {i.indication || "Indication not entered"}
      </p>
      <p className="care-text">{i.instructions}</p>
    </div>
  );
}
function Reports({
  base,
  row,
  canUpload,
  busy,
  setBusy,
  onUpdate,
  onError,
}: {
  base: string;
  row: Order;
  canUpload: boolean;
  busy: boolean;
  setBusy: (b: boolean) => void;
  onUpdate: (o: Order) => void;
  onError: (e: string) => void;
}) {
  const [file, setFile] = useState<File | null>(null),
    [requestId, setRequestId] = useState(() => crypto.randomUUID());
  useCareDirty(!!file);
  async function upload() {
    if (!file) return;
    setBusy(true);
    onError("");
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("expectedVersion", String(row.version));
      body.set("requestId", requestId);
      onUpdate(
        await apiJson<Order>(`${base}/orders/${row.id}/reports`, {
          method: "POST",
          body,
        }),
      );
      setFile(null);
      setRequestId(crypto.randomUUID());
    } catch (e) {
      onError(careError(e));
    } finally {
      setBusy(false);
    }
  }
  async function mark(id: string) {
    const reason = window.prompt(
      "Reason this report was attached in error (at least 5 characters):",
    );
    if (!reason) return;
    setBusy(true);
    try {
      onUpdate(
        await apiJson<Order>(
          `${base}/orders/${row.id}/reports/${id}/entered-in-error`,
          {
            method: "POST",
            body: JSON.stringify({ expectedVersion: row.version, reason }),
          },
        ),
      );
    } catch (e) {
      onError(careError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <h5>Attached reports</h5>
      {!row.reports.length && <p>No report attached yet.</p>}
      {row.reports.map((r) => (
        <p key={r.id}>
          {r.name} · {(r.size / 1024).toFixed(0)} KB · {r.uploadedBy} ·{" "}
          {new Date(r.createdAt).toLocaleString()} · {r.status}{" "}
          {r.status === "AVAILABLE" && (
            <>
              <button
                type="button"
                onClick={() =>
                  void downloadReport(base, row.id, r).catch((e) =>
                    onError(careError(e)),
                  )
                }
              >
                Download report
              </button>
              {canUpload && (
                <button disabled={busy} onClick={() => void mark(r.id)}>
                  Mark attached in error
                </button>
              )}
            </>
          )}
        </p>
      ))}
      {canUpload && row.status === "ISSUED" && (
        <div>
          <label>
            Attach PDF / PNG / JPEG (8 MiB maximum)
            <input
              key={requestId}
              type="file"
              accept="application/pdf,image/png,image/jpeg"
              disabled={busy}
              onChange={(e) => {
                const selected = e.target.files?.[0] ?? null;
                if (selected && selected.size > 8 * 1024 * 1024) {
                  onError("Maximum file size is 8 MiB.");
                  return;
                }
                setFile(selected);
                setRequestId(crypto.randomUUID());
              }}
            />
          </label>
          <button disabled={busy || !file} onClick={() => void upload()}>
            Upload report
          </button>
          {file && <span>{file.name}</span>}
        </div>
      )}
    </div>
  );
}
export function OrderEditor({
  base,
  initial,
  kind,
  ai,
  onSaved,
  onClose,
}: {
  base: string;
  initial: Order | null;
  kind: string;
  ai: boolean;
  onSaved: (o: Order) => void;
  onClose: () => void;
}) {
  const [med, setMed] = useState<Medication>(() =>
      initial ? (initial.content as Medication) : blankMedication(),
    ),
    [inv, setInv] = useState<Investigation>(() =>
      initial ? (initial.content as Investigation) : blankInvestigation(),
    );
  const [requestId] = useState(() => initial?.requestId ?? crypto.randomUUID()),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [units, setUnits] = useState(""),
    [perDay, setPerDay] = useState(""),
    [days, setDays] = useState("");
  const isMed = kind === "MEDICATION",
    value = isMed ? med : inv,
    dirty =
      JSON.stringify(value) !==
      JSON.stringify(
        initial?.content ?? (isMed ? blankMedication() : blankInvestigation()),
      );
  useCareDirty(dirty || busy);
  const quantity = calculateQuantity(
    Number(units),
    Number(perDay),
    Number(days),
  );
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      onSaved(
        await apiJson<Order>(
          `${base}/orders${initial ? "/" + initial.id : ""}`,
          {
            method: initial ? "PUT" : "POST",
            body: JSON.stringify({
              expectedVersion: initial?.version ?? 0,
              requestId,
              kind,
              ...(isMed ? { medication: med } : { investigation: inv }),
            }),
          },
        ),
      );
    } catch (e) {
      setError(careError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="care-editor" onSubmit={(e) => void save(e)}>
      <h4>
        {initial ? "Edit" : "New"}{" "}
        {isMed ? "prescription" : kind.toLowerCase() + " request"}
      </h4>
      {error && <p role="alert">{error} Your input is preserved.</p>}
      <fieldset disabled={busy}>
        {isMed ? (
          <>
            <label>
              Medicine name
              <input
                required
                maxLength={200}
                value={med.name}
                onChange={(e) =>
                  setMed((v) => ({ ...v, name: e.target.value, pharmacyProductId:undefined }))
                }
              />
            </label>
            <PharmacyCataloguePicker base={base} query={med.name} selectedId={med.pharmacyProductId} onSelect={p=>setMed(v=>({...v,pharmacyProductId:p.id,name:p.name,strength:p.strength,form:p.form,quantityUnit:p.unit}))}/>
            {med.pharmacyProductId&&<p>Exact catalogue product linked. <button type="button" onClick={()=>setMed(v=>({...v,pharmacyProductId:undefined}))}>Clear catalogue link</button></p>}
            {ai && (
              <MedicationLookup
                base={base}
                query={med.name}
                onSelect={(s) =>
                  setMed((v) => ({
                    ...v,
                    pharmacyProductId:undefined,
                    name: s.name,
                    strength: s.strength,
                    form: s.form,
                  }))
                }
              />
            )}
            <div className="care-fields">
              {(
                [
                  "strength",
                  "form",
                  "dose",
                  "route",
                  "frequency",
                  "duration",
                  "quantityUnit",
                ] as const
              ).map((k) => (
                <label key={k}>
                  {
                    {
                      strength: "Strength",
                      form: "Dosage form",
                      dose: "Dose per administration",
                      route: "Route",
                      frequency: "Frequency",
                      duration: "Duration / review date",
                      quantityUnit: "Dispensing unit",
                    }[k]
                  }
                  <input
                    maxLength={k === "quantityUnit" ? 60 : 100}
                    value={med[k]}
                    onChange={(e) =>
                      setMed((v) => ({ ...v, [k]: e.target.value, ...(["strength","form","quantityUnit"].includes(k)?{pharmacyProductId:undefined}:{}) }))
                    }
                  />
                </label>
              ))}
              <label>
                Quantity to dispense
                <input
                  type="number"
                  min="0.001"
                  max="100000"
                  step="0.001"
                  value={med.quantity ?? ""}
                  onChange={(e) =>
                    setMed((v) => ({
                      ...v,
                      quantity:
                        e.target.value === ""
                          ? undefined
                          : Number(e.target.value),
                    }))
                  }
                />
              </label>
            </div>
            <PharmacyAvailability base={base} med={med}/>
            <p className="ph-availability">For medical supplies or devices, record the required specification and use instructions. Enter N/A only for truly non-applicable dosing fields; do not invent dosing information.</p>
            <details>
              <summary>
                Quantity calculator (fixed countable units only)
              </summary>
              <p>
                For a fixed schedule: units per dose × doses per day × days. Do
                not use for PRN, tapering, variable doses or pack-size
                conversions. Check that these inputs match your prescription.
              </p>
              <div className="care-fields">
                {[
                  [units, setUnits, "Units per dose"],
                  [perDay, setPerDay, "Doses per day"],
                  [days, setDays, "Number of days"],
                ].map(([v, set, label]) => (
                  <label key={String(label)}>
                    {String(label)}
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={v as string}
                      onChange={(e) =>
                        (set as (v: string) => void)(e.target.value)
                      }
                    />
                  </label>
                ))}
              </div>
              <button
                type="button"
                disabled={quantity === null}
                onClick={() => {
                  if (quantity !== null) setMed((v) => ({ ...v, quantity }));
                }}
              >
                Use calculated quantity {quantity ?? "—"}
              </button>
            </details>
          </>
        ) : (
          <>
            <label>
              Test / scan name
              <input
                required
                maxLength={200}
                value={inv.name}
                onChange={(e) =>
                  setInv((v) => ({ ...v, name: e.target.value }))
                }
              />
            </label>
            <label>
              Clinical indication
              <textarea
                maxLength={500}
                value={inv.indication}
                onChange={(e) =>
                  setInv((v) => ({ ...v, indication: e.target.value }))
                }
              />
            </label>
            <label>
              Priority
              <select
                value={inv.priority}
                onChange={(e) =>
                  setInv((v) => ({
                    ...v,
                    priority: e.target.value as Investigation["priority"],
                  }))
                }
              >
                <option>ROUTINE</option>
                <option>URGENT</option>
              </select>
            </label>
          </>
        )}
        <label>
          Instructions
          <textarea
            maxLength={1000}
            value={value.instructions}
            onChange={(e) =>
              isMed
                ? setMed((v) => ({ ...v, instructions: e.target.value }))
                : setInv((v) => ({ ...v, instructions: e.target.value }))
            }
          />
        </label>
        {ai && (
          <VoiceInput
            base={base}
            label="instructions"
            onInsert={(text) => {
              if ((value.instructions + " " + text).length > 1000) {
                setError(
                  "Instructions would exceed 1,000 characters. Shorten the transcript first.",
                );
                return false;
              }
              if (isMed)
                setMed((v) => ({
                  ...v,
                  instructions: [v.instructions, text]
                    .filter(Boolean)
                    .join(" "),
                }));
              else
                setInv((v) => ({
                  ...v,
                  instructions: [v.instructions, text]
                    .filter(Boolean)
                    .join(" "),
                }));
            }}
          />
        )}
        <button type="submit">{busy ? "Saving…" : "Save draft item"}</button>
        <button
          type="button"
          onClick={() => {
            if (!dirty || window.confirm("Discard this unsaved item?"))
              onClose();
          }}
        >
          Close editor
        </button>
      </fieldset>
    </form>
  );
}
