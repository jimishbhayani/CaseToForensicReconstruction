import { useMemo, useState } from 'react';
import type { SceneGraph, VerifyReport, VerifyStatus } from '../types';
import { formatPercent } from '../lib/format';
import {
  STATUS_LABELS,
  STATUS_ORDER,
  STATUS_SHORT,
  citationEntries,
  countStatuses,
  normalizeStatus,
  statusFor,
  verifyResultMap,
} from '../lib/verify';

interface VerificationTabProps {
  scene: SceneGraph;
  report: VerifyReport | null;
  onSeek: (time: number, eventId?: string) => void;
  eventTimes: Map<string, number>;
}

type Filter = 'all' | VerifyStatus;

export function VerificationTab({ scene, report, onSeek, eventTimes }: VerificationTabProps) {
  const entries = useMemo(() => citationEntries(scene), [scene]);
  const results = useMemo(() => verifyResultMap(report), [report]);
  const counts = useMemo(() => countStatuses(entries, results), [entries, results]);
  const [filter, setFilter] = useState<Filter>('all');

  const rate = report?.summary.verification_rate ?? null;
  const filtered = filter === 'all' ? entries : entries.filter((entry) => statusFor(entry, results) === filter);

  return (
    <div className="verification-tab">
      <div className="verify-hero">
        <div className="verify-rate-block">
          <span className={`verify-rate${rate != null && rate >= 0.95 ? ' good' : rate != null && rate >= 0.8 ? ' warn' : ''}`}>
            {formatPercent(rate)}
          </span>
          <span className="verify-rate-label">citation verification</span>
        </div>
        <div className="verify-summary">
          {report ? (
            <>
              <span>
                <b>{report.summary.verified}</b> / {report.summary.total} strict verified
              </span>
              <span>
                quotes <b>{report.summary.exact_quote + report.summary.normalized_quote}</b> · doc <b>{report.summary.doc_match}</b> · loc <b>{report.summary.loc_match}</b>
              </span>
              <span className="verify-corpus" title="Blinded corpus checked against">
                {report.corpus}
              </span>
            </>
          ) : (
            <span>No verify.json loaded for this scene.</span>
          )}
        </div>
      </div>

      <div className="verify-filters">
        <FilterChip active={filter === 'all'} onClick={() => setFilter('all')} label="All" count={entries.length} />
        {STATUS_ORDER.map((status) => (
          <FilterChip
            key={status}
            active={filter === status}
            onClick={() => setFilter(status)}
            label={STATUS_SHORT[status]}
            count={counts[status]}
            status={status}
          />
        ))}
      </div>

      <div className="citation-list">
        {filtered.map((entry, index) => {
          const result = results.get(entry.path);
          const status = normalizeStatus(result?.status);
          const t = entry.eventId ? eventTimes.get(entry.eventId) : undefined;
          return (
            <article
              key={`${entry.path}-${index}`}
              className={`citation-row status-${status}${entry.eventId ? ' seekable' : ''}`}
              onClick={() => {
                if (t != null && entry.eventId) onSeek(t, entry.eventId);
              }}
            >
              <div className="citation-head">
                <span className={`status-badge ${status}`}>{STATUS_LABELS[status]}</span>
                <span className="citation-doc">{entry.citation.doc_id}</span>
                <span className="citation-loc">{entry.citation.loc}</span>
                {result && !result.loc_ok && result.found_locs && result.found_locs.length > 0 && (
                  <span className="citation-found">found at {result.found_locs.join(', ')}</span>
                )}
              </div>
              <blockquote className="citation-quote">“{entry.citation.verbatim_quote}”</blockquote>
              <div className="citation-foot">
                <span className="citation-owner">{entry.ownerLabel}</span>
                <code>{entry.path}</code>
                {result?.note ? <span className="citation-note">{result.note}</span> : null}
              </div>
            </article>
          );
        })}
        {filtered.length === 0 && <div className="empty-state compact">No citations with this status.</div>}
      </div>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  label,
  count,
  status,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
  status?: VerifyStatus;
}) {
  return (
    <button
      type="button"
      className={`filter-chip${active ? ' active' : ''}${status ? ` status-${status}` : ''}`}
      onClick={onClick}
    >
      {label}
      <span>{count}</span>
    </button>
  );
}
