"""Scene reconstruction engine for CaseToForensicReconstruction.

Modules
-------
schema
    Strict Pydantic v2 SceneGraph schema.
compile_scene
    Single-pass SceneGraph compilation with SubQ Savant.
snap_score
    Optional SNAP quality scoring of a compiled scene.
verify_citations
    Deterministic citation verification against the blinded corpus.
"""
