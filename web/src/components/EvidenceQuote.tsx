import type { Citation } from '../types';

export function EvidenceQuote({ citation }: { citation: Citation }) {
  return (
    <blockquote className="evidence-quote">
      <span className="quote-anchor">
        {citation.doc_id} · {citation.loc}
        {citation.witness ? ` · ${citation.witness}` : ''}
        {citation.source_kind && citation.source_kind !== 'other' ? ` · ${citation.source_kind.replace(/_/g, ' ')}` : ''}
      </span>
      <span className="quote-text">“{citation.verbatim_quote}”</span>
    </blockquote>
  );
}

export function EvidenceList({ citations }: { citations: Citation[] }) {
  if (!citations.length) return null;
  return (
    <div className="evidence-list">
      {citations.map((citation, index) => (
        <EvidenceQuote key={`${citation.doc_id}-${citation.loc}-${index}`} citation={citation} />
      ))}
    </div>
  );
}
