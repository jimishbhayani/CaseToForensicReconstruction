"""Strict Pydantic v2 schema for a forensic SceneGraph.

The schema is deliberately closed (``extra="forbid"``) and reference-checked:
every entity/landmark/event/track id is unique, every cross-reference points at
something that exists, every position lies inside ``map_bounds``, and every
evidentiary claim carries a verbatim citation that can be checked against the
blinded corpus.
"""
from __future__ import annotations

import math
import re
from datetime import datetime
from enum import Enum
from typing import Annotated, Iterator, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, model_validator

ID_PATTERN = r"^[A-Za-z][A-Za-z0-9_.:-]*$"
COLOR_PATTERN = r"^#[0-9A-Fa-f]{6}$"


def _normalise_heading(value: object) -> float:
    if isinstance(value, str):
        match = re.fullmatch(r"\s*(-?\d+(?:\.\d+)?)\s*°?\s*", value)
        if not match:
            raise ValueError("heading must be numeric degrees, e.g. 275 or '275 deg'")
        value = float(match.group(1))
    value = float(value)
    if not math.isfinite(value):
        raise ValueError("heading must be finite")
    value %= 360.0
    return 0.0 if value == 360.0 else value


def _normalise_tilt(value: object) -> float:
    if isinstance(value, str):
        match = re.fullmatch(r"\s*(-?\d+(?:\.\d+)?)\s*°?\s*", value)
        if not match:
            raise ValueError("tilt must be numeric degrees")
        value = float(match.group(1))
    value = float(value)
    if not math.isfinite(value) or not -90.0 <= value <= 90.0:
        raise ValueError("tilt must be between -90 and 90 degrees")
    return value


Heading = Annotated[float, BeforeValidator(_normalise_heading), Field(ge=0, lt=360)]
Tilt = Annotated[float, BeforeValidator(_normalise_tilt), Field(ge=-90, le=90)]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", validate_assignment=True)


# ---------------------------------------------------------------------------
# Enumerations
# ---------------------------------------------------------------------------


class SourceKind(str, Enum):
    witness_testimony = "witness_testimony"
    telemetry = "telemetry"
    cvr = "cvr"
    atc = "atc"
    vdr = "vdr"
    official_report = "official_report"
    physical_evidence = "physical_evidence"
    photograph = "photograph"
    other = "other"


class AccountType(str, Enum):
    witness = "witness"
    telemetry = "telemetry"
    official = "official"
    reconstructed = "reconstructed"


class EntityKind(str, Enum):
    aircraft = "aircraft"
    vessel = "vessel"
    vehicle = "vehicle"
    person = "person"
    group = "group"
    structure = "structure"
    wildlife = "wildlife"
    other = "other"


class LandmarkKind(str, Enum):
    shoreline = "shoreline"
    bridge = "bridge"
    pier = "pier"
    channel = "channel"
    airport = "airport"
    runway = "runway"
    road = "road"
    building = "building"
    buoy = "buoy"
    tower = "tower"
    other = "other"


class EventKind(str, Enum):
    impact = "impact"
    near_miss = "near_miss"
    loss_of_control = "loss_of_control"
    engine_failure = "engine_failure"
    power_loss = "power_loss"
    ditching = "ditching"
    grounding = "grounding"
    bridge_collapse = "bridge_collapse"
    fire = "fire"
    evacuation = "evacuation"
    mayday = "mayday"
    turn = "turn"
    climb = "climb"
    descent = "descent"
    level_flight = "level_flight"
    other = "other"


class Severity(str, Enum):
    low = "low"
    medium = "medium"
    high = "high"
    critical = "critical"


# ---------------------------------------------------------------------------
# Evidence
# ---------------------------------------------------------------------------


