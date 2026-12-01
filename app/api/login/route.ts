import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const { code } = await req.json().catch(() => ({ code: "" }));
  const expected = process.env.ACCESS_CODE;
  if (!expected) return NextResponse.json({ ok: true, note: "No ACCESS_CODE configured" });
  if (code !== expected) return NextResponse.json({ ok: false, error: "Wrong code" }, { status: 401 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set("acp_access", expected, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 90,
  });
  return res;
}
