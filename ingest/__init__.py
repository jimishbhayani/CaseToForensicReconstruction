"""Ingest pipeline for CaseToForensicReconstruction.

Modules
-------
common
    Anchored corpus formatting, tiktoken counting, chunking helpers.
titanic
    Scrape the Titanic inquiry witness days into a blinded corpus.
ntsb
    Strip NTSB reports down to factual information + appendices.
folder
    Generic ingester for a folder of text/Markdown/PDF/HTML files.
"""
