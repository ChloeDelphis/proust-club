import json
import tempfile
import unittest
from pathlib import Path

from pnpm_audit_summary import read_report, summarize


def report(**counts):
    levels = dict.fromkeys(["critical", "high", "moderate", "low", "info"], 0) | counts
    return json.dumps({"metadata": {"vulnerabilities": levels, "totalDependencies": 367}})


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

    def test_blocking_findings(self):
        text = self.summary(report(high=1), "failure")
        self.assertIn("❌ Failed", text)
        self.assertIn("does not block merging", text)
        self.assertNotIn("disagree", text)

    def test_interrupted_analysis_shows_no_counts(self):
        for content in (None, "", '{"error": {"code": "ERR"}}', "null", '{"metadata": {}}'):
            with self.subTest(content=content):
                text = self.summary(content, "failure")
                self.assertIn("Analysis unavailable", text)
                self.assertNotIn("| 0 |", text)

    def test_audit_not_run(self):
        for outcome in ("", "skipped", "cancelled"):
            with self.subTest(outcome=outcome):
                text = self.summary(None, outcome)
                self.assertIn("Not completed", text)
                self.assertNotIn("Report:", text)

    def test_conflicting_results_are_reported(self):
        self.assertIn("disagree", self.summary(report(), "failure"))


if __name__ == "__main__":
    unittest.main()
