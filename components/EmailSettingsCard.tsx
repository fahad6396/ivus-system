"use client";

import { useEffect, useState } from "react";
import { Mail } from "lucide-react";

import { supabase } from "@/lib/supabase";

type Settings = {
  enabled: boolean;
  frequency: string;
  send_weekday: number;
  send_month_day: number;
  window_days: number;
  admin_gets_unassigned: boolean;
  test_mode: boolean;
  test_email: string | null;
  paused_users: string[] | null;
  last_run_at: string | null;
  last_run_summary: string | null;
};

type Eng = { id: string; email: string | null; full_name: string; role: string };

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const FIELDS = [
  "enabled", "frequency", "send_weekday", "send_month_day", "window_days",
  "admin_gets_unassigned", "test_mode", "test_email", "paused_users",
] as const;

function snap(s: Settings | null) {
  if (!s) return "";
  return JSON.stringify(
    FIELDS.map((k) => (k === "paused_users" ? [...(s.paused_users || [])].sort() : s[k]))
  );
}

function scheduleText(f: Settings) {
  if (!f.enabled) return "Emails are turned off.";
  if (f.frequency === "daily") return "Sends every day at 8:00 AM (Riyadh).";
  if (f.frequency === "monthly") {
    return "Sends on day " + f.send_month_day + " of every month at 8:00 AM (Riyadh).";
  }
  const d = DAYS[f.send_weekday];
  return (f.frequency === "biweekly" ? "Sends every 2 weeks on " : "Sends every ") + d + " at 8:00 AM (Riyadh).";
}

