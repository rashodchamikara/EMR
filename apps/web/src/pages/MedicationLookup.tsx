import { useEffect, useState } from "react";
import { apiJson } from "../api/api-client";
import { careError } from "./care.types";
type Suggestion = {
  name: string;
  strength: string;
  form: string;
  reference: string;
  sourceUrl: string;
};
export function MedicationLookup({
  base,
  query,
  onSelect,
  endpoint = "medication-suggestions",
}: {
  base: string;
  endpoint?: string;
  query: string;
  onSelect: (s: Suggestion) => void;
}) {
  const [enabled, setEnabled] = useState(false),
    [items, setItems] = useState<Suggestion[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    const c = new AbortController();
    setItems([]);
    setError("");
    setBusy(false);
    if (!enabled || query.trim().length < 3) return () => c.abort();
    const timer = setTimeout(() => {
      setBusy(true);
      apiJson<{ items: Suggestion[] }>(`${base}/${endpoint}`, {
        method: "POST",
        body: JSON.stringify({ query: query.trim() }),
        signal: c.signal,
      })
        .then((r) => {
          if (!c.signal.aborted) setItems(r.items);
        })
        .catch((e) => {
          if (!c.signal.aborted) setError(careError(e));
        })
        .finally(() => {
          if (!c.signal.aborted) setBusy(false);
        });
    }, 1200);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [base, query, enabled, endpoint]);
  return (
    <div className="care-lookup">
      <label>
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
        />{" "}
        Web-assisted medicine lookup
      </label>
      <small>
        Search text goes to OpenAI. Enter only a medicine name/strength. Matches
        are not interchangeable treatments; local availability is unverified.
      </small>
      {busy && <p role="status">Checking medicine references…</p>}
      {error && <p role="alert">{error}</p>}
      {enabled && !busy && !error && query.length >= 3 && !items.length && (
        <p>No verified suggestions to show. Manual entry is available.</p>
      )}
      {items.map((s, i) => (
        <article key={i}>
          <strong>
            {s.name} · {s.strength} · {s.form}
          </strong>
          <p>{s.reference}</p>
          <a href={s.sourceUrl} target="_blank" rel="noopener noreferrer">
            Read product reference
          </a>{" "}
          <button
            type="button"
            onClick={() => {
              setEnabled(false);
              setItems([]);
              onSelect(s);
            }}
          >
            Use name, strength & form
          </button>
        </article>
      ))}
    </div>
  );
}
