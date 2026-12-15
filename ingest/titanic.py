"""Scrape the Titanic inquiry witness-day records into a blinded corpus.

Included
--------
* British Wreck Commissioner's Inquiry: ``BOTInq/BOTInqNNHeader.php`` day
  transcripts, following their "Continued >" pages.
* United States Senate Inquiry: ``USInq/AmInqNNheader.php`` day openings plus
  every witness testimony page linked from that day, following their
  "Continued >" pages as well.

Excluded
--------
Final reports and rulings (``BOTReport/``, ``USReport/``), witness indexes,
expenses, the index of minutes, navigation/footer boilerplate, and the
Limitation of Liability hearings.  This keeps a reconstruction run blind to the
inquiry's conclusions.

Raw HTML is cached under ``data/raw/titanic/`` so re-runs are offline and
deterministic.
"""
from __future__ import annotations

import argparse
import re
import sys
import time
from pathlib import Path
from urllib.parse import urljoin, urlparse

import requests
from bs4 import BeautifulSoup

from .common import (
    DEFAULT_MAX_TOKENS,
    build_manifest,
    count_tokens,
    html_to_text,
    ingest_text,
    write_corpus,
    write_json,
)

BASE_URL = "https://www.titanicinquiry.org"
CACHE_DIR = Path("data/raw/titanic")
OUT_PATH = Path("data/blinded/titanic.txt")
MANIFEST_PATH = Path("data/blinded/titanic_manifest.json")
USER_AGENT = (
    "Mozilla/5.0 (compatible; CaseToForensicReconstruction/1.0; "
    "+https://example.invalid/research) requests"
)

# Anything matching these is never crawled, even if linked.
EXCLUDE_HREF_PATTERNS = (
    "BOTReport",
    "USReport",
    "Indx",
    "header",
    "retexp",
    "/IOM/",
    "lol/",
    "Lusitania",
)


def _cache_name(url: str) -> str:
    path = urlparse(url).path.strip("/").replace("/", "__")
    if not path:
        path = "index"
    return path + ".html"


def fetch(
    session: requests.Session,
    url: str,
    cache_dir: Path,
    *,
    refresh: bool = False,
    timeout: float = 30.0,
    retries: int = 3,
    delay: float = 0.2,
) -> str | None:
    """Fetch a page (or read it from the local cache) and return HTML text."""
    cache_path = cache_dir / _cache_name(url)
    if cache_path.exists() and not refresh:
        return cache_path.read_bytes().decode("latin-1")

    last_error: Exception | None = None
    for attempt in range(1, retries + 1):
        try:
            response = session.get(url, timeout=timeout)
            if response.status_code == 404:
                print(f"  [404] {url}", file=sys.stderr)
                return None
            response.raise_for_status()
            cache_path.parent.mkdir(parents=True, exist_ok=True)
            cache_path.write_bytes(response.content)
            time.sleep(delay)
            return response.content.decode("latin-1")
        except Exception as exc:  # network hiccups: retry with backoff
            last_error = exc
            if attempt < retries:
                time.sleep(delay * (2**attempt))
    print(f"  [error] {url}: {last_error}", file=sys.stderr)
    return None


def _main_root(html: str):
    soup = BeautifulSoup(html, "html.parser")
    return soup, soup.select_one("#inner") or soup.body or soup


def continued_links(html: str) -> list[str]:
    _, root = _main_root(html)
    links: list[str] = []
    for anchor in root.find_all("a", href=True):
        if "continued" in anchor.get_text(" ", strip=True).lower():
            links.append(urljoin(BASE_URL + "/", anchor["href"]))
    return links


def witness_links(html: str, inquiry: str, day: int) -> list[str]:
    """Witness-record links for one inquiry day, in page order."""
    _, root = _main_root(html)
    if inquiry.upper() == "BOT":
        folder, prefix = "/BOTInq/", "BOTInq"
    else:
        folder, prefix = "/USInq/", "AmInq"
    pattern = re.compile(
        rf"^{re.escape(folder)}{prefix}(\d{{2}})([A-Za-z][A-Za-z0-9_-]*)\.php$",
        re.IGNORECASE,
    )
    links: list[str] = []
    seen: set[str] = set()
    for anchor in root.find_all("a", href=True):
        href = urljoin(BASE_URL + "/", anchor["href"])
        match = pattern.search(urlparse(href).path)
        if not match or int(match.group(1)) != day:
            continue
        suffix = match.group(2).lower()
        if suffix.startswith("header") or suffix.startswith("indx") or suffix.startswith("retexp"):
            continue
        if href in seen:
            continue
        if any(p.lower() in href.lower() for p in EXCLUDE_HREF_PATTERNS):
            continue
        seen.add(href)
        links.append(href)
    return links


