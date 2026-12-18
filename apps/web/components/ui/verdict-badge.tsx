import type { Verdict } from '@checagem/shared';
import { verdictLabel } from '@/lib/cards';
import { NamedIcon } from './icons';

/** The verdict as a tinted pill: icon and text, never colour alone. */
export default function VerdictBadge({ verdict }: { verdict: Verdict | null }) {
  const label = verdictLabel(verdict);
  return (
    <span className={`badge ${verdict ? `badge--${verdict}` : ''}`}>
      <NamedIcon name={label.icon} size={16} strokeWidth={2.25} />
      {label.text}
    </span>
  );
}
