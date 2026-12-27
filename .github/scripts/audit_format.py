"""Shared layout for the dependency audit summaries."""

import os

MERGE_NOTE = "This check is optional: its result does not block merging."


def report_link(name):
    server, repository, run = (os.environ.get(f"GITHUB_{key}") for key in ("SERVER_URL", "REPOSITORY", "RUN_ID"))
    if not (server and repository and run):
        return f"`{name}` artifact"
    return f"[`{name}` artifact]({server}/{repository}/actions/runs/{run}#artifacts)"


def heading(layer, verdict, tool, scope):
    return [
        f"## {layer} dependency audit: {verdict}",
        "",
        f"{tool} · {scope} · Fails on High or Critical findings.",
        MERGE_NOTE,
        "",
    ]


def counts_table(counts):
    return [
        "| " + " | ".join(counts) + " |",
        "|" + " --- |" * len(counts),
        "| " + " | ".join(str(value) for value in counts.values()) + " |",
        "",
    ]
