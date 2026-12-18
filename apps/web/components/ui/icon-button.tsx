import type { ButtonHTMLAttributes, ReactNode } from 'react';

/** An icon-only button. The label is required: it is the accessible name and the tooltip. */
export default function IconButton({
  label,
  danger = false,
  children,
  ...props
}: { label: string; danger?: boolean; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`icon-btn ${danger ? 'icon-btn--danger' : ''}`} aria-label={label} title={label} {...props}>
      {children}
    </button>
  );
}
