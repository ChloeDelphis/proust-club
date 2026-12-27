"""Shared layout for the dependency audit summaries."""

import os

PASSED = "✅ Passed"
MERGE_NOTE = "This check is optional: its result does not block merging."


def heading(layer, verdict, tool, scope):
    upload = os.environ.get("UPLOAD_OUTCOME")
    url = os.environ.get("REPORT_URL")
    if upload == "failure":
        publication = "Report upload failed. See the job log."
        if verdict == PASSED:
            verdict = "❌ Report upload failed"
            publication = "The analysis passed, but the report upload failed. See the job log."
    elif upload == "success" and url:
        publication = f"[Download audit report]({url})"
    else:
        publication = "No report link available."
    return [
        f"## {layer} dependency audit: {verdict}",
        "",
        f"{tool} · {scope} · Fails on High or Critical findings.",
        MERGE_NOTE,
        "",
        publication,
        "",
    ]


def counts_table(counts):
    return [
        "| " + " | ".join(counts) + " |",
        "|" + " --- |" * len(counts),
        "| " + " | ".join(str(value) for value in counts.values()) + " |",
        "",
    ]
