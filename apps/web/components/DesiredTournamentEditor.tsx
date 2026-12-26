"use client";

import LocationPicker from "@/components/LocationPicker";
import LocationRegion from "@/components/LocationRegion";

import { useEffect, useRef, useState } from "react";
import {
  EXPENSE_CATEGORIES,
  money,
  tournamentTotal,
  type DesiredTournament,
  type ExpenseKey,
  type TournamentPlanData,
} from "@/lib/desiredTournaments";
import { tournamentPlanRequest } from "@/lib/tournamentPlanClient";
import { getCurrentUser } from "@/lib/storage";

const inputClass = "mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2 text-ink";

type DivisionFee = { division: string; name: string; fee: number };

function defaultDivision(divisions: DivisionFee[], playerDivision: string) {
  const exact = divisions.find((item) => item.division === playerDivision.toUpperCase());
  if (exact) return exact;
  const pro = /^[MF]P/i.test(playerDivision);
  const female = /^F/i.test(playerDivision);
  const candidates = pro
    ? female ? ["FPO", "MPO"] : ["MPO", "FPO"]
    : female ? ["FA1", "FA2", "FA3", "MA1", "MA2"] : ["MA1", "MA2", "MA3", "FA1"];
  for (const candidate of candidates) {
    const found = divisions.find((item) => item.division === candidate);
    if (found) return found;
  }
  return divisions[0];
}