class Citation(StrictModel):
    """A verbatim quote tied to one anchored location in the blinded corpus."""

    doc_id: str = Field(min_length=1, max_length=200, description="DOC value of the corpus anchor")
    loc: str = Field(min_length=1, max_length=200, description="LOC value, e.g. 'L120-L128' or 'p.37'")
    verbatim_quote: str = Field(
        min_length=1,
        max_length=20000,
        description="Exact words copied from the corpus at this location",
    )
    source_kind: SourceKind = Field(default=SourceKind.other, description="Type of underlying record")
    witness: str | None = Field(default=None, max_length=300, description="Witness or system that produced it")
    note: str | None = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def _check(self) -> "Citation":
        if "\n" in self.doc_id or "\n" in self.loc:
            raise ValueError("doc_id and loc must be single-line anchor values")
        if self.verbatim_quote.strip().startswith("=== DOC:"):
            raise ValueError("verbatim_quote must be the source text, not the corpus anchor")
        if not self.verbatim_quote.strip():
            raise ValueError("verbatim_quote must not be blank")
        return self


# ---------------------------------------------------------------------------
# Case / map
# ---------------------------------------------------------------------------


class CaseMeta(StrictModel):
    case_id: str = Field(min_length=1, max_length=120)
    title: str = Field(min_length=1, max_length=500)
    source_corpus: str = Field(min_length=1, description="Path to the blinded corpus this graph was built from")
    case_type: str | None = Field(default=None, max_length=200, description="e.g. aviation, marine, rail")
    accident_date: str | None = Field(default=None, max_length=100)
    location: str | None = Field(default=None, max_length=300)
    jurisdiction: str | None = Field(default=None, max_length=200)
    compiled_by: str = "SubQ Savant"
    model: str | None = None
    generated_at: datetime | None = None
    source_documents: list[str] = Field(default_factory=list, description="DOC ids used")
    notes: str | None = Field(default=None, max_length=5000)


class MapBounds(StrictModel):
    """Local planar reconstruction frame (meters)."""

    min_x: float
    max_x: float
    min_y: float
    max_y: float
    units: Literal["meters"] = "meters"
    origin_description: str = Field(
        min_length=1,
        max_length=500,
        description="What (0,0) means, e.g. 'bridge pier 17 center; x east, y north'",
    )
    north_axis_deg: float = Field(
        default=0.0,
        ge=-360,
        le=360,
        description="Compass heading of the +y axis (0 = +y is north)",
    )

    @model_validator(mode="after")
    def _check(self) -> "MapBounds":
        if self.max_x <= self.min_x:
            raise ValueError("max_x must be greater than min_x")
        if self.max_y <= self.min_y:
            raise ValueError("max_y must be greater than min_y")
        if (self.max_x - self.min_x) * (self.max_y - self.min_y) <= 0:
            raise ValueError("map_bounds must have a positive area")
        return self

    def contains(self, x: float, y: float) -> bool:
        return self.min_x <= x <= self.max_x and self.min_y <= y <= self.max_y


# ---------------------------------------------------------------------------
# Scene objects
# ---------------------------------------------------------------------------


class Landmark(StrictModel):
    id: str = Field(pattern=ID_PATTERN, max_length=100)
    name: str = Field(min_length=1, max_length=300)
    kind: LandmarkKind
    x: float
    y: float
    z: float | None = None
    uncertainty_m: float | None = Field(default=None, ge=0)
    description: str | None = Field(default=None, max_length=3000)
    evidence: list[Citation] = Field(default_factory=list)


class Entity(StrictModel):
    id: str = Field(pattern=ID_PATTERN, max_length=100)
    name: str = Field(min_length=1, max_length=300)
    kind: EntityKind
    role: str | None = Field(default=None, max_length=300, description="e.g. aircraft, witness, bridge")
    description: str | None = Field(default=None, max_length=3000)
    length_m: float | None = Field(default=None, ge=0)
    width_m: float | None = Field(default=None, ge=0)
    height_m: float | None = Field(default=None, ge=0)
    initial_x: float | None = None
    initial_y: float | None = None
    color: str | None = Field(default=None, pattern=COLOR_PATTERN)
    evidence: list[Citation] = Field(default_factory=list)

    @model_validator(mode="after")
    def _check(self) -> "Entity":
        if (self.initial_x is None) != (self.initial_y is None):
            raise ValueError("initial_x and initial_y must be provided together")
        return self


