import { ExternalLink } from 'lucide-react';
import type { Source } from '@checagem/shared';
import { sourceDomain } from '@/lib/sources';

/** A cited source: its domain first, then the title, opening in a new tab. */
export default function SourceChip({ source }: { source: Source }) {
  const domain = sourceDomain(source.url);
  const showTitle = source.title && source.title !== domain && source.title.trim().length > 2;
  return (
    <a className="source-chip" href={source.url} target="_blank" rel="noopener noreferrer" title={source.title || source.url}>
      <ExternalLink size={14} aria-hidden />
      <span className="source-chip__domain">{domain}</span>
      {showTitle && <span className="source-chip__title">{source.title}</span>}
    </a>
  );
}

export function SourceChips({ sources }: { sources: Source[] }) {
  if (sources.length === 0) return null;
  return (
    <div className="source-chips">
      {sources.map((s) => (
        <SourceChip key={s.url} source={s} />
      ))}
    </div>
  );
}
