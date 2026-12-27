"""Summarize one finding per OSV advisory group and affected package."""

import json
import sys
from collections import Counter
from pathlib import Path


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
    lines = [
        "### Backend dependency audit",
        f"Scanned {len(packages)} packages. Findings are counted per affected package.",
        "",
        "| " + " | ".join(levels) + " |",
        "|" + "---|" * len(levels),
        "| " + " | ".join(str(counts[level]) for level in levels) + " |",
        "",
        "See the backend-dependency-audit artifact for the CycloneDX inventory and OSV report.",
    ]
    if counts["Unknown"]:
        lines.append("Review unscored findings manually.")
    blocked = counts["Critical"] + counts["High"] > 0
    return "\n".join(lines), int(blocked)


def main(path):
    try:
        summary, status = summarize(json.loads(path.read_text(encoding="utf-8")))
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
        print("### Backend audit incomplete\nOSV report missing or invalid. See the job log.")
        print(error, file=sys.stderr)
        return 2
    print(summary)
    return status


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1])))
