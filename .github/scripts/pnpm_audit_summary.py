"""Summarize a pnpm audit from its JSON report and the outcome of the step that enforces the threshold."""

import json
import sys
from collections import Counter
from pathlib import Path

from audit_format import counts_table, heading, report_link

LEVELS = ["critical", "high", "moderate", "low", "info"]


def read_report(path):
    """Return (advisories, audited dependencies), or None if the analysis did not complete."""
    try:
        report = json.loads(path.read_text(encoding="utf-8"))
        # metadata.vulnerabilities also counts ignored advisories, unlike this list.
        advisories = [
            (item["severity"], item["module_name"], item["github_advisory_id"])
            for item in report["advisories"].values()
        ]
        total = report["metadata"]["totalDependencies"]
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return None
    if not isinstance(total, int) or total <= 0 or any(item[0] not in LEVELS for item in advisories):
        return None
    return sorted(advisories, key=lambda item: (LEVELS.index(item[0]), *item[1:])), total


def advisories_table(advisories):
    if not advisories:
        return []
    rows = [
        f"| {severity.capitalize()} | `{package}` | [{advisory}](https://github.com/advisories/{advisory}) |"
        for severity, package, advisory in advisories
    ]
    return ["| Severity | Package | Advisory |", "| --- | --- | --- |", *rows, ""]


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
        advisories, total = report
        severities = Counter(severity for severity, _, _ in advisories)
        counts = {level.capitalize(): severities[level] for level in LEVELS}
        scope = f"{total} `apps/frontend` dependencies"
        blocking = counts["Critical"] + counts["High"]
        if (outcome == "failure") != (blocking > 0):
            verdict, scope = "⚪ Analysis inconclusive", "`apps/frontend` dependencies"
            body = ["The threshold check and JSON report disagree. See the job log.", ""]
        else:
            verdict = "✅ Passed" if outcome == "success" else "❌ Failed"
            body = counts_table(counts) + advisories_table(advisories)
    if outcome in ("success", "failure"):
        body += [f"Report: {report_link('pnpm-audit-report')}."]
    return "\n".join(heading("Frontend", verdict, "pnpm audit", scope) + body)


if __name__ == "__main__":
    print(summarize(read_report(Path(sys.argv[1])), sys.argv[2]))
