import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path

from quality_summary import coverage_row, main, read_coverage


def junit(tests, failures=0, errors=0, skipped=0):
    return f'<testsuite tests="{tests}" failures="{failures}" errors="{errors}" skipped="{skipped}"/>'


def jacoco(covered, missed):
    # The nested counter must be ignored: only the report total counts.
    return (
        '<!DOCTYPE report PUBLIC "-//JACOCO//DTD Report 1.1//EN" "report.dtd"><report name="x">'
        '<package name="p"><counter type="LINE" missed="99" covered="1"/></package>'
        f'<counter type="LINE" missed="{missed}" covered="{covered}"/></report>'
    )


class SummaryTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)

    def summary(self, layer, status, junit_xml=None, lines=None, **outcomes):
        reports = self.root / "junit"
        reports.mkdir()
        if junit_xml:
            (reports / "TEST-a.xml").write_text(junit_xml, encoding="utf-8")
        report = self.root / ("coverage.xml" if layer == "backend" else "coverage.json")
        if lines:
            covered, total = lines
            content = (
                jacoco(covered, total - covered)
                if layer == "backend"
                else json.dumps({"total": {"lines": {"covered": covered, "total": total}}})
            )
            report.write_text(content, encoding="utf-8")
        threshold = "90" if layer == "backend" else "85"
        argv = [layer, "--job-status", status, "--junit", str(reports)]
        argv += ["--coverage", str(report), "--threshold", threshold]
        for name, outcome in outcomes.items():
            argv += [f"--{name}", outcome]
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            main(argv)
        return output.getvalue()

    def test_frontend_success(self):
        text = self.summary(
            "frontend", "success", junit(10, skipped=1), (90, 100), lint="success", tests="success", build="success"
        )
        self.assertIn("## Frontend quality: ✅ Passed", text)
        self.assertIn("9 run, 0 failed, 1 skipped", text)
        self.assertNotIn("Start with", text)

    def test_frontend_lint_failure_leaves_the_rest_not_run(self):
        text = self.summary("frontend", "failure", lint="failure", tests="skipped", build="skipped")
        self.assertIn("**Start with:** Lint", text)
        self.assertIn("| Tests | ⚪ Not run |  |", text)
        self.assertIn("| Line coverage | ⚪ Not run |", text)
        self.assertIn("| Build | ⚪ Not run |", text)
        self.assertNotIn("0 failed", text)

    def test_frontend_test_failure(self):
        text = self.summary(
            "frontend", "failure", junit(10, 1, 1), lint="success", tests="failure", build="skipped"
        )
        self.assertIn("**Start with:** Tests", text)
        self.assertIn("| Tests | ❌ Failed | 10 run, 2 failed", text)
        self.assertIn("| Line coverage | ⚪ Unavailable |", text)

    def test_frontend_insufficient_coverage_is_not_a_test_failure(self):
        text = self.summary(
            "frontend", "failure", junit(10), (84, 100), lint="success", tests="failure", build="skipped"
        )
        self.assertIn("**Start with:** Line coverage", text)
        self.assertIn("| Tests | ✅ Passed |", text)
        self.assertIn("84.00% of lines (84/100). Minimum 85%", text)

    def test_frontend_unexplained_test_command_failure(self):
        text = self.summary(
            "frontend", "failure", junit(10), (90, 100), lint="success", tests="failure", build="skipped"
        )
        self.assertIn("| Tests | ❌ Failed | The command failed", text)
        self.assertNotIn("10 run", text)
        self.assertIn("| Line coverage | ⚪ Unavailable |", text)

    def test_frontend_build_failure_after_passing_tests(self):
        text = self.summary(
            "frontend", "failure", junit(10), (90, 100), lint="success", tests="success", build="failure"
        )
        self.assertIn("Frontend quality: ❌ Failed", text)
        self.assertIn("**Start with:** Build", text)
        self.assertIn("| Tests | ✅ Passed |", text)

    def test_backend_success(self):
        text = self.summary("backend", "success", junit(10), (95, 100), build="success")
        self.assertIn("Backend quality: ✅ Passed", text)
        self.assertIn("95.00% of lines (95/100)", text)

    def test_backend_test_failure(self):
        text = self.summary("backend", "failure", junit(10, 2), build="failure")
        self.assertIn("**Start with:** Tests", text)
        self.assertIn("| Build | ⚪ Not completed |", text)

    def test_backend_insufficient_coverage(self):
        text = self.summary("backend", "failure", junit(10), (89, 100), build="failure")
        self.assertIn("**Start with:** Line coverage", text)
        self.assertIn("| Tests | ✅ Passed |", text)

    def test_backend_build_failure_after_passing_tests(self):
        text = self.summary("backend", "failure", junit(10), (95, 100), build="failure")
        self.assertIn("**Start with:** Build", text)
        self.assertIn("| Tests | ✅ Passed |", text)

    def test_backend_compilation_failure_shows_no_counts(self):
        text = self.summary("backend", "failure", build="failure")
        self.assertIn("**Start with:** Build", text)
        self.assertIn("| Tests | ⚪ Unavailable | No usable report |", text)
        self.assertNotIn("0 failed", text)

    def test_backend_interrupted_tests_are_not_reported_as_passed(self):
        text = self.summary("backend", "failure", junit(10), build="failure")
        self.assertIn("| Tests | ⚪ Not completed |", text)
        self.assertNotIn("10 run", text)

    def test_cancelled_gradle_ignores_partial_reports(self):
        text = self.summary("backend", "cancelled", junit(10, 1), (95, 100), build="cancelled")
        self.assertIn("| Tests | ⚪ Cancelled |", text)
        self.assertIn("| Line coverage | ⚪ Unavailable |", text)
        self.assertNotIn("10 run", text)
        self.assertNotIn("95.00%", text)

    def test_cancelled_vitest_ignores_partial_reports(self):
        text = self.summary("frontend", "cancelled", junit(6), (86, 100), tests="cancelled")
        self.assertIn("| Tests | ⚪ Cancelled |", text)
        self.assertIn("| Line coverage | ⚪ Unavailable |", text)
        self.assertNotIn("6 run", text)
        self.assertNotIn("86.00%", text)

    def test_missing_junit_cannot_confirm_a_coverage_only_failure(self):
        text = self.summary("frontend", "failure", lines=(80, 100), tests="failure")
        self.assertIn("**Start with:** Tests", text)
        self.assertIn("| Line coverage | ⚪ Unavailable |", text)
        self.assertNotIn("80.00%", text)

    def test_cancelled_frontend_build_preserves_completed_tests(self):
        text = self.summary("frontend", "cancelled", junit(6), (86, 100), tests="success", build="cancelled")
        self.assertIn("6 run", text)
        self.assertIn("86.00%", text)

    def test_setup_failure_and_cancellation(self):
        for layer, status in (("backend", "failure"), ("frontend", "cancelled")):
            with self.subTest(layer=layer):
                self.root = Path(tempfile.mkdtemp(dir=self.root))
                text = self.summary(layer, status, build="skipped")
                self.assertIn("| Tests | ⚪ Not run |", text)
                self.assertNotIn("Passed", text)
                self.assertEqual("first failed step" in text, status == "failure")

    def test_threshold_uses_the_raw_ratio(self):
        self.assertEqual(coverage_row((89996, 100000), 90)[0], "❌ Failed")
        self.assertIn("89.99%", coverage_row((89996, 100000), 90)[1])
        self.assertEqual(coverage_row((90, 100), 90)[0], "✅ Passed")

    def test_invalid_reports_are_unavailable(self):
        for name, content in (
            ("a.json", "{"), ("b.json", "null"), ("c.json", '{"total": {}}'),
            ("d.json", '{"total": {"lines": {"covered": 0, "total": 0}}}'),
            ("e.json", '{"total": {"lines": {"covered": "1", "total": 2}}}'),
            ("f.xml", ""), ("g.xml", "<report/>"), ("h.xml", jacoco(0, 0)),
        ):
            with self.subTest(content=content):
                path = self.root / name
                path.write_text(content, encoding="utf-8")
                self.assertIsNone(read_coverage(path))


if __name__ == "__main__":
    unittest.main()
