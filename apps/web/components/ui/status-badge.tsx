import type { Verification } from '@checagem/shared';
import { statusDescription, statusLabel } from '@/lib/cards';

/** Who stands behind a verdict: a dot and a short label; the full sentence is the tooltip. */
export default function StatusBadge({ status, by }: Pick<Verification, 'status' | 'by'>) {
  const description = statusDescription(status, by);
  return (
    <span className={`status status--${status}`} title={description}>
      <span className="dot" aria-hidden />
      {statusLabel(status, by)}
      <span className="sr-only">: {description}</span>
    </span>
  );
}
