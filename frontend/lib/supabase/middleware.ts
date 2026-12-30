import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getSafeRedirectPath } from "@/lib/auth/redirect";
import { getSupabaseEnv } from "@/lib/supabase/env";

const LOGIN_PATH = "/login";
const DASHBOARD_PATH = "/dashboard";

function isAuthPage(pathname: string) {
  return pathname === LOGIN_PATH || pathname === "/signup";
}

function isProtectedPage(pathname: string) {
  return pathname === DASHBOARD_PATH || pathname.startsWith(`${DASHBOARD_PATH}/`);
}

function isProtectedApi(pathname: string) {
  return (
    pathname === "/api/projects" ||
    pathname.startsWith("/api/projects/") ||
    pathname === "/api/research" ||
    pathname.startsWith("/api/research/") ||
    pathname === "/api/reports" ||
    pathname.startsWith("/api/reports/")
  );
}

function copyCookies(from: NextResponse, to: NextResponse) {
  from.cookies.getAll().forEach((cookie) => {
    to.cookies.set(cookie);
  });
  return to;
}

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  let supabaseResponse = NextResponse.next({ request });

  let env: ReturnType<typeof getSupabaseEnv>;
  try {
    env = getSupabaseEnv();
  } catch {
    if (isProtectedApi(pathname)) {
      return NextResponse.json(
        {
          error: "Supabase is not configured.",
          code: "SUPABASE_CONFIG_ERROR",
        },
        { status: 500 }
      );
    }

    if (isProtectedPage(pathname)) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = LOGIN_PATH;
      loginUrl.search = "";
      loginUrl.searchParams.set("next", getSafeRedirectPath(pathname));
      return NextResponse.redirect(loginUrl);
    }

    return supabaseResponse;
  }

  const supabase = createServerClient(env.url, env.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && isProtectedApi(pathname)) {
    return NextResponse.json(
      {
        error: "You must be signed in to continue.",
        code: "AUTH_REQUIRED",
      },
      { status: 401 }
    );
  }

  if (!user && isProtectedPage(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = LOGIN_PATH;
    loginUrl.search = "";
    loginUrl.searchParams.set("next", getSafeRedirectPath(pathname));
    return copyCookies(supabaseResponse, NextResponse.redirect(loginUrl));
  }

  if (user && isAuthPage(pathname)) {
    const next = getSafeRedirectPath(request.nextUrl.searchParams.get("next"));
    return copyCookies(
      supabaseResponse,
      NextResponse.redirect(new URL(next, request.url))
    );
  }

  return supabaseResponse;
}
