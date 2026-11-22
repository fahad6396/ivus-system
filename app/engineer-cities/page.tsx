"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPin, Save, Search } from "lucide-react";

import { supabase } from "@/lib/supabase";
import EmailSettingsCard from "@/components/EmailSettingsCard";

type Engineer = {
  id: string;
  email: string | null;
  full_name: string;
  role: string;
  cities: string[];
};

export default function EngineerCitiesPage() {
  const [engineers, setEngineers] = useState<Engineer[]>([]);
  const [allCities, setAllCities] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);

  async function getToken() {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || "";
  }

  async function load() {
    setLoading(true);
    setError("");
    const token = await getToken();
    const res = await fetch("/api/engineer-cities", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Failed to load");
      setLoading(false);
      return;
    }
    setEngineers(json.engineers);
    setAllCities(json.cities);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  const selected = engineers.find((e) => e.id === selectedId) || null;

  function pick(e: Engineer) {
    setSelectedId(e.id);
    setDraft(e.cities);
    setMessage("");
    setSearch("");
  }

  function toggle(city: string) {
    setMessage("");
    setDraft((d) =>
      d.includes(city) ? d.filter((c) => c !== city) : [...d, city]
    );
  }
  const options = useMemo(() => {
    const set = new Set([...allCities, ...draft]);
    const q = search.trim().toLowerCase();
    return Array.from(set)
      .sort()
      .filter((c) => !q || c.toLowerCase().includes(q));
  }, [allCities, draft, search]);

  const dirty =
    selected !== null &&
    JSON.stringify([...draft].sort()) !== JSON.stringify([...selected.cities].sort());

  async function save() {
    if (!selected) return;
    setSaving(true);
    setMessage("");
    const token = await getToken();
    const res = await fetch("/api/engineer-cities", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ user_id: selected.id, cities: draft }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setMessage(json.error || "Save failed");
      return;
    }
    const sorted = [...draft].sort();
    setEngineers((list) =>
      list.map((e) => (e.id === selected.id ? { ...e, cities: sorted } : e))
    );
    setMessage("Saved");
  }
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
          <MapPin className="h-6 w-6 text-blue-600" />
          Engineers &amp; Cities
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Pick an engineer, then tick the cities he covers. He will receive the
          weekly PPM alert for devices in those cities only.
        </p>
      </div>

      <EmailSettingsCard />

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-sm text-slate-500">Loading...</div>
      ) : (
        !error && (
          <div className="grid gap-6 md:grid-cols-[320px_1fr]">
            <div className="space-y-2">
              {engineers.map((e) => (
                <button
                  key={e.id}
                  onClick={() => pick(e)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    e.id === selectedId
                      ? "border-blue-500 bg-blue-50"
                      : "border-slate-200 bg-white hover:bg-slate-50"
                  }`}
                >
                  <div className="font-semibold text-slate-900">
                    {e.full_name || e.email}
                  </div>
                  <div className="text-xs text-slate-500">{e.email}</div>
                  <div className="mt-1 text-xs text-slate-600">
                    {e.cities.length === 0
                      ? "No cities yet"
                      : e.cities.length + " cities: " + e.cities.join(", ")}
                  </div>
                </button>
              ))}
              {engineers.length === 0 && (
                <div className="text-sm text-slate-500">No engineers found.</div>
              )}
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              {!selected ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  Select an engineer from the list.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="font-semibold text-slate-900">
                      {selected.full_name || selected.email} ({draft.length} selected)
                    </div>
                    <div className="flex items-center gap-2">
                      {message && (
                        <span className="text-sm text-slate-600">{message}</span>
                      )}
                      <button
                        onClick={() => setDraft([])}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
                      >
                        Clear
                      </button>
                      <button
                        onClick={save}
                        disabled={!dirty || saving}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                      >
                        <Save className="h-4 w-4" />
                        {saving ? "Saving..." : "Save"}
                      </button>
                    </div>
                  </div>

                  <div className="relative">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search city"
                      className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {options.map((c) => {
                      const on = draft.includes(c);
                      return (
                        <button
                          key={c}
                          onClick={() => toggle(c)}
                          className={`rounded-full border px-3 py-1.5 text-sm transition ${
                            on
                              ? "border-blue-600 bg-blue-600 text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {c}
                        </button>
                      );
                    })}
                    {options.length === 0 && (
                      <div className="text-sm text-slate-500">No cities found.</div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )
      )}
    </div>
  );
}