import type { RequestView } from "@/lib/request-view";
import type { Coverage } from "@/lib/rules";

const CHIP: Record<Coverage, string> = {
  open: "bg-chip-open-bg text-chip-open-fg",
  partial: "bg-chip-partial-bg text-chip-partial-fg",
  covered: "bg-chip-covered-bg text-chip-covered-fg",
};

/** A request's status: "Need 2", "1 of 2 coming" or "Covered · 2". */
export function CoverageChip({ request }: { request: Pick<RequestView, "coverage" | "quantity" | "pledged"> }) {
  const text =
    request.coverage === "open"
      ? `Need ${request.quantity}`
      : request.coverage === "partial"
        ? `${request.pledged} of ${request.quantity} coming`
        : `Covered · ${request.quantity}`;
  return <span className={`rounded-full px-2 py-0.5 text-tag whitespace-nowrap ${CHIP[request.coverage]}`}>{text}</span>;
}
