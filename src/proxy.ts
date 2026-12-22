import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "rt_session";

const PUBLIC_PATHS = new Set(["/login"]);

const PUBLIC_PREFIXES = [
  "/api/auth/",
  "/api/health",
  "/api/public/",
  "/api/santral/webhook",
  "/api/webhooks/",
  "/api/cron/",
  "/_next/",
  "/favicon.ico",
];

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (
    PUBLIC_PATHS.has(pathname) ||
    PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
    /\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?|css|js|map)$/i.test(pathname)
  ) {
    return NextResponse.next();
  }

  const sessionToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionToken) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Oturum açmanız gerekiyor." },
        { status: 401 }
      );
    }
    const loginUrl = new URL("/login", request.url);
    const fullTarget = `${pathname}${search}`;
    if (fullTarget && fullTarget !== "/") {
      loginUrl.searchParams.set("redirect", fullTarget);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
