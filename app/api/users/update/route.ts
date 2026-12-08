import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

const ROLES = ["admin", "engineer", "viewer"];

export async function PATCH(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const token = authHeader.replace("Bearer ", "");
    const {
      data: { user: me },
      error: authError,
    } = await supabaseAdmin.auth.getUser(token);
    if (authError || !me) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { data: myProfile } = await supabaseAdmin
      .from("profiles")
      .select("role")
      .eq("id", me.id)
      .single();
    if (myProfile?.role !== "admin") {
      return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    }

    const b = await req.json();
    const id = b.user_id || b.id || b.userId;
    const fullName = b.full_name ?? b.name ?? b.fullName;
    const role = b.role;
    const email = b.email;

    if (!id) return NextResponse.json({ error: "Missing user id" }, { status: 400 });
    if (role !== undefined && !ROLES.includes(role)) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }

    const { data: target } = await supabaseAdmin
      .from("profiles")
      .select("role")
      .eq("id", id)
      .single();
    if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 });

    if (role && role !== target.role && target.role === "admin") {
      if (id === me.id) {
        return NextResponse.json({ error: "You cannot remove your own admin role." }, { status: 400 });
      }
      const { count } = await supabaseAdmin
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "admin");
      if ((count ?? 0) <= 1) {
        return NextResponse.json({ error: "The last admin cannot be changed." }, { status: 400 });
      }
    }

    if (email || fullName !== undefined) {
      const { error: aErr } = await supabaseAdmin.auth.admin.updateUserById(id, {
        ...(email ? { email, email_confirm: true } : {}),
        ...(fullName !== undefined ? { user_metadata: { full_name: fullName } } : {}),
      });
      if (aErr) return NextResponse.json({ error: aErr.message }, { status: 400 });
    }

    const upd: Record<string, string> = {};
    if (fullName !== undefined) upd.full_name = String(fullName).trim();
    if (role) upd.role = role;
    if (Object.keys(upd).length) {
      const { error: pErr } = await supabaseAdmin.from("profiles").update(upd).eq("id", id);
      if (pErr) return NextResponse.json({ error: pErr.message }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  }
}