export default function EmailSettingsCard() {
  const [saved, setSaved] = useState<Settings | null>(null);
  const [form, setForm] = useState<Settings | null>(null);
  const [engs, setEngs] = useState<Eng[]>([]);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");
  const [result, setResult] = useState("");

  async function getToken() {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || "";
  }

  async function load() {
    const token = await getToken();
    const h = { Authorization: `Bearer ${token}` };
    const [a, b] = await Promise.all([
      fetch("/api/email-settings", { headers: h }),
      fetch("/api/engineer-cities", { headers: h }),
    ]);
    const ja = await a.json();
    const jb = await b.json();
    if (!a.ok) {
      setError(ja.error || "Failed to load settings");
      return;
    }
    setSaved(ja.settings);
    setForm(ja.settings);
    if (b.ok) setEngs(jb.engineers || []);
  }

  useEffect(() => {
    load();
  }, []);
  function set<K extends keyof Settings>(k: K, v: Settings[K]) {
    setMsg("");
    setForm((f) => (f ? { ...f, [k]: v } : f));
  }

  function togglePause(id: string) {
    if (!form) return;
    const cur = form.paused_users || [];
    set("paused_users", cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]);
  }

  const dirty = snap(form) !== snap(saved);

  async function save() {
    if (!form) return;
    setBusy("save");
    setMsg("");
    const token = await getToken();
    const res = await fetch("/api/email-settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(form),
    });
    const json = await res.json();
    setBusy("");
    if (!res.ok) {
      setMsg(json.error || "Save failed");
      return;
    }
    setMsg("Saved");
    await load();
  }

  async function run(dry: boolean) {
    if (!form) return;
    const ask = form.test_mode
      ? "Send now? Test mode is ON, so all emails go to " + form.test_email
      : "Send now to the real engineers?";
    if (!dry && !window.confirm(ask)) return;
    setBusy(dry ? "preview" : "send");
    setResult("");
    const token = await getToken();
    const res = await fetch("/api/cron/weekly-ppm?force=1" + (dry ? "&dry=1" : ""), {
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json();
    setBusy("");
    if (!res.ok) {
      setResult("Error: " + (json.error || res.status));
      return;
    }
    const rows = (json.results || []) as { to: string; for: string; count: number; status: string }[];
    const head =
      (dry ? "Preview (nothing sent): " : "Done: ") +
      json.dueTotal + " devices in the next " + json.windowDays + " days";
    setResult(
      rows.length === 0
        ? head + ". No one has anything to receive."
        : head + "\n" +
          rows
            .map((r) => r.for + " - " + r.count + " devices" + (r.to !== r.for ? " (sent to " + r.to + ")" : "") + " - " + r.status)
            .join("\n")
    );
    if (!dry) await load();
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        {error}
      </div>
    );
  }
  if (!form) return <div className="text-sm text-slate-500">Loading email settings...</div>;

  const inputCls = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm";

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <Mail className="h-5 w-5 text-blue-600" />
          Email Settings
        </div>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <input type="checkbox" checked={form.enabled} onChange={(e) => set("enabled", e.target.checked)} />
          Emails enabled
        </label>
      </div>
      <p className="text-sm text-slate-600">{scheduleText(form)}</p>

      <div className="grid gap-3 md:grid-cols-3">
        <label className="space-y-1 text-sm text-slate-700">
          <span className="block font-medium">Repeat</span>
          <select className={inputCls} value={form.frequency} onChange={(e) => set("frequency", e.target.value)}>
            <option value="daily">Every day</option>
            <option value="weekly">Every week</option>
            <option value="biweekly">Every 2 weeks</option>
            <option value="monthly">Every month</option>
          </select>
        </label>
        {form.frequency === "monthly" ? (
          <label className="space-y-1 text-sm text-slate-700">
            <span className="block font-medium">Day of month (1-28)</span>
            <input type="number" min={1} max={28} className={inputCls} value={form.send_month_day} onChange={(e) => set("send_month_day", Number(e.target.value))} />
          </label>
        ) : (
          <label className="space-y-1 text-sm text-slate-700">
            <span className="block font-medium">Day of week</span>
            <select className={inputCls} disabled={form.frequency === "daily"} value={form.send_weekday} onChange={(e) => set("send_weekday", Number(e.target.value))}>
              {DAYS.map((d, i) => (
                <option key={d} value={i}>{d}</option>
              ))}
            </select>
          </label>
        )}
        <label className="space-y-1 text-sm text-slate-700">
          <span className="block font-medium">Alert window (days before PPM)</span>
          <input type="number" min={1} max={365} className={inputCls} value={form.window_days} onChange={(e) => set("window_days", Number(e.target.value))} />
        </label>
      </div>
      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={form.admin_gets_unassigned} onChange={(e) => set("admin_gets_unassigned", e.target.checked)} />
          Admins also receive cities with no engineer (and cities of paused engineers)
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={form.test_mode} onChange={(e) => set("test_mode", e.target.checked)} />
          Test mode (all emails go to one test address)
        </label>
        {form.test_mode ? (
          <input type="email" className={inputCls} placeholder="Test email" value={form.test_email || ""} onChange={(e) => set("test_email", e.target.value)} />
        ) : (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            Test mode is OFF: emails go to the real engineers. Make sure the company domain is verified in Resend first.
          </div>
        )}
      </div>

      <div>
        <div className="mb-1 text-sm font-medium text-slate-700">Pause emails (on leave)</div>
        <div className="flex flex-wrap gap-2">
          {engs
            .filter((e) => e.role === "engineer" || e.role === "admin")
            .map((e) => {
              const on = (form.paused_users || []).includes(e.id);
              return (
                <button
                  key={e.id}
                  onClick={() => togglePause(e.id)}
                  className={
                    "rounded-full border px-3 py-1.5 text-sm " +
                    (on ? "border-amber-500 bg-amber-100 text-amber-800" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50")
                  }
                >
                  {(e.full_name || e.email) + (on ? " (paused)" : "")}
                </button>
              );
            })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button onClick={save} disabled={!dirty || busy !== ""} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
          {busy === "save" ? "Saving..." : "Save settings"}
        </button>
        <button onClick={() => run(true)} disabled={dirty || busy !== ""} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">
          {busy === "preview" ? "Checking..." : "Preview (no sending)"}
        </button>
        <button onClick={() => run(false)} disabled={dirty || busy !== ""} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">
          {busy === "send" ? "Sending..." : "Send now"}
        </button>
        {msg && <span className="text-sm text-slate-600">{msg}</span>}
        {dirty && <span className="text-xs text-amber-700">Save your changes first</span>}
      </div>

      {result && (
        <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-700">{result}</pre>
      )}

      <div className="text-xs text-slate-500">
        {form.last_run_at
          ? "Last run: " + new Date(form.last_run_at).toLocaleString("en-GB", { timeZone: "Asia/Riyadh" }) + " - " + (form.last_run_summary || "")
          : "Never sent yet."}
      </div>
    </div>
  );
}