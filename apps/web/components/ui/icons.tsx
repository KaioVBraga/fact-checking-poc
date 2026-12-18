import { CircleAlert, CircleCheck, CircleDashed, CircleHelp, CircleX, LoaderCircle, type LucideProps } from 'lucide-react';
import type { VerificationStatus } from '@checagem/shared';
import type { IconName } from '@/lib/cards';

const ICONS = { CircleCheck, CircleX, CircleAlert, CircleHelp, CircleDashed } as const;

/** Renders the Lucide icon named by lib/cards (verdictLabel). */
export function NamedIcon({ name, ...props }: { name: IconName } & LucideProps) {
  const Icon = ICONS[name];
  return <Icon aria-hidden {...props} />;
}

/** The icon for a claim's state before it has a verdict. */
export function StateIcon({ status, ...props }: { status: VerificationStatus } & LucideProps) {
  if (status === 'verificando') return <LoaderCircle aria-hidden className="spin" {...props} />;
  if (status === 'erro') return <CircleX aria-hidden {...props} />;
  return <CircleDashed aria-hidden {...props} />;
}
