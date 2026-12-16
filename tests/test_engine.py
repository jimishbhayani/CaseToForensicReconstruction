"""Automated unit tests for the CaseToForensicReconstruction Python engine and ingest utilities.

Run with either:
    python3 -m unittest discover -s tests -v
    pytest -v
"""
from __future__ import annotations

import json
import py_compile
import tempfile
import unittest
from pathlib import Path

from engine import verify_citations
from ingest import ntsb_docket

try:
    import pydantic  # noqa: F401

    HAS_PYDANTIC = True
except ImportError:
    HAS_PYDANTIC = False

try:
    import requests  # noqa: F401

    HAS_REQUESTS = True
except ImportError:
    HAS_REQUESTS = False

REPO_ROOT = Path(__file__).resolve().parent.parent
EXAMPLES_DIR = REPO_ROOT / "examples"


SAMPLE_CORPUS = """\
=== DOC: witness_alpha.txt | LOC: lines 1-4 ===
Captain reported visibility clear with light breeze from the north.
At 01:15 the lookout sighted the submerged shoal dead ahead at 400 yards.
Hard to port was ordered immediately, but the starboard bow grazed the reef.
Engine room reported water rising rapidly in Compartment 1 and Compartment 2.

=== DOC: bridge_log.pdf | LOC: p. 12 ===
01:14:50 UTC - Course 270 deg true, speed 14.5 knots.
01:15:10 UTC - Rudder 35 deg port; bow swing observed.
"""


class SyntaxAndExamplesTest(unittest.TestCase):
    """Checks that work in any Python 3.11+ environment (stdlib only)."""

    def test_all_python_modules_compile(self) -> None:
        for folder in ("engine", "ingest"):
            for path in sorted((REPO_ROOT / folder).glob("*.py")):
                py_compile.compile(str(path), doraise=True)

    def test_shipped_examples_forensic_integrity(self) -> None:
        scene_files = sorted(EXAMPLES_DIR.glob("*.scene.json"))
        self.assertGreaterEqual(len(scene_files), 3)
        for path in scene_files:
            data = json.loads(path.read_text(encoding="utf-8"))
            event_ids = {ev["id"] for ev in data.get("timeline_events", [])}
            fr = data.get("forensic_replay")
            if not fr:
                continue
            comp_ids = set()
            for comp in fr["profile"]["compartments"]:
                self.assertGreater(
                    comp["x_end_frac"],
                    comp["x_start_frac"],
                    f"{path.name}: invalid compartment bounds for {comp['id']}",
                )
                self.assertNotIn(comp["id"], comp_ids, f"{path.name}: duplicate compartment {comp['id']}")
                comp_ids.add(comp["id"])
            for kf in fr.get("keyframes", []):
                ev_id = kf.get("event_id")
                if ev_id is not None:
                    self.assertIn(ev_id, event_ids, f"{path.name}: unknown keyframe event_id {ev_id}")
                for cid in kf.get("flooded_compartments") or []:
                    self.assertIn(cid, comp_ids, f"{path.name}: unknown flooded compartment {cid}")
                bs, be = kf.get("breach_start_frac"), kf.get("breach_end_frac")
                if bs is not None and be is not None:
                    self.assertGreaterEqual(be, bs, f"{path.name}: breach_end_frac < breach_start_frac")


