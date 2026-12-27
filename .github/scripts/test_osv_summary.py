import contextlib
import io
import unittest
from pathlib import Path
from unittest.mock import patch

from osv_summary import main, summarize


def report(*scores):
    package = {
        "vulnerabilities": [{"id": str(i)} for i in range(len(scores))],
        "groups": [{"ids": [str(i)], "max_severity": score} for i, score in enumerate(scores)],
    }
    return {"results": [{"packages": [package]}]}


class AuditPolicyTest(unittest.TestCase):
    def test_clean_report(self):
        self.assertEqual(summarize({"results": [{"packages": [{"package": {}}]}]})[1], 0)

    def test_non_blocking_findings_are_visible(self):
        summary, status = summarize(report("6.9", "4", "3.9", "0", None))
        self.assertEqual(status, 0)
        self.assertIn("| 0 | 0 | 2 | 1 | 1 | 1 |", summary)
        self.assertIn("unscored", summary)

    def test_high_and_critical_each_fail(self):
        for score in ("7.0", "8.9", "9", "10.0"):
            with self.subTest(score=score):
                self.assertEqual(summarize(report(score))[1], 1)

    @patch.dict("os.environ", UPLOAD_OUTCOME="failure", REPORT_URL="stale")
    def test_upload_failure_preserves_scan_exit_code(self):
        for score, expected in (("6.9", 0), ("7.0", 1)):
            with self.subTest(score=score):
                text, status = summarize(report(score))
                self.assertEqual(status, expected)
                self.assertIn("Report upload failed", text)
                self.assertNotIn("stale", text)
                self.assertNotIn("✅ Passed", text)

    @patch.dict("os.environ", UPLOAD_OUTCOME="success", REPORT_URL="url")
    def test_failed_threshold_keeps_published_report(self):
        text, status = summarize(report("9"))
        self.assertEqual(status, 1)
        self.assertIn("[Download audit report](url)", text)

    def test_aliases_count_once(self):
        data = report("9.8")
        package = data["results"][0]["packages"][0]
        package["groups"][0]["ids"].append("alias")
        package["vulnerabilities"].append({"id": "alias"})
        self.assertIn("| 1 | 0 | 0 | 0 | 0 | 0 |", summarize(data)[0])

    def test_invalid_reports_fail(self):
        incomplete = report("9")
        del incomplete["results"][0]["packages"][0]["groups"]
        for data in ({"results": []}, incomplete, report("NaN"), report("11")):
            with self.subTest(data=data), self.assertRaises(ValueError):
                summarize(data)

    def test_incomplete_scan_fails_without_counts(self):
        for outcome in ("failure", "skipped", "cancelled", "success"):
            with self.subTest(outcome=outcome), contextlib.redirect_stdout(io.StringIO()) as output:
                with contextlib.redirect_stderr(io.StringIO()):
                    self.assertEqual(main(Path("missing.json"), outcome), 2)
                self.assertIn("Analysis unavailable", output.getvalue())
                self.assertNotIn("| 0 |", output.getvalue())
