import { useEffect, useState } from 'react';
import type { SceneGraph, SnapReport, VerifyReport } from '../types';
import type { ForensicState } from '../lib/forensicInterp';
import type { TimedEvent } from '../lib/timeline';
import { citationEntries } from '../lib/verify';
import { TimelineTab } from './TimelineTab';
import { ContradictionsTab } from './ContradictionsTab';
import { VerificationTab } from './VerificationTab';
import { ForensicTab } from './ForensicTab';

type Tab = 'forensic' | 'timeline' | 'contradictions' | 'verification';

interface InspectorProps {
  scene: SceneGraph;
  events: TimedEvent[];
  activeEventId: string | null;
  verify: VerifyReport | null;
  snap: SnapReport | null;
  eventTimes: Map<string, number>;
  forensicState?: ForensicState | null;
  onSeek: (time: number, eventId?: string) => void;
}

export function Inspector({ scene, events, activeEventId, verify, snap, eventTimes, forensicState, onSeek }: InspectorProps) {
  const hasForensic = Boolean(forensicState);
  const [tab, setTab] = useState<Tab>(hasForensic ? 'forensic' : 'timeline');
  const citationCount = citationEntries(scene).length;

  useEffect(() => {
    setTab(hasForensic ? 'forensic' : 'timeline');
    // Only re-default when a different case is loaded, not on every scrub.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene.case_meta.case_id, hasForensic]);

  return (
    <aside className="inspector">
      <div className="inspector-tabs" role="tablist">
        {hasForensic && forensicState && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'forensic'}
            className={`inspector-tab${tab === 'forensic' ? ' active' : ''}`}
            onClick={() => setTab('forensic')}
          >
            Forensic Step
            <span className="tab-count">{forensicState.index + 1}</span>
          </button>
        )}
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'timeline'}
          className={`inspector-tab${tab === 'timeline' ? ' active' : ''}`}
          onClick={() => setTab('timeline')}
        >
          Timeline & Events
          <span className="tab-count">{events.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'contradictions'}
          className={`inspector-tab${tab === 'contradictions' ? ' active' : ''}`}
          onClick={() => setTab('contradictions')}
        >
          Contradictions
          <span className="tab-count">{scene.contradictions.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'verification'}
          className={`inspector-tab${tab === 'verification' ? ' active' : ''}`}
          onClick={() => setTab('verification')}
        >
          Citations & Verification
          <span className="tab-count">{citationCount}</span>
        </button>
      </div>

      <div className="inspector-body">
        {tab === 'forensic' && forensicState && (
          <ForensicTab scene={scene} state={forensicState} verify={verify} onSeek={onSeek} />
        )}
        {tab === 'timeline' && (
          <TimelineTab scene={scene} events={events} activeEventId={activeEventId} onSeek={onSeek} />
        )}
        {tab === 'contradictions' && (
          <ContradictionsTab
            scene={scene}
            contradictions={scene.contradictions}
            eventTimes={eventTimes}
            onSeek={onSeek}
          />
        )}
        {tab === 'verification' && (
          <VerificationTab scene={scene} report={verify} snap={snap} onSeek={onSeek} eventTimes={eventTimes} />
        )}
      </div>
    </aside>
  );
}
