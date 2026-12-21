import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { NavMenu } from "./nav-menu";
import { NotificationBell } from "./notification-bell";

/** Sticky top bar on every signed-in page (and the public pages when signed in): menu, wordmark, bell, profile. */
export function AppBar({
  supabase,
  userId,
  displayName,
  isAdmin,
  managesStores,
  wide = false,
}: {
  supabase: SupabaseClient<Database>;
  userId: string;
  displayName: string;
  isAdmin: boolean;
  managesStores: boolean;
  /** Full-bleed, for the landing page's wide layout (see BarShell). */
  wide?: boolean;
}) {
  return (
    <BarShell wide={wide} menu={<NavMenu isAdmin={isAdmin} managesStores={managesStores} />}>
      <NotificationBell supabase={supabase} userId={userId} />
      <Link href="/me" className={chip(wide)}>
        <span className="truncate">{displayName}</span>
      </Link>
    </BarShell>
  );
}

/**
 * The same bar for signed-out visitors on the public pages: a smaller menu and Sign in.
 * `wide` (the landing page) swaps the menu for links to the page's sections from md up.
 */
export function PublicAppBar({ wide = false }: { wide?: boolean }) {
  return (
    <BarShell wide={wide} menuBelowMdOnly={wide} menu={<NavMenu signedOut />}>
      {wide && (
        <nav aria-label="On this page" className="hidden items-center gap-1 md:flex">
          {LANDING_SECTIONS.map((s) => (
            <a key={s.href} href={s.href} className={SECTION_LINK}>
              {s.label}
            </a>
          ))}
        </nav>
      )}
      <Link href="/login" className={chip(wide)}>
        Sign in
      </Link>
    </BarShell>
  );
}

/** Sign in / profile chip: 40px in the app's bar, 48px in the landing page's (its tap targets are all 44+). */
const chip = (wide: boolean) =>
  `interactive flex ${wide ? "h-control-lg" : "h-control-md"} max-w-32 min-w-control-md items-center justify-center rounded-full border border-border bg-surface px-3 text-heading-01`;

/** The landing page's sections (ids in src/app/(landing)/about/page.tsx). */
const LANDING_SECTIONS = [
  { href: "#borrow", label: "For players" },
  { href: "#bot", label: "ArmoryBot" },
  { href: "#stores", label: "For stores" },
];

const SECTION_LINK =
  "interactive flex min-h-control-lg items-center rounded-control px-3 text-label text-foreground";

/**
 * Menu, the ArmoryPal wordmark (→ Home), then the right-hand items.
 *
 * Narrow (inside <PageColumn>): cancels the column's top/side padding so the bar sits flush,
 * then pads for the notch itself. Wide (the landing page, which has no column): runs edge to
 * edge with its content at the landing width. From md up the signed-out menu gives way to the
 * section links.
 */
function BarShell({
  menu,
  children,
  wide = false,
  menuBelowMdOnly = false,
}: {
  menu: React.ReactNode;
  children: React.ReactNode;
  wide?: boolean;
  menuBelowMdOnly?: boolean;
}) {
  const items = (
    <>
      {menuBelowMdOnly ? <div className="md:hidden">{menu}</div> : menu}
      {/* In the wide bar the wordmark is a 48px target too (the landing page's targets are all 44+). */}
      <Link href="/" className={`wordmark min-w-0 flex-1 truncate px-1 ${wide ? "flex min-h-control-lg items-center" : ""}`}>
        <span className="truncate">ArmoryPal</span>
      </Link>
      {children}
    </>
  );
  if (!wide) {
    return (
      <div className="sticky top-0 z-20 -mx-4 -mt-[max(1rem,env(safe-area-inset-top))] mb-4 flex items-center gap-1 border-b border-border bg-background/90 px-2 pt-[calc(0.25rem+env(safe-area-inset-top))] pb-1 backdrop-blur">
        {items}
      </div>
    );
  }
  return (
    <div className="sticky top-0 z-20 border-b border-border bg-background/90 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto flex max-w-landing items-center gap-1 px-2 py-1 md:px-4">{items}</div>
    </div>
  );
}
