"""Summarize a pnpm audit from its JSON report and the outcome of the step that enforces the threshold."""

import json
import sys
from pathlib import Path

from audit_format import counts_table, heading, report_link

LEVELS = ["critical", "high", "moderate", "low", "info"]


def read_report(path):
    """Return (severity counts, audited dependencies), or None if the analysis did not complete."""
    try:
        metadata = json.loads(path.read_text(encoding="utf-8"))["metadata"]
        counts = {level.capitalize(): metadata["vulnerabilities"][level] for level in LEVELS}
        total = metadata["totalDependencies"]
    except (OSError, ValueError, KeyError, TypeError):
        return None
    if not total or not all(isinstance(value, int) for value in [total, *counts.values()]):
        return None
    return counts, total


def summarize(report, outcome):
    if outcome not in ("success", "failure"):
        verdict, scope = "⚪ Not completed", "`apps/frontend` dependencies"
        body = ["The audit did not run. See the job log."]
    elif report is None:
        scope = "`apps/frontend` dependencies"
        if outcome == "success":
            verdict = "✅ Passed"
            body = ["No High or Critical finding. Counts by severity are unavailable.", ""]
        else:
            verdict = "⚪ Analysis unavailable"
            body = ["The audit could not be confirmed, so no count is shown. See the job log.", ""]
    else:
        counts, total = report
        scope = f"{total} `apps/frontend` dependencies"
        blocking = counts["Critical"] + counts["High"]
        verdict = "✅ Passed" if outcome == "success" else "❌ Failed"
        body = counts_table(counts)
        if (outcome == "failure") != (blocking > 0):
            body += ["The threshold check and this report disagree. See the job log.", ""]
    if outcome in ("success", "failure"):
        body += [f"Report: {report_link('pnpm-audit-report')}."]
    return "\n".join(heading("Frontend", verdict, "pnpm audit", scope) + body)


if __name__ == "__main__":
    print(summarize(read_report(Path(sys.argv[1])), sys.argv[2]))
