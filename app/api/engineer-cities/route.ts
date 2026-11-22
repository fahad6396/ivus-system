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

export async function GET(req: NextRequest) {
  try {
    const denied = await requireAdmin(req);
    if (denied) return denied;

    const { data: authUsers, error: usersError } =
      await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (usersError) throw usersError;

    const { data: profiles } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, role");
    const { data: links, error: linksError } = await supabaseAdmin
      .from("engineer_cities")
      .select("user_id, city");
    if (linksError) throw linksError;
    const { data: devices } = await supabaseAdmin
      .from("devices_v2")
      .select("city");

    const profileMap = new Map((profiles || []).map((p) => [p.id, p]));
    const citiesByUser = new Map<string, string[]>();
    for (const l of links || []) {
      const arr = citiesByUser.get(l.user_id) || [];
      arr.push(l.city);
      citiesByUser.set(l.user_id, arr);
    }

    const engineers = authUsers.users
      .map((u) => {
        const p = profileMap.get(u.id);
        return {
          id: u.id,
          email: u.email || null,
          full_name: p?.full_name || u.user_metadata?.full_name || "",
          role: p?.role || "viewer",
          cities: (citiesByUser.get(u.id) || []).sort(),
        };
      })
      .filter((u) => u.role === "engineer" || u.role === "admin");

    const { data: hospitalRows } = await supabaseAdmin.from("hospitals").select("city");

    const cities = Array.from(
      new Set(
        ([...(devices || []), ...(hospitalRows || [])] as { city: string | null }[])
          .map((d) => (d.city || "").trim())
          .filter((c) => c.length > 0)
      )
    ).sort();

    const canon = new Map<string, string>();
    for (const c of [
      ...(hospitalRows || []).map((h) => String(h.city || "").trim()),
      ...cities,
    ]) {
      if (c && !canon.has(c.toLowerCase())) canon.set(c.toLowerCase(), c);
    }
    const fixedCities = Array.from(canon.values()).sort();
    const fixedEngineers = engineers.map((e) => ({
      ...e,
      cities: Array.from(
        new Set(e.cities.map((c) => canon.get(c.toLowerCase()) || c))
      ).sort(),
    }));
    return NextResponse.json({ engineers: fixedEngineers, cities: fixedCities });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const denied = await requireAdmin(req);
    if (denied) return denied;

    const { user_id, cities } = await req.json();
    if (!user_id || !Array.isArray(cities)) {
      return NextResponse.json({ error: "Invalid data" }, { status: 400 });
    }

    const clean = Array.from(
      new Set(
        cities
          .map((c: unknown) => String(c).trim())
          .filter((c: string) => c.length > 0)
      )
    );

    const { error: delError } = await supabaseAdmin
      .from("engineer_cities")
      .delete()
      .eq("user_id", user_id);
    if (delError) throw delError;

    if (clean.length > 0) {
      const { error: insError } = await supabaseAdmin
        .from("engineer_cities")
        .insert(clean.map((city) => ({ user_id, city })));
      if (insError) throw insError;
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  }
}