class Sightline(StrictModel):
    """A line of sight from an event position toward an entity, landmark or point."""

    id: str | None = Field(default=None, max_length=100)
    target_entity_id: str | None = None
    target_landmark_id: str | None = None
    target_x: float | None = None
    target_y: float | None = None
    bearing_deg: Heading
    elevation_deg: Tilt = 0.0
    range_m: float | None = Field(default=None, ge=0)
    blocked: bool = False
    blocked_by: str | None = Field(default=None, max_length=100, description="Entity or landmark id")
    description: str | None = Field(default=None, max_length=2000)
    evidence: list[Citation] = Field(default_factory=list)

    @model_validator(mode="after")
    def _check(self) -> "Sightline":
        has_point = self.target_x is not None or self.target_y is not None
        if has_point and (self.target_x is None or self.target_y is None):
            raise ValueError("target_x and target_y must be provided together")
        forms = sum(
            [
                self.target_entity_id is not None,
                self.target_landmark_id is not None,
                has_point,
            ]
        )
        if forms != 1:
            raise ValueError(
                "a sightline needs exactly one target: target_entity_id, target_landmark_id, or target_x/target_y"
            )
        return self


class TimelineEvent(StrictModel):
    id: str = Field(pattern=ID_PATTERN, max_length=100)
    time: str = Field(
        min_length=1,
        max_length=100,
        description="ISO-8601 timestamp or relative time such as 'T+00:00:42'",
    )
    time_seconds: float | None = Field(default=None, description="Seconds relative to the first event")
    kind: EventKind
    entity_id: str | None = None
    landmark_id: str | None = None
    x: float = Field(description="meters east of map origin")
    y: float = Field(description="meters north of map origin")
    z: float | None = Field(default=None, description="meters above the reconstruction datum")
    heading_deg: Heading = Field(description="0 = north, clockwise")
    tilt_deg: Tilt = Field(default=0.0, description="pitch: + up, - down")
    speed_mps: float | None = Field(default=None, ge=0)
    description: str | None = Field(default=None, max_length=5000)
    sightlines: list[Sightline] = Field(default_factory=list)
    evidence: list[Citation] = Field(min_length=1)


class TrackWaypoint(StrictModel):
    time: str = Field(min_length=1, max_length=100)
    time_seconds: float | None = None
    x: float
    y: float
    heading_deg: Heading
    tilt_deg: Tilt | None = None
    speed_mps: float | None = Field(default=None, ge=0)
    note: str | None = Field(default=None, max_length=1000)


class NarrativeTrack(StrictModel):
    """One competing account of what happened (witness, telemetry, official, ...)."""

    id: str = Field(pattern=ID_PATTERN, max_length=100)
    label: str = Field(min_length=1, max_length=300)
    account_type: AccountType
    source_name: str = Field(min_length=1, max_length=300, description="Witness name or data system")
    entity_id: str | None = None
    confidence: float = Field(ge=0, le=1)
    waypoints: list[TrackWaypoint] = Field(min_length=1)
    summary: str | None = Field(default=None, max_length=3000)
    evidence: list[Citation] = Field(default_factory=list)


class Contradiction(StrictModel):
    id: str = Field(pattern=ID_PATTERN, max_length=100)
    topic: str = Field(min_length=1, max_length=300)
    description: str = Field(min_length=1, max_length=5000)
    track_ids: list[str] = Field(min_length=1, description="Competing narrative tracks")
    event_ids: list[str] = Field(default_factory=list)
    discrepancy_time_s: float | None = None
    discrepancy_distance_m: float | None = Field(default=None, ge=0)
    severity: Severity
    resolution: str | None = Field(default=None, max_length=3000)
    evidence: list[Citation] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Forensic close-up / side-profile choreography
