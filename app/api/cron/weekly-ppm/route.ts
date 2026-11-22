import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

const DEFAULT_WINDOW_DAYS = 30;

type DeviceRow = {
  id: string;
  device_description: string | null;
  serial_number: string | null;
  customer_name: string | null;
  city: string | null;
  next_ppm_date: string | null;
};

type Item = DeviceRow & { days: number };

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
  last_sent_date: string | null;
};

function esc(v: unknown) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function riyadhToday() {
  return new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
}

function daysBetween(fromIso: string, toIso: string) {
  const a = Date.parse(fromIso + "T00:00:00Z");
  const b = Date.parse(toIso + "T00:00:00Z");
  return Math.round((b - a) / 86400000);
}

function statusText(days: number) {
  if (days < 0) return "Overdue " + -days + (days === -1 ? " day" : " days");
  if (days === 0) return "Due today";
  return "In " + days + (days === 1 ? " day" : " days");
}
const TD = "padding:6px 10px;border-bottom:1px solid #e2e8f0";

function tableHtml(title: string, items: Item[]) {
  if (items.length === 0) return "";
  const rows = items
    .map((d) => {
      const color = d.days < 0 ? "#b91c1c" : d.days <= 7 ? "#b45309" : "#334155";
      return (
        "<tr>" +
        `<td style="${TD}">${esc(d.customer_name)}</td>` +
        `<td style="${TD}">${esc(d.city)}</td>` +
        `<td style="${TD}">${esc(d.device_description)}<br><span style="color:#64748b;font-size:12px">S/N ${esc(d.serial_number)}</span></td>` +
        `<td style="${TD}">${esc(String(d.next_ppm_date).slice(0, 10))}</td>` +
        `<td style="${TD};color:${color};font-weight:600">${statusText(d.days)}</td>` +
        "</tr>"
      );
    })
    .join("");
  const th = "padding:6px 10px;text-align:left";
  return (
    `<h3 style="margin:18px 0 8px;color:#0f172a">${esc(title)} (${items.length})</h3>` +
    '<table style="border-collapse:collapse;width:100%;font-size:14px">' +
    `<tr style="background:#f1f5f9"><th style="${th}">Hospital</th><th style="${th}">City</th><th style="${th}">Device</th><th style="${th}">Next PPM</th><th style="${th}">Status</th></tr>` +
    rows +
    "</table>"
  );
}

async function isAuthorized(req: NextRequest) {
  const header = req.headers.get("authorization") || "";
  const secret = process.env.CRON_SECRET;
  if (secret && header === "Bearer " + secret) return true;
  if (!header.startsWith("Bearer ")) return false;
  const {
    data: { user },
    error,
  } = await supabaseAdmin.auth.getUser(header.slice(7));
  if (error || !user) return false;
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  return profile?.role === "admin";
}

function notDueReason(s: Settings, today: string) {
  const last = s.last_sent_date ? String(s.last_sent_date).slice(0, 10) : "";
  if (last === today) return "Already sent today";
  if (s.frequency === "daily") return "";
  const d = new Date(today + "T00:00:00Z");
  if (s.frequency === "monthly") {
    return d.getUTCDate() === s.send_month_day ? "" : "Not the monthly send day";
  }
  if (d.getUTCDay() !== s.send_weekday) return "Not the weekly send day";
  if (s.frequency === "biweekly" && last && daysBetween(last, today) < 13) {
    return "Less than 2 weeks since the last send";
  }
  return "";
}
type Rcpt = {
  email: string;
  name: string;
  role: string;
  own: Item[];
  unassigned: Item[];
};

