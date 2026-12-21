import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Skip static assets, images, PWA files (manifest, service worker, generated icons) and the
    // link-preview images, which must load without a session (Discord fetches them signed out).
    "/((?!_next/static|_next/image|manifest.webmanifest|sw.js|swe-worker|icons/|icon|apple-icon|opengraph-image|twitter-image|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