def collect_chain(
    session: requests.Session,
    start_url: str,
    cache_dir: Path,
    *,
    refresh: bool,
    timeout: float,
    delay: float,
) -> list[dict]:
    """Fetch a page and every page reachable through its "Continued" links."""
    pages: list[dict] = []
    visited: set[str] = set()
    pending = [start_url]
    while pending:
        url = pending.pop(0)
        if url in visited:
            continue
        visited.add(url)
        html = fetch(session, url, cache_dir, refresh=refresh, timeout=timeout, delay=delay)
        if html is None or "This Page Does Not Exist" in html:
            continue
        text = html_to_text(html)
        if not text.strip():
            continue
        soup = BeautifulSoup(html, "html.parser")
        title = soup.title.get_text(" ", strip=True) if soup.title else ""
        pages.append({"url": url, "html": html, "text": text, "title": title})
        pending.extend(continued_links(html))
    return pages


def _join_pages(pages: list[dict]) -> str:
    return "\n\n".join(page["text"] for page in pages).strip()


def _witness_title(pages: list[dict], fallback: str) -> str:
    if pages:
        title = pages[0]["title"]
        if "|" in title:
            return title.split("|")[-1].strip()
        if title:
            return title
    return fallback


def parse_days(spec: str | None, maximum: int) -> list[int]:
    if not spec:
        return list(range(1, maximum + 1))
    days: set[int] = set()
    for part in spec.split(","):
        part = part.strip()
        if not part:
            continue
        if "-" in part:
            start, end = part.split("-", 1)
            days.update(range(int(start), int(end) + 1))
        else:
            days.add(int(part))
    return sorted(d for d in days if 1 <= d <= maximum)