class CitationVerifierTest(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        corpus_path = Path(self._tmp.name) / "corpus.txt"
        corpus_path.write_text(SAMPLE_CORPUS, encoding="utf-8")
        self.corpus = verify_citations.parse_corpus(corpus_path)

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def test_exact_match_and_doc_loc(self) -> None:
        res = verify_citations.verify_citation(
            "timeline_events[0].evidence[0]",
            {
                "doc_id": "witness_alpha.txt",
                "loc": "lines 1-4",
                "verbatim_quote": "At 01:15 the lookout sighted the submerged shoal dead ahead at 400 yards.",
            },
            self.corpus,
        )
        self.assertEqual(res.status, "verified_exact")
        self.assertTrue(res.exact)
        self.assertTrue(res.doc_ok)
        self.assertTrue(res.loc_ok)

    def test_normalized_quote_match(self) -> None:
        res = verify_citations.verify_citation(
            "timeline_events[1].evidence[0]",
            {
                "doc_id": "bridge_log.pdf",
                "loc": "p. 12",
                "verbatim_quote": "01:14:50 UTC \u2014 Course 270 deg   true, speed 14.5 knots.",
            },
            self.corpus,
        )
        self.assertEqual(res.status, "verified_normalized")
        self.assertFalse(res.exact)
        self.assertTrue(res.normalized)
        self.assertTrue(res.loc_ok)

    def test_loc_mismatch_reports_found_locs(self) -> None:
        res = verify_citations.verify_citation(
            "timeline_events[2].evidence[0]",
            {
                "doc_id": "witness_alpha.txt",
                "loc": "lines 90-120",
                "verbatim_quote": "Hard to port was ordered immediately, but the starboard bow grazed the reef.",
            },
            self.corpus,
        )
        self.assertEqual(res.status, "loc_mismatch")
        self.assertTrue(res.doc_ok)
        self.assertFalse(res.loc_ok)
        self.assertEqual(res.found_locs, ["lines 1-4"])

    def test_doc_mismatch_and_not_found(self) -> None:
        doc_miss = verify_citations.verify_citation(
            "entities[0].evidence[0]",
            {
                "doc_id": "wrong_doc.txt",
                "loc": "p. 1",
                "verbatim_quote": "01:15:10 UTC - Rudder 35 deg port; bow swing observed.",
            },
            self.corpus,
        )
        self.assertEqual(doc_miss.status, "doc_mismatch")
        self.assertFalse(doc_miss.doc_ok)

        not_found = verify_citations.verify_citation(
            "entities[1].evidence[0]",
            {
                "doc_id": "witness_alpha.txt",
                "loc": "lines 1-4",
                "verbatim_quote": "This sentence never appeared anywhere in the docket.",
            },
            self.corpus,
        )
        self.assertEqual(not_found.status, "not_found")


class NtsbDocketVdrTest(unittest.TestCase):
    def test_blinded_skip_terms(self) -> None:
        self.assertTrue(ntsb_docket.is_blinded_skip({"title": "Marine Investigation Report", "is_ntsb_report": False}))
        self.assertTrue(ntsb_docket.is_blinded_skip({"title": "Factual Group Report", "is_ntsb_report": True}))
        self.assertFalse(ntsb_docket.is_blinded_skip({"title": "ATC Transcript", "is_ntsb_report": False}))

    def test_summarize_vdr_csv_window_and_unbounded(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            csv_path = tmp_path / "vdr.csv"
            csv_path.write_text(
                "UTC Time,LAT,LON,COG,SOG,HDG,RPM,RUDDER\n"
                "2024-03-26 05:24:00,39.21,-76.52,140,8.1,141,50,0\n"
                "2024-03-26 05:25:00,39.20,-76.51,142,8.0,143,48,5\n"
                "2024-03-26 05:26:00,39.19,-76.50,145,7.8,146,0,20\n"
                "2024-03-26 05:27:00,39.18,-76.49,150,7.2,155,0,35\n",
                encoding="utf-8",
            )

            # Without explicit start/end bounds, all rows up to max_rows are included.
            out_all = tmp_path / "summary_all.txt"
            kept_all = ntsb_docket.summarize_vdr_csv(csv_path, out_all, max_rows=3)
            self.assertEqual(kept_all, 3)
            text_all = out_all.read_text(encoding="utf-8")
            self.assertIn("2024-03-26 05:24:00", text_all)
            self.assertNotIn("2024-03-26 05:27:00", text_all)

            # With explicit full datetime bounds, only the requested slice is kept.
            out_win = tmp_path / "summary_win.txt"
            kept_win = ntsb_docket.summarize_vdr_csv(
                csv_path,
                out_win,
                start_utc="2024-03-26 05:25:00",
                end_utc="2024-03-26 05:26:00",
            )
            self.assertEqual(kept_win, 2)
            text_win = out_win.read_text(encoding="utf-8")
            self.assertIn("2024-03-26 05:25:00", text_win)
            self.assertIn("2024-03-26 05:26:00", text_win)
            self.assertNotIn("2024-03-26 05:24:00", text_win)

            # With time-only HH:MM:SS bounds, the same slice is matched.
            out_hms = tmp_path / "summary_hms.txt"
            kept_hms = ntsb_docket.summarize_vdr_csv(
                csv_path,
                out_hms,
                start_utc="05:25:00",
                end_utc="05:26:00",
            )
            self.assertEqual(kept_hms, 2)

    def test_extract_fdr_csv_1hz_and_zip_summary(self) -> None:
        import zipfile

        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            csv_path = tmp_path / "FDR.csv"
            csv_path.write_text(
                "National Transportation Safety Board\n"
                "Investigation Number:,DCA09MA026\n"
                "DATA\n"
                "EST,Heading,Airspeed Ind,Altitude Press\n"
                "(sec),(deg),(kts),(ft)\n"
                ",NUMBER,NUMBER,NUMBER\n"
                "100.1,,,\n"
                "100.2,53.8,,\n"
                "100.9,,214.0,\n"
                "101.1,,,2812\n"
                "101.2,60.0,,\n",
                encoding="utf-8",
            )
            investigation, lines = ntsb_docket.extract_fdr_csv_1hz(csv_path)
            self.assertEqual(investigation, "DCA09MA026")
            self.assertEqual(len(lines), 2)
            self.assertEqual(lines[0], "00:01:40: Airspeed Ind=214.0, Heading=53.8")
            self.assertEqual(lines[1], "00:01:41: Altitude Press=2812, Heading=60.0")

            out_path = tmp_path / "099_FDR_10B_1Hz_telemetry.txt"
            count = ntsb_docket.summarize_fdr_csv_1hz(csv_path, out_path)
            self.assertEqual(count, 2)
            text = out_path.read_text(encoding="utf-8")
            self.assertTrue(text.startswith("NTSB DCA09MA026 FDR 10B Attachment 1"))
            self.assertIn("(00:01:40 to 00:01:41 EST)", text)

            # ZIP attachments are unpacked and distilled through the same path.
            zip_path = tmp_path / "fdr_attachment.zip"
            with zipfile.ZipFile(zip_path, "w") as archive:
                archive.write(csv_path, arcname="FDR.csv")
            csv_path.unlink()
            written = ntsb_docket.summarize_fdr_archives(tmp_path)
            self.assertIsNotNone(written)
            self.assertEqual(written.read_text(encoding="utf-8"), text)

    def test_fetch_house_hearing_from_local_html(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            html_path = tmp_path / "hearing.htm"
            html_path.write_text(
                "<html><body><h1>US AIRWAYS FLIGHT 1549 ACCIDENT</h1>"
                "<p>Subcommittee on Aviation</p><script>ignored()</script></body></html>",
                encoding="utf-8",
            )
            out_path = tmp_path / "140_House_Aviation_Hearing.txt"
            ntsb_docket.fetch_house_hearing(
                "CHRG-111hhrg47866", out_path, html_path=html_path
            )
            text = out_path.read_text(encoding="utf-8")
            self.assertIn("US AIRWAYS FLIGHT 1549 ACCIDENT", text)
            self.assertIn("Subcommittee on Aviation", text)
            self.assertNotIn("ignored()", text)

            # GPO hearings are <pre> transcripts: keep the title and verbatim
            # lines, trim trailing spaces and drop blank lines.
            pre_path = tmp_path / "gpo.htm"
            pre_path.write_text(
                "<html><title> - TEST HEARING</title><body><pre>\n"
                "line one   \n\nline two\n</pre></body></html>",
                encoding="utf-8",
            )
            ntsb_docket.fetch_house_hearing("CHRG-TEST", out_path, html_path=pre_path)
            self.assertEqual(out_path.read_text(encoding="utf-8"), " - TEST HEARING\nline one\nline two\n")


    def test_docket_supplement_defaults(self) -> None:
        self.assertTrue(ntsb_docket.DOCKETS["flight1549"]["summarize_fdr"])
        self.assertEqual(
            ntsb_docket.DOCKETS["flight1549"]["house_hearings"][0][0],
            "CHRG-111hhrg47866",
        )
        self.assertEqual(
            ntsb_docket.DOCKETS["keybridge"]["vdr_summary"]["out_name"],
            "151_VDR_0122_0131_summary.txt",
        )


@unittest.skipUnless(HAS_PYDANTIC, "pydantic not installed in this Python environment")
class SchemaAndCompilerTest(unittest.TestCase):
    def _minimal_scene(self, forensic_replay: dict | None = None) -> dict:
        citation = {
            "doc_id": "witness_alpha.txt",
            "loc": "lines 1-4",
            "verbatim_quote": "At 01:15 the lookout sighted the submerged shoal dead ahead at 400 yards.",
        }
        return {
            "schema_version": "1.0",
            "case_meta": {
                "case_id": "test_case",
                "title": "Test Rail Derailment",
                "source_corpus": "test.txt",
            },
            "map_bounds": {
                "min_x": -100.0,
                "max_x": 100.0,
                "min_y": -100.0,
                "max_y": 100.0,
                "origin_description": "Switch 4 at station throat",
            },
            "landmarks": [
                {
                    "id": "sw4",
                    "name": "Switch 4",
                    "kind": "other",
                    "x": 0.0,
                    "y": 0.0,
                    "evidence": [citation],
                }
            ],
            "entities": [
                {
                    "id": "train1",
                    "name": "Express 42",
                    "kind": "vehicle",
                    "evidence": [citation],
                }
            ],
            "timeline_events": [
                {
                    "id": "ev1",
                    "time": "01:15:00",
                    "time_seconds": 0.0,
                    "kind": "other",
                    "entity_id": "train1",
                    "x": 0.0,
                    "y": 0.0,
                    "heading_deg": 270.0,
                    "evidence": [citation],
                }
            ],
            "narrative_tracks": [
                {
                    "id": "trk1",
                    "label": "Event Recorder",
                    "account_type": "telemetry",
                    "source_name": "EDR",
                    "entity_id": "train1",
                    "confidence": 0.9,
                    "waypoints": [
                        {
                            "time": "01:15:00",
                            "time_seconds": 0.0,
                            "x": 0.0,
                            "y": 0.0,
                            "heading_deg": 270.0,
                        }
                    ],
                    "evidence": [citation],
                }
            ],
            "contradictions": [],
            "forensic_replay": forensic_replay,
        }

    def test_shipped_examples_validate_against_schema(self) -> None:
        from engine.schema import SceneGraph

        for path in sorted(EXAMPLES_DIR.glob("*.scene.json")):
            raw = json.loads(path.read_text(encoding="utf-8"))
            sg = SceneGraph.model_validate(raw)
            self.assertEqual(sg.schema_version, "1.0")

    def test_non_marine_case_accepts_null_forensic_replay(self) -> None:
        from engine.schema import SceneGraph

        sg = SceneGraph.model_validate(self._minimal_scene(forensic_replay=None))
        self.assertIsNone(sg.forensic_replay)

    def test_forensic_replay_validators_reject_bad_references(self) -> None:
        from pydantic import ValidationError
        from engine.schema import SceneGraph

        bad_comp = {
            "profile": {
                "kind": "ship",
                "length_m": 100.0,
                "beam_or_span_m": 20.0,
                "height_m": 15.0,
                "funnel_or_engine_count": 1,
                "hazard_label": "REEF",
                "compartments": [
                    {"id": "c1", "name": "Bow", "x_start_frac": 0.5, "x_end_frac": 0.2, "label": "bad"}
                ],
            },
            "keyframes": [],
        }
        with self.assertRaises(ValidationError):
            SceneGraph.model_validate(self._minimal_scene(forensic_replay=bad_comp))

        bad_flood = {
            "profile": {
                "kind": "ship",
                "length_m": 100.0,
                "beam_or_span_m": 20.0,
                "height_m": 15.0,
                "funnel_or_engine_count": 1,
                "hazard_label": "REEF",
                "compartments": [
                    {"id": "c1", "name": "Bow", "x_start_frac": 0.0, "x_end_frac": 0.5, "label": "ok"}
                ],
            },
            "keyframes": [
                {
                    "event_id": "ev1",
                    "time": "01:15",
                    "label": "Impact",
                    "close_x_m": 0.0,
                    "close_y_m": 0.0,
                    "flooded_compartments": ["nonexistent_comp"],
                }
            ],
        }
        with self.assertRaises(ValidationError):
            SceneGraph.model_validate(self._minimal_scene(forensic_replay=bad_flood))

    def test_strip_stray_keys(self) -> None:
        from engine.compile_scene import strip_stray_keys

        payload = self._minimal_scene()
        payload["case_meta"]["case_title"] = "Duplicate title"
        payload["contradictions"] = [{"id": "c1", "content_placeholder": None}]
        strip_stray_keys(payload)
        self.assertNotIn("case_title", payload["case_meta"])
        self.assertNotIn("content_placeholder", payload["contradictions"][0])

    def test_normalize_forensic_replay_and_reconcile_locs(self) -> None:
        from engine.compile_scene import normalize_forensic_replay, reconcile_citation_locs

        data = self._minimal_scene(
            forensic_replay={
                "profile": {
                    "kind": "ship",
                    "length_m": 100.0,
                    "beam_or_span_m": 20.0,
                    "height_m": 15.0,
                    "funnel_or_engine_count": 1,
                    "compartments": [
                        {"id": "c1", "name": "Bow", "x_start_frac": 0.4, "x_end_frac": 0.1, "label": "swapped"}
                    ],
                },
                "keyframes": [
                    {
                        "event_id": "ev1",
                        "time": "01:20",
                        "time_seconds": 300.0,
                        "label": "Later keyframe emitted first",
                        "close_x_m": 10.0,
                        "close_y_m": 0.0,
                    },
                    {
                        "event_id": "missing_ev",
                        "time": "01:15",
                        "time_seconds": 0.0,
                        "label": "Impact",
                        "close_x_m": 0.0,
                        "close_y_m": 0.0,
                        "breach_start_frac": 0.4,
                        "breach_end_frac": 0.2,
                        "flooded_compartments": ["c1", "bogus"],
                    },
                ],
            }
        )
        normalize_forensic_replay(data)
        comp = data["forensic_replay"]["profile"]["compartments"][0]
        self.assertLess(comp["x_start_frac"], comp["x_end_frac"])
        self.assertEqual([kf["time"] for kf in data["forensic_replay"]["keyframes"]], ["01:15", "01:20"])
        kf = data["forensic_replay"]["keyframes"][0]
        self.assertIsNone(kf["event_id"])
        self.assertEqual(kf["flooded_compartments"], ["c1"])
        self.assertLessEqual(kf["breach_start_frac"], kf["breach_end_frac"])

        # Reconcile an off-by-window loc against a corpus file.
        data["timeline_events"][0]["evidence"][0]["loc"] = "lines 999-1020"
        with tempfile.TemporaryDirectory() as tmp:
            corpus_path = Path(tmp) / "corpus.txt"
            corpus_path.write_text(SAMPLE_CORPUS, encoding="utf-8")
            updated = reconcile_citation_locs(data, corpus_path)
            self.assertEqual(updated, 1)
            self.assertEqual(data["timeline_events"][0]["evidence"][0]["loc"], "lines 1-4")


@unittest.skipUnless(HAS_PYDANTIC and HAS_REQUESTS, "pydantic/requests not installed")
class SnapScoreTest(unittest.TestCase):
    def test_questions_and_cited_excerpts(self) -> None:
        from engine.schema import SceneGraph
        from engine import snap_score

        self.assertIn("spatial_temporal_rigor", snap_score.QUESTIONS)
        raw = json.loads((EXAMPLES_DIR / "titanic.scene.json").read_text(encoding="utf-8"))
        sg = SceneGraph.model_validate(raw)
        with tempfile.TemporaryDirectory() as tmp:
            corpus_path = Path(tmp) / "corpus.txt"
            corpus_path.write_text(SAMPLE_CORPUS, encoding="utf-8")
            # Even if doc_ids don't overlap, helper returns a bounded string gracefully.
            excerpts = snap_score.extract_cited_corpus_excerpts(sg, corpus_path, max_chars=500)
            self.assertLessEqual(len(excerpts), 500)


if __name__ == "__main__":
    unittest.main()