export async function GET(req: NextRequest) {
  try {
    if (!(await isAuthorized(req))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const params = req.nextUrl.searchParams;
    const dryRun = params.get("dry") === "1";
    const force = params.get("force") === "1";
    const today = riyadhToday();

    const { data: settings, error: sErr } = await supabaseAdmin
      .from("email_settings")
      .select("*")
      .eq("id", 1)
      .single();
    if (sErr || !settings) throw sErr || new Error("Email settings not found");
    const st = settings as Settings;

    if (!force) {
      if (!st.enabled) {
        return NextResponse.json({ skipped: "Emails are turned off", today });
      }
      const why = notDueReason(st, today);
      if (why) return NextResponse.json({ skipped: why, today });
    }

    const testTo = st.test_mode
      ? st.test_email || process.env.ALERT_TEST_TO || ""
      : "";
    if (st.test_mode && !testTo) {
      return NextResponse.json(
        { error: "Test mode is on but no test email is set" },
        { status: 400 }
      );
    }
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey && !dryRun) {
      return NextResponse.json({ error: "Missing RESEND_API_KEY" }, { status: 500 });
    }
    const from = process.env.ALERT_FROM || "IKAR Tracking <onboarding@resend.dev>";
    const windowDays = Number(params.get("window")) || st.window_days || DEFAULT_WINDOW_DAYS;
    const paused = new Set((st.paused_users || []).map(String));

    const { data: authUsers, error: uErr } =
      await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (uErr) throw uErr;
    const { data: profiles } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, role");
    const { data: links, error: lErr } = await supabaseAdmin
      .from("engineer_cities")
      .select("user_id, city");
    if (lErr) throw lErr;
    const { data: devices, error: dErr } = await supabaseAdmin
      .from("devices_v2")
      .select("id, device_description, serial_number, customer_name, city, next_ppm_date")
      .not("next_ppm_date", "is", null);
    if (dErr) throw dErr;

    const due: Item[] = ((devices || []) as DeviceRow[])
      .map((d) => ({
        ...d,
        days: daysBetween(today, String(d.next_ppm_date).slice(0, 10)),
      }))
      .filter((d) => d.days <= windowDays)
      .sort((a, b) => a.days - b.days);

    const profileMap = new Map((profiles || []).map((p) => [p.id, p]));
    const citiesByUser = new Map<string, Set<string>>();
    for (const l of links || []) {
      const set = citiesByUser.get(l.user_id) || new Set<string>();
      set.add(String(l.city).trim().toLowerCase());
      citiesByUser.set(l.user_id, set);
    }

    const covered = new Set<string>();
    const rcpts: Rcpt[] = [];
    for (const u of authUsers.users) {
      const p = profileMap.get(u.id);
      const role = p?.role || "viewer";
      if ((role !== "engineer" && role !== "admin") || !u.email) continue;
      if (paused.has(u.id)) continue;
      const set = citiesByUser.get(u.id) || new Set<string>();
      set.forEach((c) => covered.add(c));
      rcpts.push({
        email: u.email,
        name: p?.full_name || u.email,
        role,
        own: due.filter((d) => set.has((d.city || "").trim().toLowerCase())),
        unassigned: [],
      });
    }
    const unassigned = due.filter(
      (d) => !covered.has((d.city || "").trim().toLowerCase())
    );
    if (st.admin_gets_unassigned) {
      for (const r of rcpts) if (r.role === "admin") r.unassigned = unassigned;
    }

    const results: { to: string; for: string; count: number; status: string }[] = [];
    for (const r of rcpts) {
      const all = [...r.own, ...r.unassigned];
      if (all.length === 0) continue;
      const overdue = all.filter((d) => d.days < 0).length;
      const to = testTo || r.email;
      const subject =
        (testTo ? "[TEST for " + r.email + "] " : "") +
        "IKAR PPM alert - " + all.length +
        (all.length === 1 ? " device" : " devices") +
        " (" + overdue + " overdue)";
      const html =
        '<div style="font-family:Arial,sans-serif;color:#0f172a;max-width:760px">' +
        `<h2 style="margin:0 0 4px">IKAR Devices Tracking</h2>` +
        `<p style="margin:0;color:#64748b">PPM alert - ${today}</p>` +
        `<p>Hello ${esc(r.name)}, these devices are overdue or due within ${windowDays} days.</p>` +
        tableHtml("Your devices", r.own) +
        tableHtml("Cities with no engineer assigned", r.unassigned) +
        "</div>";

      let status = "dry-run";
      if (!dryRun) {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ from, to: [to], subject, html }),
        });
        status = res.ok ? "sent" : "failed " + res.status + ": " + (await res.text());
        await new Promise((ok) => setTimeout(ok, 700));
      }
      results.push({ to, for: r.email, count: all.length, status });
    }

    if (!dryRun) {
      const sent = results.filter((x) => x.status === "sent").length;
      const failed = results.filter((x) => x.status.startsWith("failed")).length;
      const summary =
        "Sent " + sent + ", failed " + failed + " - " + due.length +
        " devices in window" + (testTo ? " (test mode)" : "") + (force ? " (manual)" : "");
      const upd: Record<string, string> = {
        last_run_at: new Date().toISOString(),
        last_run_summary: summary,
      };
      if (!force) upd.last_sent_date = today;
      await supabaseAdmin.from("email_settings").update(upd).eq("id", 1);
    }

    return NextResponse.json({
      today,
      windowDays,
      dueTotal: due.length,
      testMode: Boolean(testTo),
      results,
    });
  } catch (error) {
    const msg = (error as { message?: string })?.message || "Internal server error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}