# ---------------------------------------------------------------------------


HullState = Literal["intact", "splitting", "broken", "collapsed", "ditched"]
StructureKind = Literal["ship", "aircraft", "bridge_channel"]


class CompartmentDef(StrictModel):
    """One compartment along a hull or span, measured bow-to-stern as a fraction."""

    id: str = Field(pattern=ID_PATTERN, max_length=100)
    name: str = Field(min_length=1, max_length=300)
    x_start_frac: float = Field(ge=0, le=1, description="0 = bow/nose, 1 = stern/tail")
    x_end_frac: float = Field(ge=0, le=1, description="0 = bow/nose, 1 = stern/tail")
    label: str = Field(min_length=1, max_length=300)

    @model_validator(mode="after")
    def _check_span(self) -> "CompartmentDef":
        if self.x_end_frac <= self.x_start_frac:
            raise ValueError(
                f"compartment {self.id!r} x_end_frac ({self.x_end_frac}) must be greater than x_start_frac ({self.x_start_frac})"
            )
        return self


class StructureProfile(StrictModel):
    """Physical dimensions and compartment layout of the structure being replayed."""

    kind: StructureKind
    length_m: float = Field(gt=0)
    beam_or_span_m: float = Field(gt=0)
    height_m: float = Field(gt=0)
    funnel_or_engine_count: int = Field(ge=0)
    hazard_label: str | None = Field(
        default=None,
        max_length=120,
        description="Short uppercase label for the primary hazard or impact target (e.g. 'ICEBERG', 'BIRD FLOCK', 'PIER 17')",
    )
    compartments: list[CompartmentDef] = Field(default_factory=list)


class ForensicKeyframe(StrictModel):
    """One close-up step of the physical sequence (impact, flooding, breakup, ...)."""

    event_id: str | None = Field(default=None, max_length=100)
    time: str = Field(min_length=1, max_length=100)
    time_seconds: float | None = None
    label: str = Field(min_length=1, max_length=300)
    close_x_m: float = Field(description="Close-up local x in meters (bow-to-stern frame)")
    close_y_m: float = Field(description="Close-up local y in meters (port-to-starboard frame)")
    heading_deg: Heading = 0.0
    pitch_deg: float = Field(default=0.0, description="+ = bow/nose UP, - = bow/nose DOWN")
    roll_deg: float = Field(default=0.0, description="+ = starboard list, - = port list")
    altitude_m: float = 0.0
    hazard_x_m: float | None = Field(default=None, description="Hazard or impact target local x in meters")
    hazard_y_m: float | None = None
    hazard_label: str | None = Field(default=None, max_length=120, description="Optional per-keyframe hazard label override")
    breach_start_frac: float | None = Field(default=None, ge=0, le=1)
    breach_end_frac: float | None = Field(default=None, ge=0, le=1)
    flooded_compartments: list[str] = Field(default_factory=list)
    flood_level_frac: float = Field(default=0.0, ge=0, le=1)
    lights_on: bool = True
    funnels_standing: int | None = Field(default=None, ge=0)
    hull_state: HullState = "intact"
    break_frac: float | None = Field(default=None, ge=0, le=1)
    stern_angle_deg: float | None = None
    alt_track_hull_state: HullState | None = None
    alt_track_label: str | None = Field(default=None, max_length=300)
    lifeboats_launched: int = Field(default=0, ge=0)
    bridge_span_collapsed: bool = False
    note: str | None = Field(default=None, max_length=2000)
    evidence: list[Citation] = Field(default_factory=list)

    @model_validator(mode="after")
    def _check_breach(self) -> "ForensicKeyframe":
        if (
            self.breach_start_frac is not None
            and self.breach_end_frac is not None
            and self.breach_end_frac < self.breach_start_frac
        ):
            raise ValueError("breach_end_frac must be greater than or equal to breach_start_frac")
        return self


