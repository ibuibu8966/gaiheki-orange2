import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

const publicPostPaths = new Set([
  "/api/admin/diagnoses",
  "/api/admin/inquiries",
  "/api/partner/applications",
  "/api/partner/register",
  "/api/admin/login",
  "/api/admin/logout",
  "/api/partner/login",
  "/api/partner/logout",
]);

export async function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const isPublicColumnsRequest =
    (request.method === "GET" || request.method === "HEAD") &&
    pathname === "/api/admin/columns" &&
    searchParams.get("published") === "true";

  if (isPublicColumnsRequest || (request.method === "POST" && publicPostPaths.has(pathname))) {
    return NextResponse.next();
  }

  const isAdmin = pathname.startsWith("/api/admin") || pathname.startsWith("/admin-dashboard");
  const userType = isAdmin ? "admin" : "partner";
  const isSecure =
    request.headers.get("x-forwarded-proto") === "https" || request.nextUrl.protocol === "https:";
  const cookieName = isSecure ? "__Secure-authjs.session-token" : "authjs.session-token";
  const token = await getToken({
    req: request,
    cookieName,
    secret: process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET,
  });

  if (token?.userType === userType) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: token ? (isAdmin ? "管理者権限が必要です" : "パートナー権限が必要です") : "認証が必要です" },
      { status: token ? 403 : 401 },
    );
  }

  return NextResponse.redirect(new URL(`/auth/${userType}-login`, request.url));
}

export const config = {
  matcher: [
    "/admin-dashboard/:path*",
    "/partner-dashboard/:path*",
    "/api/admin/:path*",
    "/api/partner/:path*",
  ],
};