export default function DesiredTournamentEditor({
  initial,
  onClose,
  onSaved,
}: {
  initial: DesiredTournament;
  onClose: () => void;
  onSaved: (plan: TournamentPlanData) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [event, setEvent] = useState(initial);
  const [expenses, setExpenses] = useState<Record<string, string>>(() =>
    Object.fromEntries(EXPENSE_CATEGORIES.map(({ key }) => [key, initial.expenses[key] === undefined ? "" : String(initial.expenses[key])])),
  );
  const [funded, setFunded] = useState(initial.funded ? String(initial.funded) : "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const manual = initial.id.startsWith("manual-");
  const [divisions, setDivisions] = useState<DivisionFee[]>([]);
  const [feeDivision, setFeeDivision] = useState("");
  const [feeMessage, setFeeMessage] = useState("");
  const [loadingFee, setLoadingFee] = useState(false);
  const entryEdited = useRef(false);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  useEffect(() => {
    if (initial.expenses.entry !== undefined || initial.id.startsWith("manual-")) return;
    const pdga = initial.id.match(/^pdga-(\d+)$/)?.[1];
    if (!pdga && !initial.id.startsWith("scheduled-")) return;
    const params = pdga
      ? new URLSearchParams({ id: pdga })
      : new URLSearchParams({ name: initial.name, date: initial.date });
    const controller = new AbortController();
    const timer = window.setTimeout(() => setLoadingFee(true), 0);
    fetch(`/api/tournaments/fee?${params}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load fee");
        return (await response.json()) as { divisions: DivisionFee[] };
      })
      .then(({ divisions: found }) => {
        if (controller.signal.aborted) return;
        const selected = defaultDivision(found, getCurrentUser()?.profile.division ?? "");
        setDivisions(found);
        if (selected) {
          setFeeDivision(selected.division);
          if (!entryEdited.current) {
            setExpenses((current) => ({ ...current, entry: String(selected.fee) }));
          }
        } else {
          setFeeMessage("No USD entry fee is listed for this tournament. Enter it manually if you know it.");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setFeeMessage("Could not load the entry fee. You can enter it manually.");
      })
      .finally(() => {
        window.clearTimeout(timer);
        if (!controller.signal.aborted) setLoadingFee(false);
      });
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [initial]);

  const parsedExpenses: DesiredTournament["expenses"] = {};
  for (const { key } of EXPENSE_CATEGORIES) {
    if (expenses[key] !== "") parsedExpenses[key] = Number(expenses[key]);
  }
  const total = tournamentTotal({ ...event, expenses: parsedExpenses });

  async function save() {
    if (!event.name.trim() || !event.date) {
      setError("Enter a tournament name and start date.");
      return;
    }
    const endDate = event.endDate || event.date;
    if (endDate < event.date) {
      setError("The end date must be on or after the start date.");
      return;
    }
    const values = [...Object.values(parsedExpenses), Number(funded || 0)];
    if (values.some((value) => !Number.isFinite(value) || value < 0 || value > 1000000)) {
      setError("Enter expenses between $0 and $1,000,000.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const plan = await tournamentPlanRequest(undefined, {
        action: "save",
        tournament: { ...event, endDate, expenses: parsedExpenses, funded: Number(funded || 0) },
      });
      onSaved(plan);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this tournament.");
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) onClose();
      }}
      aria-labelledby="tournament-editor-title"
      className="m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-2xl border border-line bg-card p-5 text-ink backdrop:bg-black/70"
    >
      <h2 id="tournament-editor-title" className="font-display text-2xl text-forest-dark">
        {event.scheduled ? "Scheduled tournament expenses" : "Desired tournament"}
      </h2>
      {!event.scheduled ? (
        <p className="mt-1 text-sm text-muted">Add this tournament to your profile to show sponsors what you need to play.</p>
      ) : null}
      <div className="mt-4 space-y-4">
        {manual ? (
          <>
            <label className="block text-sm">
              Tournament name
              <input className={inputClass} maxLength={300} value={event.name} onChange={(e) => setEvent({ ...event, name: e.target.value })} />
            </label>
            <LocationPicker label="Location" value={event.location} onChange={(location) => setEvent({ ...event, location })} />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                Start date
                <input
                  type="date"
                  className={inputClass}
                  value={event.date}
                  onChange={(e) => setEvent({ ...event, date: e.target.value, endDate: event.endDate && event.endDate >= e.target.value ? event.endDate : e.target.value })}
                />
              </label>
              <label className="block text-sm">
                End date
                <input type="date" className={inputClass} min={event.date} value={event.endDate} onChange={(e) => setEvent({ ...event, endDate: e.target.value })} />
              </label>
            </div>
          </>
        ) : (
          <div className="rounded-xl bg-inset px-4 py-3">
            <p className="font-semibold">{event.name}</p>
            <p className="text-sm text-muted"><LocationRegion location={event.location} /></p>
          </div>
        )}

        <fieldset>
          <legend className="font-semibold">Expected expenses (USD)</legend>
          <p className="mt-1 text-xs text-muted">Enter your estimates. Leave any unknown expenses blank.</p>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {EXPENSE_CATEGORIES.map(({ key, label }) => (
              <label key={key} className="block text-sm">
                {label}
                <input
                  type="number"
                  min="0"
                  max="1000000"
                  step="0.01"
                  inputMode="decimal"
                  className={inputClass}
                  value={expenses[key]}
                  onChange={(e) => {
                    if (key === "entry") entryEdited.current = true;
                    setExpenses((current) => ({ ...current, [key as ExpenseKey]: e.target.value }));
                  }}
                />
              </label>
            ))}
          </div>
          {loadingFee ? <p role="status" className="mt-2 text-xs text-muted">Loading entry fee…</p> : null}
          {feeMessage ? <p role="status" className="mt-2 text-xs text-muted">{feeMessage}</p> : null}
          {divisions.length ? (
            <label className="mt-3 block text-xs text-muted">
              Entry fee division
              <select
                className={inputClass}
                value={feeDivision}
                onChange={(e) => {
                  const selected = divisions.find((item) => item.division === e.target.value);
                  if (!selected) return;
                  entryEdited.current = true;
                  setFeeDivision(selected.division);
                  setExpenses((current) => ({ ...current, entry: String(selected.fee) }));
                }}
              >
                {divisions.map((item, index) => (
                  <option key={`${item.division}-${index}`} value={item.division}>
                    {item.division} · {item.name} · {money(item.fee)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <p className="mt-3 text-sm font-semibold">Total expected expenses: <span className="text-neon">{money(Number.isFinite(total) ? total : 0)}</span></p>
        </fieldset>

        <label className="block text-sm">
          Amount already covered (USD, optional)
          <input type="number" min="0" max="1000000" step="0.01" inputMode="decimal" className={inputClass} value={funded} onChange={(e) => setFunded(e.target.value)} />
        </label>
        <label className="block text-sm">
          Your plan for this tournament
          <textarea
            className={inputClass}
            rows={3}
            maxLength={2000}
            placeholder="Why you want to play, your division, travel plans, and registration deadline"
            value={event.plan}
            onChange={(e) => setEvent({ ...event, plan: e.target.value })}
          />
        </label>
        {error ? <p role="alert" className="text-sm text-[#ff8f8f]">{error}</p> : null}
        <div className="flex justify-end gap-3">
          <button type="button" disabled={saving} onClick={onClose} className="rounded-full border border-line px-4 py-2 text-sm font-semibold">
            Cancel
          </button>
          <button type="button" disabled={saving || loadingFee} onClick={() => void save()} className="rounded-full bg-neon px-4 py-2 text-sm font-bold text-desk disabled:opacity-50">
            {saving ? "Saving…" : "Save to profile"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
