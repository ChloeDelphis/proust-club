"""Summarize a Quality job from its step outcomes and reports, without ever changing its result."""

import argparse
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

PASSED = "✅ Passed"
FAILED = "❌ Failed"
CANCELLED = "⚪ Cancelled"
NOT_RUN = "⚪ Not run"
NOT_COMPLETED = "⚪ Not completed"
UNAVAILABLE = "⚪ Unavailable"

STEP_RESULTS = {"success": PASSED, "failure": FAILED, "cancelled": CANCELLED}
VERDICTS = {"success": PASSED, "failure": FAILED, "cancelled": CANCELLED}


def read_tests(path):
    """Return (run, failed, skipped) from a JUnit file or directory, or None without usable results."""
    files = sorted(path.glob("*.xml")) if path.is_dir() else [path]
    total = failed = skipped = 0
    try:
        for file in files:
            root = ET.parse(file).getroot()
            for suite in [root] if root.tag == "testsuite" else root.findall("testsuite"):
                total += int(suite.get("tests"))
                failed += int(suite.get("failures", 0)) + int(suite.get("errors", 0))
                skipped += int(suite.get("skipped", 0))
    except (OSError, ET.ParseError, TypeError, ValueError):
        return None
    return (total - skipped, failed, skipped) if total else None


def read_coverage(path):
    """Return (covered, total) lines from a JaCoCo XML or Vitest JSON report, or None."""
    try:
        if path.suffix == ".xml":
            counters = ET.parse(path).getroot().findall("counter")
            line = next(item for item in counters if item.get("type") == "LINE")
            covered = int(line.get("covered"))
            total = covered + int(line.get("missed"))
        else:
            lines = json.loads(path.read_text(encoding="utf-8"))["total"]["lines"]
            covered, total = lines["covered"], lines["total"]
        return (covered, total) if 0 <= covered <= total and total > 0 else None
    except (OSError, ET.ParseError, StopIteration, ValueError, KeyError, TypeError):
        return None


def coverage_row(coverage, threshold):
    if coverage is None:
        return UNAVAILABLE, f"No usable report. Minimum {threshold}%"
    covered, total = coverage
    # Compare raw counts and round down, so 89.996% is neither accepted nor displayed as 90%.
    percent = covered * 10000 // total / 100
    result = PASSED if covered * 100 >= threshold * total else FAILED
    return result, f"{percent:.2f}% of lines ({covered}/{total}). Minimum {threshold}%"


def tests_details(tests):
    if tests is None:
        return "No usable report"
    run, failed, skipped = tests
    return f"{run} run, {failed} failed, {skipped} skipped"


def frontend_rows(args, tests, coverage):
    coverage_result = coverage_row(coverage, args.threshold)
    result = STEP_RESULTS.get(args.tests, NOT_RUN)
    details = tests_details(tests)
    if result == NOT_RUN:
        details, coverage_result = "", (NOT_RUN, f"Minimum {args.threshold}%")
    elif result == CANCELLED:
        details, coverage_result = "", coverage_row(None, args.threshold)
    elif result == FAILED and (not tests or tests[1] == 0):
        if tests and coverage_result[0] == FAILED:
            # Vitest uses the same exit code for failed tests and insufficient coverage.
            result = PASSED
        else:
            details = "The command failed without confirmed test results. See the job log"
            coverage_result = coverage_row(None, args.threshold)
    return [
        ("Lint", STEP_RESULTS.get(args.lint, NOT_RUN), ""),
        ("Tests", result, details),
        ("Line coverage", *coverage_result),
        ("Build", STEP_RESULTS.get(args.build, NOT_RUN), ""),
    ]


def backend_rows(args, tests, coverage):
    """Split the single Gradle command using its reports. JaCoCo only runs once all tests pass."""
    coverage_result = coverage_row(coverage, args.threshold)
    if args.build not in STEP_RESULTS:
        return [
            ("Tests", NOT_RUN, ""),
            ("Line coverage", NOT_RUN, f"Minimum {args.threshold}%"),
            ("Build", NOT_RUN, ""),
        ]
    build = STEP_RESULTS[args.build]
    details = tests_details(tests)
    if build == CANCELLED:
        result, details = CANCELLED, ""
        coverage_result = coverage_row(None, args.threshold)
    elif tests and tests[1]:
        result = FAILED
    elif tests and (build == PASSED or coverage):
        result = PASSED
    elif tests:
        result, details = NOT_COMPLETED, "Gradle stopped before test completion could be confirmed"
    else:
        result = UNAVAILABLE
    if build == FAILED and FAILED in (result, coverage_result[0]):
        build_row = (NOT_COMPLETED, "Gradle stopped at an earlier check")
    else:
        build_row = (build, "")
    return [("Tests", result, details), ("Line coverage", *coverage_result), ("Build", *build_row)]


def render(layer, job_status, rows):
    lines = [
        f"## {layer.capitalize()} quality: {VERDICTS.get(job_status, UNAVAILABLE)}",
        "",
        f"Scope: `apps/{layer}`. Required to merge into `master`.",
        "",
    ]
    if job_status == "failure":
        failed = next((name for name, result, _ in rows if result == FAILED), None)
        lines += [f"**Start with:** {failed or 'the first failed step in the job log'}", ""]
    lines += ["| Check | Result | Details |", "| --- | --- | --- |"]
    lines += [f"| {name} | {result} | {details} |" for name, result, details in rows]
    return "\n".join(lines)


def main(argv):
    parser = argparse.ArgumentParser()
    parser.add_argument("layer", choices=["backend", "frontend"])
    parser.add_argument("--job-status", required=True)
    parser.add_argument("--lint", default="")
    parser.add_argument("--tests", default="")
    parser.add_argument("--build", default="")
    parser.add_argument("--junit", type=Path, required=True)
    parser.add_argument("--coverage", type=Path, required=True)
    parser.add_argument("--threshold", type=int, required=True)
    args = parser.parse_args(argv)
    rows = backend_rows if args.layer == "backend" else frontend_rows
    print(render(args.layer, args.job_status, rows(args, read_tests(args.junit), read_coverage(args.coverage))))


if __name__ == "__main__":
    main(sys.argv[1:])
