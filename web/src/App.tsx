import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CaseIndex, CaseIndexEntry, SceneGraph, SnapReport, VerifyReport } from './types';
import { Header } from './components/Header';
import { MapCanvas } from './components/MapCanvas';
import { ForensicStageView } from './components/ForensicStageView';
import { TrackSelector } from './components/TrackSelector';
import { PlaybackBar } from './components/PlaybackBar';
import { Inspector } from './components/Inspector';
import { usePlayback } from './hooks/usePlayback';
import { forensicKeyPoints, forensicStateAt } from './lib/forensicInterp';
import { activeEventAt, sceneDuration, timedEvents } from './lib/timeline';
import { normalizeScene } from './lib/load';

type ViewMode = 'forensic' | 'tactical';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Fetch a JSON sidecar, returning null when it is absent or unreadable. */
async function fetchOptionalJson<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url, { cache: 'no-cache' });
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [cases, setCases] = useState<CaseIndexEntry[]>([]);
  const [examplesVersion, setExamplesVersion] = useState<string>('0');
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [scene, setScene] = useState<SceneGraph | null>(null);
  const [verify, setVerify] = useState<VerifyReport | null>(null);
  const [snap, setSnap] = useState<SnapReport | null>(null);
  const [localName, setLocalName] = useState<string | null>(null);
  const [loadingScene, setLoadingScene] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [visibleTrackIds, setVisibleTrackIds] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<ViewMode>('tactical');

  const duration = useMemo(() => (scene ? sceneDuration(scene) : 1), [scene]);
  const { time, playing, speed, setSpeed, seek, reset, toggle, step, setPlaying } = usePlayback(duration);

  const events = useMemo(() => (scene ? timedEvents(scene) : []), [scene]);
  const eventTimes = useMemo(
    () => new Map(events.map((item) => [item.event.id, item.t])),
    [events],
  );
  const active = useMemo(() => activeEventAt(events, time), [events, time]);

  const hasForensic = Boolean(scene?.forensic_replay && (scene.forensic_replay.keyframes?.length ?? 0) > 0);
  const forensicState = useMemo(
    () => (scene?.forensic_replay && hasForensic ? forensicStateAt(scene.forensic_replay, time) : null),
    [scene, hasForensic, time],
  );
  const forensicTicks = useMemo(
    () =>
      scene?.forensic_replay && hasForensic
        ? forensicKeyPoints(scene.forensic_replay).map((point, index) => ({
            id: `forensic-${index}`,
            t: point.t,
            label: `${point.time} · ${point.label}`,
            eventId: point.event_id ?? undefined,
          }))
        : [],
    [scene, hasForensic],
  );

  useEffect(() => {
    setViewMode(hasForensic ? 'forensic' : 'tactical');
  }, [hasForensic, scene]);

  useEffect(() => {
    let cancelled = false;
    fetch(`${import.meta.env.BASE_URL}examples/index.json`, { cache: 'no-cache' })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status} for examples/index.json`);
        return response.json() as Promise<CaseIndex>;
      })
      .then((index) => {
        if (cancelled) return;
        const list = Array.isArray(index.cases) ? index.cases : [];
        if (index.generated_at) setExamplesVersion(String(index.generated_at));
        setCases(list);
        const requested = new URLSearchParams(window.location.search).get('case');
        const initial = requested && list.some((entry) => entry.case_id === requested) ? requested : list[0]?.case_id;
        if (initial) setSelectedCaseId(initial);
        else setLoadingScene(false);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setManifestError(
          `Could not load examples/index.json (${errorMessage(error)}). Run "npm run sync:examples" or load a local .scene.json.`,
        );
        setLoadingScene(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedCaseId) return;
    const entry = cases.find((item) => item.case_id === selectedCaseId);
    if (!entry) return;

    let cancelled = false;
    setLoadingScene(true);
    setLoadError(null);

    (async () => {
      const base = import.meta.env.BASE_URL;
      const q = `?v=${encodeURIComponent(examplesVersion)}`;
      const sceneResponse = await fetch(`${base}examples/${entry.scene}${q}`, { cache: 'no-cache' });
      if (!sceneResponse.ok) throw new Error(`HTTP ${sceneResponse.status} loading ${entry.scene}`);
      const sceneData = normalizeScene(await sceneResponse.json());

      const [verifyData, snapData] = await Promise.all([
        entry.verify ? fetchOptionalJson<VerifyReport>(`${base}examples/${entry.verify}${q}`) : Promise.resolve(null),
        entry.snap ? fetchOptionalJson<SnapReport>(`${base}examples/${entry.snap}${q}`) : Promise.resolve(null),
      ]);

      if (cancelled) return;
      setScene(sceneData);
      setVerify(verifyData);
      setSnap(snapData);
      setLocalName(null);
      setVisibleTrackIds(new Set(sceneData.narrative_tracks.map((track) => track.id)));
      seek(0);
      setPlaying(false);
      setLoadingScene(false);
    })().catch((error: unknown) => {
      if (cancelled) return;
      setLoadError(errorMessage(error));
      setLoadingScene(false);
    });

    return () => {
      cancelled = true;
    };
  }, [selectedCaseId, cases, seek, setPlaying]);

  const handleLocalFile = useCallback(
    async (file: File) => {
      setLoadError(null);
      try {
        const text = await file.text();
        const data = normalizeScene(JSON.parse(text));

        const match = cases.find((entry) => entry.case_id === data.case_meta.case_id);
        const base = import.meta.env.BASE_URL;
        const [verifyData, snapData] = await Promise.all([
          match?.verify ? fetchOptionalJson<VerifyReport>(`${base}examples/${match.verify}`) : Promise.resolve(null),
          match?.snap ? fetchOptionalJson<SnapReport>(`${base}examples/${match.snap}`) : Promise.resolve(null),
        ]);

        setScene(data);
        setVerify(verifyData);
        setSnap(snapData);
        setSelectedCaseId(null);
        setLocalName(file.name);
        setVisibleTrackIds(new Set(data.narrative_tracks.map((track) => track.id)));
        seek(0);
        setPlaying(false);
      } catch (error) {
        setLoadError(`Could not load ${file.name}: ${errorMessage(error)}`);
      }
    },
    [cases, seek, setPlaying],
  );

  const handleSelectCase = useCallback((caseId: string) => {
    setSelectedCaseId(caseId);
    const url = new URL(window.location.href);
    url.searchParams.set('case', caseId);
    window.history.replaceState(null, '', url);
  }, []);

  const handleSeek = useCallback(
    (nextTime: number, _eventId?: string) => {
      setPlaying(false);
      seek(nextTime);
    },
    [seek, setPlaying],
  );

  const toggleTrack = useCallback((trackId: string) => {
    setVisibleTrackIds((current) => {
      const next = new Set(current);
      if (next.has(trackId)) next.delete(trackId);
      else next.add(trackId);
      return next;
    });
  }, []);

  const setAllTracks = useCallback(
    (visible: boolean) => {
      setVisibleTrackIds(new Set(visible && scene ? scene.narrative_tracks.map((track) => track.id) : []));
    },
    [scene],
  );

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as Element | null;
      if (target?.closest?.('button, input, textarea, select, [contenteditable="true"]')) return;
      if (event.code === 'Space') {
        event.preventDefault();
        toggle();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        step(event.shiftKey ? -10 : -1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        step(event.shiftKey ? 10 : 1);
      } else if (event.key.toLowerCase() === 'r') {
        reset();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [toggle, step, reset]);

  return (
    <div className="app-shell">
      <Header
        cases={cases}
        selectedCaseId={selectedCaseId}
        localName={localName}
        scene={scene}
        verify={verify}
        snap={snap}
        onSelectCase={handleSelectCase}
        onLoadLocal={handleLocalFile}
      />

      <div className="app-main">
        <section className="left-panel">
          {scene ? (
            <>
              <div className="map-panel">
                <div className="map-topbar">
                  <div className="map-title">
                    <span className="map-title-dot" aria-hidden="true" />
                    <span className="map-title-text">{scene.case_meta.title}</span>
                  </div>
                  <div className="map-meta">
                    {scene.case_meta.case_type && <span className="map-meta-chip">{scene.case_meta.case_type}</span>}
                    {scene.case_meta.accident_date && <span>{scene.case_meta.accident_date}</span>}
                    {scene.case_meta.location && <span className="map-meta-location">{scene.case_meta.location}</span>}
                    <span>{scene.map_bounds.units.toUpperCase()} FRAME</span>
                    <span className="map-meta-origin" title={scene.map_bounds.origin_description}>
                      ORIGIN: {scene.map_bounds.origin_description}
                    </span>
                  </div>
                  {hasForensic && (
                    <div className="view-toggle" role="group" aria-label="Stage view">
                      <button
                        type="button"
                        className={viewMode === 'forensic' ? 'on' : ''}
                        onClick={() => setViewMode('forensic')}
                        aria-pressed={viewMode === 'forensic'}
                      >
                        Forensic Cutaway
                      </button>
                      <button
                        type="button"
                        className={viewMode === 'tactical' ? 'on' : ''}
                        onClick={() => setViewMode('tactical')}
                        aria-pressed={viewMode === 'tactical'}
                      >
                        Tactical Radar Map
                      </button>
                    </div>
                  )}
                </div>
                {viewMode === 'forensic' && scene.forensic_replay ? (
                  <ForensicStageView scene={scene} time={time} onSeek={handleSeek} onDropFile={handleLocalFile} />
                ) : (
                  <MapCanvas
                    scene={scene}
                    time={time}
                    visibleTrackIds={visibleTrackIds}
                    onSeek={handleSeek}
                    onDropFile={handleLocalFile}
                  />
                )}
              </div>

              {viewMode === 'tactical' && (
                <TrackSelector
                  tracks={scene.narrative_tracks}
                  visibleTrackIds={visibleTrackIds}
                  onToggle={toggleTrack}
                  onSetAll={setAllTracks}
                />
              )}

              <PlaybackBar
                time={time}
                duration={duration}
                playing={playing}
                speed={speed}
                events={events}
                contradictions={scene.contradictions}
                eventTimes={eventTimes}
                forensicTicks={viewMode === 'forensic' ? forensicTicks : []}
                onToggle={toggle}
                onReset={reset}
                onSpeed={setSpeed}
                onSeek={handleSeek}
              />
            </>
          ) : (
            <div className={`stage-placeholder${manifestError || loadError ? ' error' : ''}`}>
              {loadingScene ? (
                <>
                  <div className="loader-ring" aria-hidden="true" />
                  <div className="placeholder-title">ACQUIRING CASE DATA</div>
                  <div className="placeholder-sub">Decoding scene graph · {selectedCaseId ?? 'local file'}</div>
                </>
              ) : (
                <>
                  <div className="placeholder-glyph" aria-hidden="true">
                    ⚠
                  </div>
                  <div className="placeholder-title">NO CASE LOADED</div>
                  <p className="placeholder-sub">{manifestError ?? loadError ?? 'Select a case or load a local .scene.json file.'}</p>
                </>
              )}
            </div>
          )}
        </section>

        {scene && (
          <Inspector
            scene={scene}
            events={events}
            activeEventId={active?.event.id ?? null}
            verify={verify}
            snap={snap}
            eventTimes={eventTimes}
            forensicState={forensicState}
            onSeek={handleSeek}
          />
        )}
      </div>

      {loadError && scene && (
        <div className="toast-error" role="alert">
          <span>{loadError}</span>
          <button type="button" onClick={() => setLoadError(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}
    </div>
  );
}
