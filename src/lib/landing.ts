// The landing page (/about) is shown at "/" to signed-out visitors (src/lib/supabase/middleware.ts).

/** The page the middleware rewrites a signed-out "/" to. */
export const LANDING_PATH = "/about";

/**
 * Whether a signed-out request for `path` gets the landing page instead of a trip to /login:
 * only a plain page load of exactly "/" (GET or HEAD, not a server action, which posts with a
 * Next-Action header).
 */
export function showsLanding(path: string, method: string, headers: Pick<Headers, "has">): boolean {
  return path === "/" && (method === "GET" || method === "HEAD") && !headers.has("next-action");
}

/** The landing page's headline, also drawn on the link-preview image. */
export const LANDING_HEADLINE = "Actually play your new Brew";
