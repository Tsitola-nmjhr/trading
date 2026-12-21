"use client";

import { useMemo, useSyncExternalStore } from "react";

const STORAGE_KEY = "tradejournal.private-risk-calculator";
const listeners = new Set<() => void>();
let memoryValue: string | null = null;

function subscribe(callback: () => void) {
  listeners.add(callback);
  window.addEventListener("storage", callback);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

function getSnapshot() {
  if (memoryValue !== null) return memoryValue;
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function saveInputs(inputs: Inputs) {
  memoryValue = JSON.stringify(inputs);
  try {
    window.localStorage.setItem(STORAGE_KEY, memoryValue);
  } catch {
    // Le stockage local peut être indisponible : les valeurs restent en mémoire.
  }
  listeners.forEach((listener) => listener());
}

interface Inputs {
  capital: string;
  riskPct: string;
  entry: string;
  stop: string;
  target: string;
  valuePerUnit: string;
}

const defaults: Inputs = {
  capital: "10000",
  riskPct: "1",
  entry: "100",
  stop: "98",
  target: "104",
  valuePerUnit: "1",
};

const fields: { key: keyof Inputs; label: string; step: string }[] = [
  { key: "capital", label: "Capital du compte", step: "100" },
  { key: "riskPct", label: "Risque par trade (%)", step: "0.1" },
  { key: "entry", label: "Prix d'entrée", step: "0.01" },
  { key: "stop", label: "Stop loss", step: "0.01" },
  { key: "target", label: "Take profit", step: "0.01" },
  { key: "valuePerUnit", label: "Valeur d'un point par unité", step: "0.01" },
];

function money(value: number) {
  return value.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
}

export function RiskCalculator() {
  const stored = useSyncExternalStore(subscribe, getSnapshot, () => "");
  const inputs = useMemo<Inputs>(() => {
    if (!stored) return defaults;
    try {
      return { ...defaults, ...(JSON.parse(stored) as Partial<Inputs>) };
    } catch {
      return defaults;
    }
  }, [stored]);

  function setInputs(update: (current: Inputs) => Inputs) {
    saveInputs(update(inputs));
  }

  const capital = Number(inputs.capital);
  const riskPct = Number(inputs.riskPct);
  const entry = Number(inputs.entry);
  const stop = Number(inputs.stop);
  const target = Number(inputs.target);
  const valuePerUnit = Number(inputs.valuePerUnit);

  const riskAmount = (capital * riskPct) / 100;
  const stopDistance = Math.abs(entry - stop);
  const targetDistance = Math.abs(target - entry);
  const riskPerUnit = stopDistance * valuePerUnit;
  const valid =
    [capital, riskPct, entry, stop, target, valuePerUnit].every(Number.isFinite) &&
    riskPerUnit > 0;
  const units = valid ? riskAmount / riskPerUnit : 0;
  const rr = stopDistance > 0 ? targetDistance / stopDistance : 0;
  const potentialGain = units * targetDistance * valuePerUnit;

  const results = [
    { label: "Montant risqué", value: money(riskAmount) },
    { label: "Taille de position (unités)", value: valid ? money(units) : "—" },
    { label: "Ratio rendement / risque", value: stopDistance > 0 ? `${rr.toFixed(2)}R` : "—" },
    { label: "Gain potentiel au take profit", value: valid ? money(potentialGain) : "—" },
    {
      label: "Perte au stop loss",
      value: valid ? `-${money(riskAmount)}` : "—",
    },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <form
        className="space-y-3 rounded-xl border border-slate-800 bg-[#0a101b]/90 p-4"
        onSubmit={(e) => e.preventDefault()}
      >
        <div>
          <h2 className="text-sm font-semibold text-white">Paramètres</h2>
          <p className="text-[11px] text-slate-500">
            Ces montants restent privés et sont enregistrés uniquement dans ce navigateur.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {fields.map((field) => (
            <label key={field.key} className="block text-xs text-slate-400">
              {field.label}
              <input
                type="number"
                step={field.step}
                value={inputs[field.key]}
                onChange={(e) =>
                  setInputs((current) => ({ ...current, [field.key]: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          onClick={() => saveInputs(defaults)}
          className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:border-slate-500"
        >
          Réinitialiser
        </button>
      </form>

      <section className="rounded-xl border border-slate-800 bg-[#0a101b]/90 p-4">
        <h2 className="text-sm font-semibold text-white">Résultat</h2>
        {!valid && (
          <p className="mt-2 text-xs text-amber-300">
            Le stop loss doit être différent du prix d&apos;entrée et la valeur du point doit être
            supérieure à zéro.
          </p>
        )}
        <dl className="mt-3 divide-y divide-slate-800">
          {results.map((result) => (
            <div key={result.label} className="flex items-center justify-between py-3">
              <dt className="text-sm text-slate-400">{result.label}</dt>
              <dd className="text-lg font-semibold text-emerald-300">{result.value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