def build_corpus(args: argparse.Namespace) -> tuple[list, dict]:
    cache_dir = Path(args.cache_dir)
    session = requests.Session()
    session.headers.update({"User-Agent": USER_AGENT})
    docs = []
    skipped: list[dict] = []
    seen_witness: set[str] = set()

    def add_witness_docs(links: list[str], inquiry: str, day: int) -> None:
        for link in links:
            if link in seen_witness:
                continue
            seen_witness.add(link)
            stem = Path(urlparse(link).path).stem  # e.g. BOTInq02Jewell01 / AmInq02Cottam01
            prefix = f"{'BOTInq' if inquiry == 'BOT' else 'AmInq'}{day:02d}"
            suffix = stem[len(prefix):] if stem.lower().startswith(prefix.lower()) else stem
            doc_id = f"{inquiry}-D{day:02d}-{suffix}"
            existing = {doc.doc_id for doc in docs}
            counter = 2
            base_id = doc_id
            while doc_id in existing:
                doc_id = f"{base_id}-{counter}"
                counter += 1
            print(f"  [{inquiry}] witness {suffix}: {link}", file=sys.stderr)
            pages = collect_chain(
                session, link, cache_dir,
                refresh=args.refresh, timeout=args.timeout, delay=args.delay,
            )
            if not pages:
                skipped.append({"inquiry": inquiry, "day": day, "url": link, "reason": "no content"})
                continue
            docs.append(
                ingest_text(
                    doc_id,
                    _witness_title(pages, f"{inquiry} inquiry day {day} - {suffix}"),
                    _join_pages(pages),
                    max_tokens=args.max_tokens,
                    meta={
                        "inquiry": inquiry,
                        "day": day,
                        "kind": "witness_record",
                        "source_url": link,
                        "source_pages": [p["url"] for p in pages],
                        "loc_unit": "line",
                    },
                )
            )

    if not args.no_bot:
        for day in parse_days(args.bot_days, 36):
            url = f"{BASE_URL}/BOTInq/BOTInq{day:02d}Header.php"
            print(f"[BOT] day {day:02d}: {url}", file=sys.stderr)
            pages = collect_chain(
                session, url, cache_dir,
                refresh=args.refresh, timeout=args.timeout, delay=args.delay,
            )
            if not pages:
                skipped.append({"inquiry": "BOT", "day": day, "url": url, "reason": "no content"})
                continue
            docs.append(
                ingest_text(
                    f"BOT-D{day:02d}",
                    f"British Wreck Commissioner's Inquiry - Day {day} (proceedings)",
                    _join_pages(pages),
                    max_tokens=args.max_tokens,
                    meta={
                        "inquiry": "BOT",
                        "day": day,
                        "kind": "witness_day",
                        "source_url": url,
                        "source_pages": [p["url"] for p in pages],
                        "loc_unit": "line",
                    },
                )
            )
            links: list[str] = []
            for page in pages:
                for link in witness_links(page["html"], "BOT", day):
                    if link not in links:
                        links.append(link)
            if not args.no_witness_records:
                add_witness_docs(links, "BOT", day)

    if not args.no_us:
        for day in parse_days(args.us_days, 18):
            url = f"{BASE_URL}/USInq/AmInq{day:02d}header.php"
            print(f"[US] day {day:02d}: {url}", file=sys.stderr)
            day_pages = collect_chain(
                session, url, cache_dir,
                refresh=args.refresh, timeout=args.timeout, delay=args.delay,
            )
            if not day_pages:
                skipped.append({"inquiry": "US", "day": day, "url": url, "reason": "no content"})
                continue
            docs.append(
                ingest_text(
                    f"US-D{day:02d}",
                    f"United States Senate Inquiry - Day {day} (opening proceedings)",
                    _join_pages(day_pages),
                    max_tokens=args.max_tokens,
                    meta={
                        "inquiry": "US",
                        "day": day,
                        "kind": "witness_day_opening",
                        "source_url": url,
                        "source_pages": [p["url"] for p in day_pages],
                        "loc_unit": "line",
                    },
                )
            )
            links = []
            for page in day_pages:
                for link in witness_links(page["html"], "US", day):
                    if link not in links:
                        links.append(link)
            if not args.no_witness_records:
                add_witness_docs(links, "US", day)

    policy = {
        "include": [
            "BOTInq witness-day proceedings (BOTInq01Header..BOTInq36Header) and their 'Continued' pages",
            "witness testimony/statement pages linked from each BOTInq and USInq day, with 'Continued' pages",
            "USInq witness-day openings",
            "verbatim main-content HTML text only",
        ],
        "exclude": [
            "final reports and rulings (BOTReport/, USReport/)",
            "witness indexes (BOTIndx*, AmInq*Indx*)",
            "expenses and index of minutes",
            "navigation, sidebars, scripts, footers",
            "Limitation of Liability hearings",
        ],
        "blinding": (
            "Only contemporaneous witness-day records are included; no final report, "
            "ruling, analysis or conclusions pages."
        ),
        "html_selector": "#inner",
        "loc_unit": "line range within each document",
    }
    manifest = build_manifest(
        "titanic",
        docs,
        source=BASE_URL,
        policy=policy,
        extra={"skipped": skipped, "documents_failed": len(skipped)},
    )
    return docs, manifest


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out", default=str(OUT_PATH), help="blinded corpus output")
    parser.add_argument("--manifest", default=str(MANIFEST_PATH), help="manifest output")
    parser.add_argument("--cache-dir", default=str(CACHE_DIR), help="raw HTML cache")
    parser.add_argument("--bot-days", default=None, help="e.g. 1-36 or 2,5,9")
    parser.add_argument("--us-days", default=None, help="e.g. 1-18")
    parser.add_argument("--no-bot", action="store_true", help="skip the British inquiry")
    parser.add_argument("--no-us", action="store_true", help="skip the US Senate inquiry")
    parser.add_argument("--no-witness-records", action="store_true",
                        help="only day proceedings/opening pages, skip linked witness testimony")
    parser.add_argument("--refresh", action="store_true", help="ignore the HTML cache")
    parser.add_argument("--max-tokens", type=int, default=DEFAULT_MAX_TOKENS, help="tokens per anchored chunk")
    parser.add_argument("--timeout", type=float, default=30.0)
    parser.add_argument("--delay", type=float, default=0.2, help="seconds between network requests")
    args = parser.parse_args(argv)

    docs, manifest = build_corpus(args)
    if not docs:
        print("No documents collected.", file=sys.stderr)
        return 1

    text = write_corpus(args.out, docs)
    write_json(args.manifest, manifest)

    total_tokens = count_tokens(text)
    print(
        f"Wrote {len(docs)} documents, {manifest['totals']['chunks']} chunks, "
        f"{manifest['totals']['tokens']} content tokens ({total_tokens} with anchors) "
        f"to {args.out}",
        file=sys.stderr,
    )
    print(f"Manifest: {args.manifest}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
