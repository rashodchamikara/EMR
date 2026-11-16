import { leaveEncounter } from "./care-ui";
import { ClinicalPanel } from "./ClinicalPanel";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useSearchParams } from "react-router";
import { useAuth } from "../auth/useAuth";
import { apiJson } from "../api/api-client";
import { label, person, stamp, read } from "./appointments-api";
import { encounterPath, encounterStatuses } from "./encounters-api";
import type {
  AppointmentContext,
  Encounter,
  EncounterStatus,
  EncounterType,
  Facility,
  Page,
  PatientOption,
  Resources,
} from "./encounters-api";
import "./encounters.css";
const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "Request failed.";
export function EncountersPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  if (!user?.organizationId)
    return <p>Select an organization to view encounters.</p>;
  if (!user.permissions.includes("encounters.read"))
    return <p>You do not have permission to view encounters.</p>;
  return (
    <EncountersWorkspace
      key={user.organizationId}
      org={user.organizationId}
      permissions={user.permissions}
      encounterId={params.get("encounterId") ?? ""}
      appointmentId={params.get("appointmentId") ?? ""}
    />
  );
}
export function EncountersWorkspace({
  org,
  permissions,
  encounterId = "",
  appointmentId = "",
}: {
  org: string;
  permissions: string[];
  encounterId?: string;
  appointmentId?: string;
}) {
  const base = encounterPath(org),
    canCreate = permissions.includes("encounters.create"),
    canUpdate = permissions.includes("encounters.update");
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [facility, setFacility] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [patientFilter, setPatientFilter] = useState<PatientOption | null>(
    null,
  );
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<Page<Encounter> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [detail, setDetail] = useState<Encounter | null>(null);
  const [editor, setEditor] = useState<{
    initial: Encounter | null;
    source: AppointmentContext | null;
  } | null>(null);
  const openRequest = useRef(0);
  const [opening, setOpening] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    read<Facility[]>(`${base}/facilities`, c.signal)
      .then(setFacilities)
      .catch((e) => {
        if (!c.signal.aborted) setError(errorText(e));
      });
    return () => c.abort();
  }, [base]);
  useEffect(() => {
    const c = new AbortController();
    setLoading(true);
    setData(null);
    const q = new URLSearchParams({ page: String(page), limit: "20" });
    if (facility) q.set("facilityId", facility);
    if (status) q.set("status", status);
    if (query) q.set("search", query);
    if (patientFilter) q.set("patientId", patientFilter.id);
    read<Page<Encounter>>(`${base}?${q}`, c.signal)
      .then(setData)
      .catch((e) => {
        if (!c.signal.aborted) setError(errorText(e));
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [base, facility, status, query, patientFilter, page, revision]);
  useEffect(() => {
    const c = new AbortController();
    if (!encounterId && !appointmentId) return () => c.abort();
    setError("");
    setOpening(true);
    (async () => {
      if (encounterId) {
        const a = await read<Encounter>(`${base}/${encounterId}`, c.signal);
        if (!c.signal.aborted) setDetail(a);
      } else {
        const a = await read<AppointmentContext>(
          `${base}/appointment-context/${appointmentId}`,
          c.signal,
        );
        if (a.encounter) {
          const e = await read<Encounter>(
            `${base}/${a.encounter.id}`,
            c.signal,
          );
          if (!c.signal.aborted) setDetail(e);
        } else if (
          canCreate &&
          ["CHECKED_IN", "IN_PROGRESS"].includes(a.status)
        ) {
          if (!c.signal.aborted) setEditor({ initial: null, source: a });
        } else
          throw new Error(
            "Check in the appointment and obtain encounter creation permission before opening a visit.",
          );
      }
    })()
      .catch((e) => {
        if (!c.signal.aborted) setError(errorText(e));
      })
      .finally(() => {
        if (!c.signal.aborted) setOpening(false);
      });
    return () => c.abort();
  }, [base, encounterId, appointmentId, canCreate]);
  async function open(id: string) {
    if (!leaveEncounter()) return;
    const token = ++openRequest.current;
    setOpening(true);
    setError("");
    try {
      const row = await read<Encounter>(`${base}/${id}`);
      if (token === openRequest.current) {
        setDetail(row);
        setEditor(null);
      }
    } catch (e) {
      if (token === openRequest.current) setError(errorText(e));
    } finally {
      if (token === openRequest.current) setOpening(false);
    }
  }
  const refresh = () => {
    setError("");
    setRevision((n) => n + 1);
  };
  const saved = (row: Encounter) => {
    setEditor(null);
    setNotice(`${row.number} saved.`);
    refresh();
    void open(row.id);
  };
  return (
    <section className="encounters">
      <header className="en-header">
        <div>
          <h1>Encounters</h1>
          <p>
            Manage outpatient visits from arrival to completion. Times use{" "}
            {Intl.DateTimeFormat().resolvedOptions().timeZone}.
          </p>
        </div>
        {canCreate && (
          <button
            disabled={!facilities.some((f) => f.status === "ACTIVE")}
            onClick={() => {
              if (!leaveEncounter()) return;
              setEditor({ initial: null, source: null });
              setDetail(null);
              setNotice("");
            }}
          >
            New encounter
          </button>
        )}
      </header>
      {error && (
        <p role="alert" className="en-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="en-success">
          {notice}
        </p>
      )}
      <div className="en-toolbar">
        <label>
          Facility
          <select
            value={facility}
            onChange={(e) => {
              setFacility(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All facilities</option>
            {facilities.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
                {f.status !== "ACTIVE" ? ` (${label(f.status)})` : ""}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            {encounterStatuses.map((s) => (
              <option key={s} value={s}>
                {label(s)}
              </option>
            ))}
          </select>
        </label>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(search.trim());
            setPage(1);
          }}
        >
          <label>
            Search visits
            <input
              value={search}
              maxLength={100}
              placeholder="Patient name, MRN or encounter number"
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <button>Search</button>
        </form>
        <button disabled={loading} onClick={refresh}>
          Refresh
        </button>
      </div>
      {patientFilter && (
        <p>
          Visit history for{" "}
          <strong>
            {person(patientFilter)} · {patientFilter.medicalRecordNumber}
          </strong>{" "}
          <button
            onClick={() => {
              setPatientFilter(null);
              setPage(1);
            }}
          >
            Clear patient filter
          </button>
        </p>
      )}
      {loading ? (
        <p role="status">Loading visits…</p>
      ) : (
        <>
          <p>{data?.meta.total ?? 0} visits · newest first</p>
          <div className="en-table">
            <table>
              <thead>
                <tr>
                  <th>Visit</th>
                  <th>Patient</th>
                  <th>Care team</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {data?.data.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <strong>{a.number}</strong>
                      <small>{stamp(a.createdAt)}</small>
                      <small>
                        {a.appointment?.number ?? "Walk-in"} · {label(a.type)}
                      </small>
                    </td>
                    <td>
                      {person(a.patient)}
                      <small>{a.patient.medicalRecordNumber}</small>
                    </td>
                    <td>
                      {person(a.practitioner.membership.user)}
                      <small>
                        {a.facility.name} ·{" "}
                        {a.department?.name ?? "No department"}
                      </small>
                    </td>
                    <td>
                      <span className="en-badge">{label(a.status)}</span>
                    </td>
                    <td>
                      <button
                        disabled={opening}
                        onClick={() => void open(a.id)}
                      >
                        Open visit
                      </button>{" "}
                      <button
                        onClick={() => {
                          setPatientFilter(a.patient);
                          setFacility("");
                          setStatus("");
                          setQuery("");
                          setSearch("");
                          setPage(1);
                        }}
                      >
                        Patient visits
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data?.data.length === 0 && <p>No encounters match this view.</p>}
          </div>
          <div className="en-toolbar">
            <button disabled={page <= 1} onClick={() => setPage((n) => n - 1)}>
              Previous page
            </button>
            <span>
              Page {page} of {Math.max(data?.meta.totalPages ?? 1, 1)}
            </span>
            <button
              disabled={!data || page >= data.meta.totalPages}
              onClick={() => setPage((n) => n + 1)}
            >
              Next page
            </button>
          </div>
        </>
      )}
      {opening && <p role="status">Loading encounter…</p>}
      {editor && (
        <EncounterEditor
          key={editor.initial?.id ?? editor.source?.id ?? "new"}
          org={org}
          facilities={facilities}
          defaultFacility={facility}
          initial={editor.initial}
          source={editor.source}
          close={() => setEditor(null)}
          saved={saved}
        />
      )}
      {detail && !editor && (
        <EncounterDetail
          key={`${detail.id}-${detail.version}`}
          org={org}
          row={detail}
          canUpdate={canUpdate}
          close={() => setDetail(null)}
          edit={() => setEditor({ initial: detail, source: null })}
          reload={() => void open(detail.id)}
          saved={saved}
        />
      )}
    </section>
  );
}
function EncounterEditor({
  org,
  facilities,
  defaultFacility,
  initial,
  source,
  close,
  saved,
}: {
  org: string;
  facilities: Facility[];
  defaultFacility: string;
  initial: Encounter | null;
  source: AppointmentContext | null;
  close: () => void;
  saved: (a: Encounter) => void;
}) {
  const base = encounterPath(org);
  const [mode, setMode] = useState<"appointment" | "walkin">(
    source || initial?.appointmentId
      ? "appointment"
      : initial
        ? "walkin"
        : "appointment",
  );
  const [facilityId, setFacilityId] = useState(
    initial?.facilityId ?? source?.facilityId ?? defaultFacility ?? "",
  );
  const [appointment, setAppointment] = useState<AppointmentContext | null>(
    source,
  );
  const [patient, setPatient] = useState<PatientOption | null>(
    initial?.patient ?? source?.patient ?? null,
  );
  const [practitionerId, setPractitionerId] = useState(
    initial?.practitionerId ?? source?.practitionerId ?? "",
  );
  const [type, setType] = useState<EncounterType>(
    initial?.type ?? "OUTPATIENT",
  );
  const [reason, setReason] = useState(initial?.reason ?? source?.reason ?? "");
  const [departmentId, setDepartmentId] = useState(initial?.departmentId ?? "");
  const [participantIds, setParticipantIds] = useState(
    initial?.participants.map((p) => p.practitionerId) ?? [],
  );
  const [resources, setResources] = useState<Resources>({
    departments: [],
    practitioners: [],
  });
  const [resourceLoading, setResourceLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [lookup, setLookup] = useState("");
  const [lookupPage, setLookupPage] = useState(1);
  const [lookupRevision, setLookupRevision] = useState(0);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [patients, setPatients] = useState<Page<PatientOption> | null>(null);
  const [appointments, setAppointments] =
    useState<Page<AppointmentContext> | null>(null);
  const request = useRef<{ body: string; id: string } | null>(null);
  useEffect(() => {
    const c = new AbortController();
    setResources({ departments: [], practitioners: [] });
    if (!facilityId) {
      setResourceLoading(false);
      return () => c.abort();
    }
    setResourceLoading(true);
    read<Resources>(`${base}/resources?facilityId=${facilityId}`, c.signal)
      .then(setResources)
      .catch((e) => {
        if (!c.signal.aborted) setError(errorText(e));
      })
      .finally(() => {
        if (!c.signal.aborted) setResourceLoading(false);
      });
    return () => c.abort();
  }, [base, facilityId]);
  useEffect(() => {
    const c = new AbortController();
    setPatients(null);
    setAppointments(null);
    if (
      initial ||
      (mode === "appointment" && !facilityId) ||
      (mode === "walkin" && lookup.length < 2)
    ) {
      setLookupLoading(false);
      return () => c.abort();
    }
    setLookupLoading(true);
    const q = new URLSearchParams({ page: String(lookupPage) });
    if (mode === "appointment") q.set("facilityId", facilityId);
    if (lookup) q.set("search", lookup);
    read<Page<AppointmentContext> | Page<PatientOption>>(
      `${base}/${mode === "appointment" ? "appointment-options" : "patient-options"}?${q}`,
      c.signal,
    )
      .then((v) => {
        if (mode === "appointment")
          setAppointments(v as Page<AppointmentContext>);
        else setPatients(v as Page<PatientOption>);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(errorText(e));
      })
      .finally(() => {
        if (!c.signal.aborted) setLookupLoading(false);
      });
    return () => c.abort();
  }, [base, facilityId, mode, lookup, lookupPage, lookupRevision, initial]);
  function resetIdentity() {
    setAppointment(null);
    setPatient(null);
    setPractitionerId("");
    setParticipantIds([]);
    setDepartmentId("");
    setLookup("");
    setSearch("");
    setLookupPage(1);
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!initial && mode === "appointment" && !appointment) {
      setError("Select a checked-in appointment.");
      return;
    }
    if (!initial && mode === "walkin" && (!patient || !practitionerId)) {
      setError("Choose a patient and lead practitioner.");
      return;
    }
    const body = {
      type,
      reason: reason.trim(),
      departmentId: departmentId || null,
      participantIds: [...participantIds].sort(),
      ...(initial
        ? { expectedVersion: initial.version }
        : mode === "appointment"
          ? { appointmentId: appointment!.id }
          : { facilityId, patientId: patient!.id, practitionerId }),
    };
    const fingerprint = JSON.stringify(body);
    if (request.current?.body !== fingerprint)
      request.current = { body: fingerprint, id: crypto.randomUUID() };
    setBusy(true);
    try {
      saved(
        await apiJson<Encounter>(initial ? `${base}/${initial.id}` : base, {
          method: initial ? "PUT" : "POST",
          body: JSON.stringify({
            ...body,
            ...(!initial ? { requestId: request.current!.id } : {}),
          }),
        }),
      );
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const results = mode === "appointment" ? appointments : patients;
  return (
    <section className="en-panel" aria-label="Encounter form">
      <h2>{initial ? `Edit ${initial.number}` : "Open encounter"}</h2>
      {error && (
        <p role="alert" className="en-error">
          {error}
        </p>
      )}
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          {!initial && (
            <div className="en-toolbar">
              <label>
                Visit source
                <select
                  disabled={!!source}
                  value={mode}
                  onChange={(e) => {
                    setMode(e.target.value as "appointment" | "walkin");
                    resetIdentity();
                  }}
                >
                  <option value="appointment">Checked-in appointment</option>
                  <option value="walkin">Walk-in</option>
                </select>
              </label>
              <label>
                Visit facility
                <select
                  required
                  disabled={!!source}
                  value={facilityId}
                  onChange={(e) => {
                    setFacilityId(e.target.value);
                    resetIdentity();
                  }}
                >
                  <option value="">Select facility</option>
                  {facilities
                    .filter((f) => f.status === "ACTIVE")
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                </select>
              </label>
            </div>
          )}
          {!initial && !source && (
            <div className="en-selection">
              <label>
                {mode === "appointment"
                  ? "Find checked-in appointment"
                  : "Find patient"}
                <input
                  value={search}
                  maxLength={100}
                  placeholder={
                    mode === "appointment"
                      ? "Name, MRN or appointment number"
                      : "At least two characters of name or MRN"
                  }
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
              <button
                type="button"
                disabled={
                  lookupLoading ||
                  (mode === "walkin" && search.trim().length < 2)
                }
                onClick={() => {
                  setLookup(search.trim());
                  setLookupPage(1);
                  setLookupRevision((n) => n + 1);
                }}
              >
                Find
              </button>
              {lookupLoading && <p>Searching…</p>}
              <ul>
                {mode === "appointment"
                  ? appointments?.data.map((a) => (
                      <li key={a.id}>
                        <button
                          type="button"
                          aria-pressed={appointment?.id === a.id}
                          onClick={() => {
                            setAppointment(a);
                            setPatient(a.patient);
                            setPractitionerId(a.practitionerId);
                            setParticipantIds([]);
                            setReason(a.reason ?? "");
                          }}
                        >
                          {a.number} · {person(a.patient)} · {stamp(a.startsAt)}
                        </button>
                      </li>
                    ))
                  : patients?.data.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          aria-pressed={patient?.id === p.id}
                          onClick={() => setPatient(p)}
                        >
                          {person(p)} · {p.medicalRecordNumber}
                        </button>
                      </li>
                    ))}
              </ul>
              {results?.data.length === 0 && (
                <p>
                  {mode === "appointment"
                    ? "No eligible appointments. Check in a scheduled visit first; appointments with an encounter are already in the visit list."
                    : "No active patients found. Register the patient in Patients first."}
                </p>
              )}
              {results && (
                <div className="en-toolbar">
                  <button
                    type="button"
                    disabled={lookupPage <= 1}
                    onClick={() => setLookupPage((n) => n - 1)}
                  >
                    Previous results
                  </button>
                  <span>
                    {lookupPage} / {Math.max(results.meta.totalPages, 1)}
                  </span>
                  <button
                    type="button"
                    disabled={lookupPage >= results.meta.totalPages}
                    onClick={() => setLookupPage((n) => n + 1)}
                  >
                    More results
                  </button>
                </div>
              )}
            </div>
          )}
          <p>
            <strong>
              Patient:{" "}
              {patient
                ? `${person(patient)} · ${patient.medicalRecordNumber}`
                : "None selected"}
            </strong>
            {appointment && ` · ${appointment.number}`}
          </p>
          {initial || mode === "appointment" ? (
            <p>
              Lead practitioner:{" "}
              {initial
                ? person(initial.practitioner.membership.user)
                : appointment
                  ? person(appointment.practitioner.membership.user)
                  : "Select appointment"}
              . Patient, facility and lead remain fixed for this visit.
            </p>
          ) : (
            <label>
              Lead practitioner
              <select
                required
                value={practitionerId}
                disabled={resourceLoading}
                onChange={(e) => {
                  setPractitionerId(e.target.value);
                  setParticipantIds((v) =>
                    v.filter((id) => id !== e.target.value),
                  );
                }}
              >
                <option value="">Select lead practitioner</option>
                {resources.practitioners.map((p) => (
                  <option key={p.id} value={p.id}>
                    {person(p.membership.user)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="en-grid">
            <label>
              Visit type
              <select
                value={type}
                onChange={(e) => setType(e.target.value as EncounterType)}
              >
                {["OUTPATIENT", "FOLLOW_UP", "PROCEDURE"].map((t) => (
                  <option key={t} value={t}>
                    {label(t)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Department (optional)
              <select
                disabled={resourceLoading}
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
              >
                <option value="">No department</option>
                {departmentId &&
                  !resources.departments.some((d) => d.id === departmentId) && (
                    <option value={departmentId}>
                      Previously selected (inactive/unavailable)
                    </option>
                  )}
                {resources.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Visit reason
            <input
              required
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <p>
            Record the reason for this visit. SOAP notes and diagnoses are
            available in the saved encounter details.
          </p>
          <fieldset className="en-participants">
            <legend>Supporting practitioners (optional, maximum 20)</legend>
            {resources.practitioners
              .filter((p) => p.id !== practitionerId)
              .map((p) => (
                <label key={p.id}>
                  <input
                    type="checkbox"
                    checked={participantIds.includes(p.id)}
                    onChange={(e) =>
                      setParticipantIds((v) =>
                        e.target.checked
                          ? [...v, p.id]
                          : v.filter((id) => id !== p.id),
                      )
                    }
                  />
                  {person(p.membership.user)}
                </label>
              ))}
            {participantIds
              .filter((id) => !resources.practitioners.some((p) => p.id === id))
              .map((id) => (
                <p key={id}>
                  Previously selected practitioner is no longer available.{" "}
                  <button
                    type="button"
                    onClick={() =>
                      setParticipantIds((v) => v.filter((x) => x !== id))
                    }
                  >
                    Remove unavailable participant
                  </button>
                </p>
              ))}
          </fieldset>
          {!resourceLoading &&
            facilityId &&
            resources.practitioners.length === 0 && (
              <p>
                No active practitioners assigned to this facility. Check Staff
                facility assignments and Practitioner status.
              </p>
            )}
          {initial && (
            <p>
              After a stale-edit error, close this form and reopen the visit
              before saving again.
            </p>
          )}
          <div className="en-toolbar">
            <button disabled={resourceLoading || participantIds.length > 20}>
              {busy ? "Saving…" : initial ? "Save visit" : "Create encounter"}
            </button>
            <button
              type="button"
              onClick={() => {
                if (leaveEncounter()) close();
              }}
            >
              Close form
            </button>
          </div>
        </fieldset>
      </form>
    </section>
  );
}
function EncounterDetail({
  org,
  row,
  canUpdate,
  close,
  edit,
  reload,
  saved,
}: {
  org: string;
  row: Encounter;
  canUpdate: boolean;
  close: () => void;
  edit: () => void;
  reload: () => void;
  saved: (a: Encounter) => void;
}) {
  const { user } = useAuth();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function change(status: EncounterStatus) {
    if (!leaveEncounter()) return;
    setBusy(true);
    setError("");
    try {
      saved(
        await apiJson<Encounter>(`${encounterPath(org)}/${row.id}/status`, {
          method: "PATCH",
          body: JSON.stringify({
            expectedVersion: row.version,
            status,
            note: note.trim() || undefined,
          }),
        }),
      );
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const active = ["OPEN", "IN_PROGRESS"].includes(row.status);
  return (
    <section className="en-panel" aria-label="Encounter details">
      <header className="en-header">
        <h2>
          {row.number} · {label(row.status)}
        </h2>
        <button
          disabled={busy}
          onClick={() => {
            if (leaveEncounter()) close();
          }}
        >
          Close details
        </button>
      </header>
      <h3>
        {person(row.patient)} · {row.patient.medicalRecordNumber}
      </h3>
      <p>
        {row.facility.name} · {row.department?.name ?? "No department"} ·{" "}
        {row.appointment?.number ?? "Walk-in"} · {label(row.type)}
      </p>
      <p>
        Lead: {person(row.practitioner.membership.user)}
        <br />
        Supporting team:{" "}
        {row.participants
          .map((p) => person(p.practitioner.membership.user))
          .join(", ") || "None"}
      </p>
      <p>
        <strong>Visit reason:</strong> {row.reason}
      </p>
      <p>
        Opened: {stamp(row.createdAt)}
        {row.startedAt && <> · Started: {stamp(row.startedAt)}</>}
        {row.endedAt && <> · Closed: {stamp(row.endedAt)}</>}
      </p>
      {row.appointment && (
        <p>
          Linked appointment status: {label(row.appointment.status)}. Changes
          made here also update that appointment.
        </p>
      )}
      {error && (
        <p role="alert" className="en-error">
          {error} <button onClick={reload}>Reload visit</button>
        </p>
      )}
      {canUpdate && active && (
        <fieldset disabled={busy}>
          <label>
            Action note (required to cancel)
            <textarea
              value={note}
              maxLength={500}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <div className="en-toolbar">
            <button
              onClick={() => {
                if (leaveEncounter()) edit();
              }}
            >
              Edit visit details
            </button>
            {row.status === "OPEN" ? (
              <>
                <button onClick={() => void change("IN_PROGRESS")}>
                  Start visit
                </button>
                <button
                  disabled={!note.trim()}
                  onClick={() => void change("CANCELLED")}
                >
                  Cancel visit
                </button>
              </>
            ) : (
              <button onClick={() => void change("COMPLETED")}>
                Complete visit
              </button>
            )}
          </div>
        </fieldset>
      )}
      {!active && (
        <p>
          Visit details are closed. Clinical amendments and report attachments
          remain available with the required permissions.
        </p>
      )}
      <ClinicalPanel
        key={`${org}-${row.id}`}
        org={org}
        encounterId={row.id}
        status={row.status}
        permissions={user?.permissions ?? []}
      roles={user?.roles ?? []}
        />
      <h3>Visit history</h3>
      <ol>
        {row.events?.map((e) => (
          <li className="en-event" key={e.id}>
            <strong>
              {label(e.action)} → {label(e.snapshot.status)}
            </strong>
            <p>
              {stamp(e.createdAt)} · {e.actorName} · version {e.version}
            </p>
            <p>
              {label(e.snapshot.type)} · {e.snapshot.reason}
              <br />
              Department: {e.snapshot.departmentName ?? "None"}
              <br />
              Lead: {e.snapshot.leadName}
              <br />
              Supporting:{" "}
              {e.snapshot.participants.map((p) => p.name).join(", ") || "None"}
            </p>
            {e.note && <p>Action note: {e.note}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}
