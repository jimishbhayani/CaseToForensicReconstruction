import { useState } from 'react';
import type { SceneGraph, VerifyReport } from '../types';
import type { TimedEvent } from '../lib/timeline';
import { citationEntries } from '../lib/verify';
import { TimelineTab } from './TimelineTab';
import { ContradictionsTab } from './ContradictionsTab';
import { VerificationTab } from './VerificationTab';

type Tab = 'timeline' | 'contradictions' | 'verification';

interface InspectorProps {
  scene: SceneGraph;
  events: TimedEvent[];
  activeEventId: string | null;
  verify: VerifyReport | null;
  eventTimes: Map<string, number>;
  onSeek: (time: number, eventId?: string) => void;
}

export function Inspector({ scene, events, activeEventId, verify, eventTimes, onSeek }: InspectorProps) {
  const [tab, setTab] = useState<Tab>('timeline');
  const citationCount = citationEntries(scene).length;

  return (
    <aside className="inspector">
      <div className="inspector-tabs" role="tablist">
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
          <VerificationTab scene={scene} report={verify} onSeek={onSeek} eventTimes={eventTimes} />
        )}
      </div>
    </aside>
  );
}
