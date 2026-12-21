import { AppBar, PublicAppBar } from "@/components/app-bar";
import { getOptionalProfile } from "@/lib/auth";

/**
 * The landing page (/about, shown at "/" to signed-out visitors). Unlike every other page it
 * has no <PageColumn>: the bar runs edge to edge, and each section sets its own width
 * (max-w-landing, 1120px) so a section's background can run edge to edge too.
 */
export default async function LandingLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getOptionalProfile();
  return (
    <div className="min-h-dvh pb-[env(safe-area-inset-bottom)]">
      {ctx ? (
        <AppBar
          wide
          supabase={ctx.supabase}
          userId={ctx.user.id}
          displayName={ctx.profile.display_name}
          isAdmin={ctx.profile.is_admin}
          managesStores={ctx.managesStores}
        />
      ) : (
        <PublicAppBar wide />
      )}
      {children}
    </div>
  );
}
