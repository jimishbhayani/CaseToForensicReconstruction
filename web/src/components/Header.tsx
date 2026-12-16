import { useRef } from 'react';
import type { CaseIndexEntry, SceneGraph, SnapReport, VerifyReport } from '../types';
import { formatPercent, formatTokens } from '../lib/format';
import { formatSnapScore, snapHeadlineScore, snapTone, snapTooltip } from '../lib/snap';
import { quoteMatchRate, verificationRate, verificationTone } from '../lib/verify';

interface HeaderProps {
  cases: CaseIndexEntry[];
  selectedCaseId: string | null;
  localName: string | null;
  scene: SceneGraph | null;
  verify: VerifyReport | null;
  snap: SnapReport | null;
  onSelectCase: (caseId: string) => void;
  onLoadLocal: (file: File) => void;
}

export function Header({
  cases,
  selectedCaseId,
  localName,
  scene,
  verify,
  snap,
  onSelectCase,
  onLoadLocal,
}: HeaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const rate = verificationRate(verify);
  const quoteRate = quoteMatchRate(verify);
  const tone = verificationTone(rate, quoteRate);
  const showSplit = rate != null && quoteRate != null && quoteRate - rate >= 0.15;
  const snapScore = snapHeadlineScore(snap);
  const snapToneClass = snapTone(snap);
  const verifyTooltip = verify
    ? `${verify.summary.exact_quote + verify.summary.normalized_quote}/${verify.summary.total} quotes matched verbatim in cited doc (${formatPercent(quoteRate)}); ${verify.summary.verified}/${verify.summary.total} matched exact chunk location (${formatPercent(rate)})`
    : 'Share of citations verified against the blinded corpus';

  return (
    <header className="app-header">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18">
            <path d="M12 2 21 7v10l-9 5-9-5V7Z" fill="none" stroke="currentColor" strokeWidth="1.4" />
            <path d="M12 7v10M7 9.5l10 5M17 9.5l-10 5" stroke="currentColor" strokeWidth="1" opacity="0.7" />
          </svg>
        </div>
        <div className="brand-text">
          <span className="brand-name">DOCKET REPLAY</span>
          <span className="brand-sub">Forensic Reconstruction</span>
        </div>
      </div>

      <div className="header-divider" />

      <label className="case-select">
        <span className="header-label">Case</span>
        <select
          value={selectedCaseId ?? (localName ? '__local__' : '')}
          onChange={(event) => {
            const value = event.target.value;
            if (value && value !== '__local__') onSelectCase(value);
          }}
          aria-label="Select case"
        >
          {cases.length === 0 && !localName && <option value="">No cases found</option>}
          {cases.map((entry) => (
            <option key={entry.case_id} value={entry.case_id}>
              {entry.case_id} · {entry.title}
            </option>
          ))}
          {localName && <option value="__local__">Local · {localName}</option>}
        </select>
        <span className="select-caret" aria-hidden="true">
          ▾
        </span>
      </label>

      <div className="header-badges">
        <span className="badge badge-cyan" title="Source tokens consumed by this case">
          <span className="badge-icon" aria-hidden="true">
            ◇
          </span>
          {formatTokens(scene?.stats.source_tokens)}
        </span>
        <span className="badge" title="Compiled in a single model pass with no retrieval augmentation">
          1 Single-Pass Request · 0 RAG
        </span>
        <span className={`badge badge-${tone}`} title={verifyTooltip}>
          <span className="badge-dot" aria-hidden="true" />
          {rate == null
            ? 'Verification N/A'
            : showSplit
              ? `${formatPercent(quoteRate)} quotes (${formatPercent(rate)} loc)`
              : `${formatPercent(rate)} citations verified`}
        </span>
        {snap && (
          <span
            className={`badge snap-pill badge-${snapToneClass}`}
            title={snapTooltip(snap)}
            tabIndex={0}
            role="note"
            aria-label={`SubQ Snap 1.3 audit. ${snapTooltip(snap).replace(/\n/g, '. ')}`}
          >
            <span className="snap-pill-mark" aria-hidden="true">
              S
            </span>
            Snap 1.3: {snapScore == null ? 'N/A' : `${formatSnapScore(snapScore)}/3`}
          </span>
        )}
      </div>

      <div className="header-spacer" />

      <button type="button" className="btn btn-accent" onClick={() => inputRef.current?.click()}>
        <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
          <path d="M8 2v8M5 5l3-3 3 3M2.5 11v2.5h11V11" fill="none" stroke="currentColor" strokeWidth="1.4" />
        </svg>
        Load Local .scene.json
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".json,application/json"
        className="visually-hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onLoadLocal(file);
          event.target.value = '';
        }}
      />
    </header>
  );
}