class ForensicReplay(StrictModel):
    """A close-up, physics-accurate replay of the structure through the accident."""

    profile: StructureProfile
    close_bounds_m: float = Field(default=500.0, gt=0)
    keyframes: list[ForensicKeyframe] = Field(default_factory=list)


class SceneStats(StrictModel):
    landmark_count: int = Field(default=0, ge=0)
    entity_count: int = Field(default=0, ge=0)
    timeline_event_count: int = Field(default=0, ge=0)
    sightline_count: int = Field(default=0, ge=0)
    narrative_track_count: int = Field(default=0, ge=0)
    contradiction_count: int = Field(default=0, ge=0)
    citation_count: int = Field(default=0, ge=0)
    source_documents: int = Field(default=0, ge=0)
    source_tokens: int | None = Field(default=None, ge=0)


# ---------------------------------------------------------------------------
# Root
# ---------------------------------------------------------------------------


class SceneGraph(StrictModel):
    """A forensically reconstructable scene with competing narrative tracks."""

    schema_version: Literal["1.0"] = "1.0"
    case_meta: CaseMeta
    map_bounds: MapBounds
    landmarks: list[Landmark] = Field(default_factory=list)
    entities: list[Entity] = Field(min_length=1)
    timeline_events: list[TimelineEvent] = Field(min_length=1)
    narrative_tracks: list[NarrativeTrack] = Field(default_factory=list)
    contradictions: list[Contradiction] = Field(default_factory=list)
    forensic_replay: ForensicReplay | None = None
    stats: SceneStats = Field(default_factory=SceneStats)

    @model_validator(mode="after")
    def _check_integrity(self) -> "SceneGraph":
        collections = {
            "landmark": self.landmarks,
            "entity": self.entities,
            "event": self.timeline_events,
            "track": self.narrative_tracks,
            "contradiction": self.contradictions,
        }
        for label, items in collections.items():
            seen: set[str] = set()
            for item in items:
                if item.id in seen:
                    raise ValueError(f"duplicate {label} id: {item.id!r}")
                seen.add(item.id)

        entity_ids = {item.id for item in self.entities}
        landmark_ids = {item.id for item in self.landmarks}
        event_ids = {item.id for item in self.timeline_events}
        track_ids = {item.id for item in self.narrative_tracks}

        for event in self.timeline_events:
            if event.entity_id is not None and event.entity_id not in entity_ids:
                raise ValueError(f"event {event.id!r} references unknown entity {event.entity_id!r}")
            if event.landmark_id is not None and event.landmark_id not in landmark_ids:
                raise ValueError(f"event {event.id!r} references unknown landmark {event.landmark_id!r}")
            for sightline in event.sightlines:
                if sightline.target_entity_id is not None and sightline.target_entity_id not in entity_ids:
                    raise ValueError(
                        f"sightline in {event.id!r} references unknown entity {sightline.target_entity_id!r}"
                    )
                if sightline.target_landmark_id is not None and sightline.target_landmark_id not in landmark_ids:
                    raise ValueError(
                        f"sightline in {event.id!r} references unknown landmark {sightline.target_landmark_id!r}"
                    )
                if sightline.blocked_by is not None and sightline.blocked_by not in entity_ids | landmark_ids:
                    raise ValueError(
                        f"sightline in {event.id!r} references unknown blocker {sightline.blocked_by!r}"
                    )

        for track in self.narrative_tracks:
            if track.entity_id is not None and track.entity_id not in entity_ids:
                raise ValueError(f"track {track.id!r} references unknown entity {track.entity_id!r}")

        for contradiction in self.contradictions:
            for track_id in contradiction.track_ids:
                if track_id not in track_ids:
                    raise ValueError(
                        f"contradiction {contradiction.id!r} references unknown track {track_id!r}"
                    )
            for event_id in contradiction.event_ids:
                if event_id not in event_ids:
                    raise ValueError(
                        f"contradiction {contradiction.id!r} references unknown event {event_id!r}"
                    )

        bounds = self.map_bounds
        for landmark in self.landmarks:
            if not bounds.contains(landmark.x, landmark.y):
                raise ValueError(f"landmark {landmark.id!r} lies outside map_bounds")
        for entity in self.entities:
            if entity.initial_x is not None and entity.initial_y is not None:
                if not bounds.contains(entity.initial_x, entity.initial_y):
                    raise ValueError(f"entity {entity.id!r} initial position lies outside map_bounds")
        for event in self.timeline_events:
            if not bounds.contains(event.x, event.y):
                raise ValueError(f"event {event.id!r} lies outside map_bounds")
        for track in self.narrative_tracks:
            for index, waypoint in enumerate(track.waypoints):
                if not bounds.contains(waypoint.x, waypoint.y):
                    raise ValueError(
                        f"track {track.id!r} waypoint {index} lies outside map_bounds"
                    )

        if self.forensic_replay is not None:
            comp_ids: set[str] = set()
            for comp in self.forensic_replay.profile.compartments:
                if comp.id in comp_ids:
                    raise ValueError(f"duplicate forensic_replay compartment id: {comp.id!r}")
                comp_ids.add(comp.id)
            for idx, kf in enumerate(self.forensic_replay.keyframes):
                if kf.event_id is not None and kf.event_id not in event_ids:
                    raise ValueError(
                        f"forensic_replay keyframe {idx} references unknown event {kf.event_id!r}"
                    )
                for cid in kf.flooded_compartments:
                    if cid not in comp_ids:
                        raise ValueError(
                            f"forensic_replay keyframe {idx} references unknown compartment {cid!r}"
                        )
        return self

    # -- helpers ---------------------------------------------------------

    def iter_citations(self) -> Iterator[Citation]:
        for landmark in self.landmarks:
            yield from landmark.evidence
        for entity in self.entities:
            yield from entity.evidence
        for event in self.timeline_events:
            yield from event.evidence
            for sightline in event.sightlines:
                yield from sightline.evidence
        for track in self.narrative_tracks:
            yield from track.evidence
        for contradiction in self.contradictions:
            yield from contradiction.evidence
        if self.forensic_replay is not None:
            for keyframe in self.forensic_replay.keyframes:
                yield from keyframe.evidence

    def recompute_stats(self, source_tokens: int | None = None) -> "SceneGraph":
        citations = list(self.iter_citations())
        stats = SceneStats(
            landmark_count=len(self.landmarks),
            entity_count=len(self.entities),
            timeline_event_count=len(self.timeline_events),
            sightline_count=sum(len(event.sightlines) for event in self.timeline_events),
            narrative_track_count=len(self.narrative_tracks),
            contradiction_count=len(self.contradictions),
            citation_count=len(citations),
            source_documents=len({citation.doc_id for citation in citations}),
            source_tokens=source_tokens if source_tokens is not None else self.stats.source_tokens,
        )
        return self.model_copy(update={"stats": stats})


def scene_graph_json_schema() -> dict:
    return SceneGraph.model_json_schema()


__all__ = [
    "AccountType",
    "CaseMeta",
    "Citation",
    "CompartmentDef",
    "Contradiction",
    "Entity",
    "EntityKind",
    "EventKind",
    "ForensicKeyframe",
    "ForensicReplay",
    "HullState",
    "Landmark",
    "LandmarkKind",
    "MapBounds",
    "NarrativeTrack",
    "SceneGraph",
    "SceneStats",
    "Severity",
    "Sightline",
    "SourceKind",
    "StructureKind",
    "StructureProfile",
    "TimelineEvent",
    "TrackWaypoint",
    "scene_graph_json_schema",
]
