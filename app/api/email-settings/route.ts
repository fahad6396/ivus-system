import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

async function requireAdmin(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const token = authHeader.replace("Bearer ", "");
  const {
    data: { user },
    error,
  } = await supabaseAdmin.auth.getUser(token);
  if (error || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (profile?.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  return null;
}

function msg(error: unknown) {
  return (error as { message?: string })?.message || "Internal server error";
}

export async function GET(req: NextRequest) {
  try {
    const denied = await requireAdmin(req);
    if (denied) return denied;
    const { data, error } = await supabaseAdmin
      .from("email_settings")
      .select("*")
      .eq("id", 1)
      .single();
    if (error) throw error;
    return NextResponse.json({ settings: data });
  } catch (error) {
    return NextResponse.json({ error: msg(error) }, { status: 500 });
  }
}

function int(v: unknown, min: number, max: number, def: number) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
}

export async function PUT(req: NextRequest) {
  try {
    const denied = await requireAdmin(req);
    if (denied) return denied;
    const b = await req.json();

    const frequency = ["daily", "weekly", "biweekly", "monthly"].includes(b.frequency)
      ? b.frequency
      : "weekly";
    const testEmail = String(b.test_email || "").trim();
    const testMode = Boolean(b.test_mode);
    if (testMode && !testEmail.includes("@")) {
      return NextResponse.json(
        { error: "Test email is required while test mode is on" },
        { status: 400 }
      );
    }

    const update = {
      enabled: Boolean(b.enabled),
      frequency,
      send_weekday: int(b.send_weekday, 0, 6, 0),
      send_month_day: int(b.send_month_day, 1, 28, 1),
      window_days: int(b.window_days, 1, 365, 30),
      admin_gets_unassigned: Boolean(b.admin_gets_unassigned),
      test_mode: testMode,
      test_email: testEmail || null,
      paused_users: Array.isArray(b.paused_users) ? b.paused_users.map(String) : [],
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabaseAdmin
      .from("email_settings")
      .update(update)
      .eq("id", 1);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: msg(error) }, { status: 500 });
  }
}