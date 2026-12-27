import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from pnpm_audit_summary import read_report, summarize


def report(**counts):
    advisories = [
        {"severity": severity, "module_name": "lodash", "github_advisory_id": f"GHSA-{severity}-{index}"}
        for severity, count in counts.items()
        for index in range(count)
    ]
    return json.dumps(
        {"advisories": dict(enumerate(advisories)), "metadata": {"vulnerabilities": {}, "totalDependencies": 367}}
    )


class PnpmAuditSummaryTest(unittest.TestCase):
    def summary(self, content, outcome):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "audit.json"
            if content is not None:
                path.write_text(content, encoding="utf-8")
            return summarize(read_report(path), outcome)

    def test_clean_audit(self):
        text = self.summary(report(), "success")
        self.assertIn("✅ Passed", text)
        self.assertIn("367 `apps/frontend` dependencies", text)
        self.assertIn("| 0 | 0 | 0 | 0 | 0 |", text)

    def test_low_findings_stay_visible(self):
        text = self.summary(report(moderate=2, low=1), "success")
        self.assertIn("✅ Passed", text)
        self.assertIn("| 0 | 0 | 2 | 1 | 0 |", text)

    def test_ignored_advisories_are_not_counted(self):
        # pnpm removes them from the list but keeps them in metadata.vulnerabilities.
        content = json.loads(report(moderate=1))
        content["metadata"]["vulnerabilities"] = {"high": 2, "moderate": 1}
        text = self.summary(json.dumps(content), "success")
        self.assertIn("| 0 | 0 | 1 | 0 | 0 |", text)
        self.assertNotIn("disagree", text)

    def test_most_severe_advisories_come_first(self):
        text = self.summary(report(low=1, critical=1), "failure")
        self.assertLess(text.index("GHSA-critical-0"), text.index("GHSA-low-0"))
        self.assertIn("https://github.com/advisories/GHSA-low-0", text)

    def test_blocking_findings(self):
        text = self.summary(report(high=1), "failure")
        self.assertIn("❌ Failed", text)
        self.assertIn("does not block merging", text)
        self.assertNotIn("disagree", text)

    def test_interrupted_analysis_shows_no_counts(self):
        for content in (None, "", '{"error": {"code": "ERR"}}', "null", '{"metadata": {}}', '{"advisories": {}, "metadata": {}}'):
            with self.subTest(content=content):
                text = self.summary(content, "failure")
                self.assertIn("Analysis unavailable", text)
                self.assertNotIn("| 0 |", text)

    def test_audit_not_run(self):
        for outcome in ("", "skipped", "cancelled"):
            with self.subTest(outcome=outcome):
                text = self.summary(None, outcome)
                self.assertIn("Not completed", text)
                self.assertNotIn("Download audit report", text)

    def test_conflicting_results_are_reported(self):
        for content, outcome in ((report(), "failure"), (report(high=1), "success")):
            with self.subTest(outcome=outcome):
                text = self.summary(content, outcome)
                self.assertIn("Analysis inconclusive", text)
                self.assertNotIn("367", text)
                self.assertNotIn("|", text)
                self.assertNotIn("GHSA", text)

    def test_link_requires_successful_publication_and_url(self):
        for outcome, url in (("skipped", "url"), ("cancelled", "url"), ("success", ""), ("success", "url")):
            with self.subTest(outcome=outcome, url=url), patch.dict(
                "os.environ", UPLOAD_OUTCOME=outcome, REPORT_URL=url
            ):
                text = self.summary(report(), "success")
                self.assertEqual("[Download audit report](url)" in text, outcome == "success" and bool(url))

    @patch.dict("os.environ", UPLOAD_OUTCOME="failure", REPORT_URL="stale")
    def test_failed_publication_is_distinct_from_a_clean_audit(self):
        text = self.summary(report(), "success")
        self.assertIn("❌ Report upload failed", text)
        self.assertIn("The analysis passed", text)
        self.assertNotIn("stale", text)


if __name__ == "__main__":
    unittest.main()
