/**
 * The app's narrow, centred page column, padded for the notch and home indicator. Every page
 * uses it except the landing page (src/app/(landing)), which is wider. <AppBar> cancels its
 * top and side padding to sit flush.
 */
export function PageColumn({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto min-h-dvh max-w-lg px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      {children}
    </div>
  );
}
