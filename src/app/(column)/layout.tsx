import { PageColumn } from "@/components/page-column";

/**
 * Pages outside the app and public groups (login, welcome, ~offline, privacy, terms,
 * suspended): the narrow column only. No cookies here, so /~offline stays static.
 */
export default function ColumnLayout({ children }: { children: React.ReactNode }) {
  return <PageColumn>{children}</PageColumn>;
}
