#!/usr/bin/env python3
"""
Tests for sync_trace_attributes.py.

Run: python3 -m unittest discover -s scripts -p 'test_*.py'
"""

import io
import os
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sync_trace_attributes as sync  # noqa: E402

GENERATED = """# Trace span attributes

## Common

| Attribute | Condition |
| --- | --- |
| `gateway` | — |
| `request.id` | Debug logging is enabled for the `request` target. |

## LLM

| Attribute | Condition |
| --- | --- |
| `gen_ai.request.model` | — |
| `gen_ai.request.seed` | — |

## A2A

| Attribute | Condition |
| --- | --- |
| `a2a.method` | — |
"""

PAGE = """## Core HTTP attributes

{{% version include-if="1.0.x" %}}
| Attribute | Description |
|-----------|-------------|
| `http.method` | Old name |
{{% /version %}}

## Conditional attributes

| Attribute | When present | Description |
|-----------|-------------|-------------|
| `gateway` | Always | Gateway name |
| `error` | Proxy errors | Proxy error message |

## Generative AI attributes (LLM)

| Attribute | Description |
|-----------|-------------|
| `gen_ai.request.model` | Requested model |

| Value | Route type |
|-------|------------|
| `chat` | Chat |

## MCP attributes

| Attribute | Description |
|-----------|-------------|
| `mcp.target` | Name of the MCP server |

## Policy call child spans {#policy-child-spans}

| Attribute | Description |
|-----------|-------------|
| `http.host` | Hostname |
"""

HUGO = """params:
  versions:
    - version: "1.8.x"
      linkVersion: "main"
    - version: "1.7.x"
      linkVersion: "latest"
"""

# The gate when no release can be checked: every older version, plus the hub versions that
# track one of them or track a version that this site does not have.
EXCLUDES = "1.0.x,1.7.x,2026.7.1,2.3.x,2.2.x"
# The gate for a name that first appears in the 1.7 release of the _releases fixture.
RELEASED_IN_1_7 = "1.0.x,1.1.x,1.4.x,2026.7.1,2.3.x,2.2.x"


class SyncTraceAttributesTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.website = os.path.join(self.tmp.name, "website")
        self.agw = os.path.join(self.tmp.name, "agentgateway")
        os.makedirs(os.path.join(self.website, os.path.dirname(sync.PAGE)))
        os.makedirs(os.path.join(self.website, "content", "docs", "kubernetes", "1.0.x"))
        os.makedirs(os.path.join(self.agw, "schema"))
        self._write(os.path.join(self.website, sync.PAGE), PAGE)
        self._write(os.path.join(self.website, "hugo.yaml"), HUGO)
        self._write(os.path.join(self.agw, "schema", "tracing.md"), GENERATED)

    def tearDown(self):
        self.tmp.cleanup()

    @staticmethod
    def _write(path, text):
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)

    def _page(self):
        with open(os.path.join(self.website, sync.PAGE), encoding="utf-8") as f:
            return f.read()

    def _run(self):
        out = io.StringIO()
        with redirect_stdout(out):
            sync.sync(self.website, self.agw, "1.8.x")
        return out.getvalue()

    def _git(self, *args):
        subprocess.run(
            ["git", "-C", self.agw, "-c", "user.name=test", "-c", "user.email=test@example.com",
             "-c", "commit.gpgsign=false", "-c", "tag.gpgsign=false", *args],
            check=True, capture_output=True,
        )

    def _release(self, tag, names):
        """Commit a source file that has the names as string literals, then tag the commit."""
        os.makedirs(os.path.join(self.agw, "crates"), exist_ok=True)
        self._write(os.path.join(self.agw, "crates", "log.rs"), "".join(f'("{n}", value),\n' for n in names))
        self._git("add", "-A")
        self._git("commit", "-q", "--allow-empty", "-m", tag)
        self._git("tag", tag)

    def _releases(self):
        # The hub versions track 1.0.x, 1.1.x, and 1.4.x, so the site needs those trees too.
        for version in ("1.1.x", "1.4.x"):
            os.makedirs(os.path.join(self.website, "content", "docs", "kubernetes", version))
        self._git("init", "-q")
        self._release("v1.0.0", ["a2a.method"])
        self._release("v1.1.0", ["a2a.method"])
        self._release("v1.4.0", ["a2a.method"])
        self._release("v1.7.0-rc.1", ["a2a.method", "request.id", "gen_ai.request.seed"])
        self._release("v1.7.0", ["a2a.method"])
        self._release("v1.7.1", ["a2a.method", "request.id"])

    def test_without_release_tags_every_other_version_is_excluded(self):
        excludes = sync.exclude_lists(self.website, self.agw, "1.8.x", ["request.id"])
        self.assertEqual(excludes, {"request.id": EXCLUDES})

    def test_newest_stable_tag_is_checked_for_each_version(self):
        self._releases()
        self.assertEqual(
            sync.release_tags(self.agw, ["1.0.x", "1.7.x", "1.9.x"]),
            {"1.0.x": "v1.0.0", "1.7.x": "v1.7.1"},
        )

    def test_exclude_list_has_only_the_versions_without_the_name(self):
        self._releases()
        excludes = sync.exclude_lists(
            self.website, self.agw, "1.8.x", ["a2a.method", "request.id", "gen_ai.request.seed"]
        )
        # In every release, so no gate.
        self.assertEqual(excludes["a2a.method"], "")
        # First in 1.7, so off the older versions and the hub versions that track them.
        self.assertEqual(excludes["request.id"], RELEASED_IN_1_7)
        # Only in a release candidate, which does not count.
        self.assertEqual(excludes["gen_ai.request.seed"], "1.0.x,1.1.x,1.4.x,1.7.x,2026.7.1,2.3.x,2.2.x")

    def test_rows_are_gated_by_the_release_that_first_has_them(self):
        self._releases()
        self._run()
        page = self._page()
        gate = f'{{{{< version exclude-if="{RELEASED_IN_1_7}" >}}}}'
        self.assertIn(f"| `error` | Proxy errors | Proxy error message |{gate}\n", page)
        self.assertIn("| `request.id` | Debug logging is enabled for the `request` target. |  |{{< /version >}}", page)
        # The A2A section has a row that every version has, so the section is not gated.
        self.assertIn("\n\n## A2A attributes {#a2a-attributes}\n", page)
        self.assertIn("| `a2a.method` |  |\n\n## Policy call child spans", page)

    def test_new_section_gates_later_rows_inside_the_section(self):
        excludes = {"a2a.method": "1.0.x", "a2a.task.state": "1.0.x,1.7.x", "a2a.result.kind": "1.0.x,1.7.x"}
        rows = {"A2A": [("a2a.method", ""), ("a2a.result.kind", ""), ("a2a.task.state", "")]}
        page = sync.add_rows(PAGE, rows, excludes)
        self.assertIn(
            '{{% version exclude-if="1.0.x" %}}\n## A2A attributes {#a2a-attributes}\n\n'
            "| Attribute | Description |\n|-----------|-------------|\n"
            '| `a2a.method` |  |{{< version exclude-if="1.0.x,1.7.x" >}}\n'
            "| `a2a.result.kind` |  |\n| `a2a.task.state` |  |{{< /version >}}\n{{% /version %}}\n",
            page,
        )

    def test_ungated_rows_come_before_gated_rows(self):
        excludes = {"gen_ai.request.seed": "1.0.x", "gen_ai.request.top_p": ""}
        rows = {"LLM": [("gen_ai.request.seed", ""), ("gen_ai.request.top_p", "")]}
        page = sync.add_rows(PAGE, rows, excludes)
        self.assertIn(
            "| `gen_ai.request.model` | Requested model |\n"
            '| `gen_ai.request.top_p` |  |{{< version exclude-if="1.0.x" >}}\n'
            "| `gen_ai.request.seed` |  |{{< /version >}}\n",
            page,
        )

    def test_in_development_version_is_first_entry(self):
        self.assertEqual(sync.in_development_version(self.website), "1.8.x")

    def test_adds_missing_rows_with_gate_opened_on_previous_row(self):
        self._run()
        page = self._page()
        gate = f'{{{{< version exclude-if="{EXCLUDES}" >}}}}'
        self.assertIn(f"| `error` | Proxy errors | Proxy error message |{gate}\n", page)
        self.assertIn("| `request.id` | Debug logging is enabled for the `request` target. |  |{{< /version >}}", page)
        self.assertIn(f"| `gen_ai.request.model` | Requested model |{gate}\n| `gen_ai.request.seed` |  |{{{{< /version >}}}}", page)
        # Documented names are not added again.
        self.assertEqual(page.count("`gateway`"), 1)

    def test_new_kind_gets_gated_section_before_child_spans(self):
        self._run()
        page = self._page()
        section = page.index("## A2A attributes {#a2a-attributes}")
        self.assertLess(section, page.index("## Policy call child spans"))
        self.assertIn(f'{{{{% version exclude-if="{EXCLUDES}" %}}}}\n## A2A attributes', page)
        self.assertIn("| `a2a.method` |  |\n{{% /version %}}", page)

    def test_second_run_changes_nothing(self):
        self._run()
        first = self._page()
        out = self._run()
        self.assertEqual(self._page(), first)
        self.assertIn("lists every attribute", out)

    def test_reports_stale_names_only_from_request_span_attribute_tables(self):
        out = self._run()
        stale = next(line for line in out.splitlines() if "not emitted" in line)
        self.assertIn("error", stale)
        self.assertIn("mcp.target", stale)
        for ignored in ("http.method", "http.host", "chat"):
            self.assertNotIn(ignored, stale)

    def test_name_in_child_span_table_only_is_still_added(self):
        # The fixture page lists `http.host` in the policy child spans table only.
        self._write(
            os.path.join(self.agw, "schema", "tracing.md"),
            "## Common\n\n| Attribute | Condition |\n| --- | --- |\n| `gateway` | — |\n| `http.host` | — |\n",
        )
        out = self._run()
        self.assertIn("Added 1 attribute(s)", out)
        conditional = self._page().split("## Generative AI attributes")[0]
        self.assertIn("| `http.host` |  |  |{{< /version >}}", conditional)

    def test_unknown_kind_is_skipped_with_a_warning(self):
        with open(os.path.join(self.agw, "schema", "tracing.md"), "a", encoding="utf-8") as f:
            f.write("\n## Realtime\n\n| Attribute | Condition |\n| --- | --- |\n| `realtime.session` | — |\n")
        out = self._run()
        self.assertIn("Skipped Realtime attributes (realtime.session)", out)
        page = self._page()
        self.assertNotIn("realtime.session", page)
        # The kinds that do have a section are still added.
        self.assertIn("| `gen_ai.request.seed` |  |", page)

    def test_renamed_heading_skips_that_kind_only(self):
        page_path = os.path.join(self.website, sync.PAGE)
        self._write(page_path, PAGE.replace("## Generative AI attributes (LLM)", "## LLM attributes"))
        out = self._run()
        self.assertIn("Skipped LLM attributes (gen_ai.request.seed)", out)
        self.assertIn("Added 2 attribute(s)", out)
        page = self._page()
        self.assertNotIn("gen_ai.request.seed", page)
        self.assertIn("| `request.id` |", page)
        self.assertIn("| `a2a.method` |", page)

    def test_failed_release_search_keeps_rows_off_that_version(self):
        self._releases()
        real = sync.names_in_release
        sync.names_in_release = lambda directory, tag, names: None if tag == "v1.0.0" else real(directory, tag, names)
        try:
            out = io.StringIO()
            with redirect_stdout(out):
                excludes = sync.exclude_lists(self.website, self.agw, "1.8.x", ["a2a.method"])
        finally:
            sync.names_in_release = real
        self.assertIn("Could not check the release for 1.0.x", out.getvalue())
        self.assertEqual(excludes["a2a.method"], "1.0.x,2.2.x")

    def test_missing_schema_is_skipped(self):
        os.remove(os.path.join(self.agw, "schema", "tracing.md"))
        out = io.StringIO()
        with redirect_stdout(out):
            self.assertFalse(sync.sync(self.website, self.agw, "1.8.x"))
        self.assertEqual(self._page(), PAGE)


if __name__ == "__main__":
    unittest.main()
