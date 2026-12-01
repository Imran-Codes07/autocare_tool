import { NextResponse, type NextRequest } from "next/server";

/** Optional team gate: set ACCESS_CODE in Vercel env to require a shared code. */
export function middleware(req: NextRequest) {
  const code = process.env.ACCESS_CODE;
  if (!code) return NextResponse.next();
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/login") || pathname.startsWith("/api/login") || pathname.startsWith("/_next")) {
    return NextResponse.next();
  }
  const cookie = req.cookies.get("acp_access")?.value;
  if (cookie === code) return NextResponse.next();
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized: enter the team access code first." }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!favicon.ico).*)"] };
