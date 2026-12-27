"""Summarize one finding per OSV advisory group and affected package."""

import json
import sys
from collections import Counter
from pathlib import Path

from audit_format import counts_table, heading, report_link


def severity(value):
    if value in (None, ""):
        return "Unknown"
    score = float(value)
    if not 0 <= score <= 10:
        raise ValueError("Invalid CVSS score")
    if score >= 9:
        return "Critical"
    if score >= 7:
        return "High"
    if score >= 4:
        return "Medium"
    return "Low" if score else "None"


def summarize(report):
    packages = [entry for result in report["results"] for entry in result["packages"]]
    if not packages:
        raise ValueError("Empty OSV report")

    counts = Counter()
    for package in packages:
        groups = package.get("groups", [])
        advisories = {item["id"] for item in package.get("vulnerabilities", [])}
        grouped = {item for group in groups for item in group["ids"]}
        if grouped != advisories:
            raise ValueError("Incomplete OSV advisory groups")
        counts.update(severity(group.get("max_severity")) for group in groups)

    levels = ["Critical", "High", "Medium", "Low", "None", "Unknown"]
    blocked = counts["Critical"] + counts["High"] > 0
    verdict = "❌ Failed" if blocked else "✅ Passed"
    lines = heading("Backend", verdict, "OSV-Scanner", f"{len(packages)} runtime packages")
    lines += counts_table({level: counts[level] for level in levels})
    lines.append("Findings are counted per affected package.")
    if counts["Unknown"]:
        lines.append("Review unscored findings manually.")
    lines += ["", f"Report: {report_link('backend-dependency-audit')}."]
    return "\n".join(lines), int(blocked)


def unavailable():
    lines = heading("Backend", "⚪ Analysis unavailable", "OSV-Scanner", "Runtime packages")
    return "\n".join([*lines, "Setup, scanning or report validation failed, so no count is shown. See the job log."])


def main(path, scan_outcome):
    if scan_outcome != "success":
        print(unavailable())
        return 2
    try:
        summary, status = summarize(json.loads(path.read_text(encoding="utf-8")))
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
        print(unavailable())
        print(error, file=sys.stderr)
        return 2
    print(summary)
    return status


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1]), sys.argv[2]))
