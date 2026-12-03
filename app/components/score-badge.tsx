import type { ExitScore } from "@/lib/scan-types";

const STYLES: Record<ExitScore, string> = {
  EASY: "bg-easy/10 text-easy ring-easy/25",
  HARD: "bg-hard/10 text-hard ring-hard/25",
  TRAPPED: "bg-trapped/10 text-trapped ring-trapped/25",
};

export function ScoreBadge({ score, reason }: { score: ExitScore; reason?: string }) {
  return (
    <span
      title={reason}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wide ring-1 ring-inset ${STYLES[score]}`}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
      {score}
    </span>
  );
}
