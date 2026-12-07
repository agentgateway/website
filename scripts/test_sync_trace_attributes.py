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

# The gate when no release has the name: every older version, plus the hub versions that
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
        self.tagged = False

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
        if not self.tagged:
            self._bare_releases()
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

    def _release(self, tag, names, schema=None):
        """Commit a source file that has the names as string literals, then tag the commit.
        `schema` is the text of schema/tracing.md at the release. Releases have no schema file
        unless one is given, like the upstream releases before the file was added."""
        if not self.tagged:
            self._git("init", "-q")
            self.tagged = True
        os.makedirs(os.path.join(self.agw, "crates"), exist_ok=True)
        self._write(os.path.join(self.agw, "crates", "log.rs"), "".join(f'("{n}", value),\n' for n in names))
        self._git("add", "-A", "crates")
        self._git("rm", "-q", "--cached", "--ignore-unmatch", "schema/tracing.md")
        if schema is not None:
            self._git("update-index", "--add", "--cacheinfo", f"100644,{self._blob(schema)},schema/tracing.md")
        self._git("commit", "-q", "--allow-empty", "-m", tag)
        self._git("tag", tag)

    def _blob(self, text):
        """Store text as a git blob without touching the schema file in the working tree."""
        result = subprocess.run(
            ["git", "-C", self.agw, "hash-object", "-w", "--stdin"],
            input=text, check=True, capture_output=True, text=True,
        )
        return result.stdout.strip()

    def _bare_releases(self):
        """A release for each older version of the fixture site. None has a new name."""
        self._release("v1.0.0", [])
        self._release("v1.7.0", [])

    def _releases(self):
        # The hub versions track 1.0.x, 1.1.x, and 1.4.x, so the site needs those trees too.
        for version in ("1.1.x", "1.4.x"):
            os.makedirs(os.path.join(self.website, "content", "docs", "kubernetes", version))
        self._release("v1.0.0", ["a2a.method"])
        self._release("v1.1.0", ["a2a.method"])
        self._release("v1.4.0", ["a2a.method"])
        self._release("v1.7.0-rc.1", ["a2a.method", "request.id", "gen_ai.request.seed"])
        self._release("v1.7.0", ["a2a.method"])
        self._release("v1.7.1", ["a2a.method", "request.id"])

    def test_without_release_tags_every_other_version_is_unchecked(self):
        _, unchecked = sync.exclude_lists(self.website, self.agw, "1.8.x", ["request.id"])
        self.assertEqual(unchecked, ["1.0.x", "1.7.x"])

    def test_name_in_no_release_is_excluded_from_every_other_version(self):
        self._bare_releases()
        excludes, unchecked = sync.exclude_lists(self.website, self.agw, "1.8.x", ["request.id"])
        self.assertEqual(excludes, {"request.id": EXCLUDES})
        self.assertEqual(unchecked, [])

    def test_newest_stable_tag_is_checked_for_each_version(self):
        self._releases()
        self.assertEqual(
            sync.release_tags(self.agw, ["1.0.x", "1.7.x", "1.9.x"]),
            {"1.0.x": "v1.0.0", "1.7.x": "v1.7.1"},
        )

    def test_exclude_list_has_only_the_versions_without_the_name(self):
        self._releases()
        excludes, _ = sync.exclude_lists(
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

    def test_name_in_source_but_not_on_request_span_is_gated_by_known_release(self):
        # `error.type` is a child span attribute in 1.5 and `agw.ai.original_model` is a
        # database log field from 1.3. Both names are in the source of releases whose request
        # span does not have them, and a plain request span field is next to them.
        for version in ("1.5.x", "1.6.x"):
            os.makedirs(os.path.join(self.website, "content", "docs", "kubernetes", version))
        names = ["error.type", "agw.ai.original_model", "gen_ai.request.seed"]
        for tag in ("v1.0.0", "v1.5.0", "v1.6.0", "v1.7.0"):
            self._release(tag, names if tag != "v1.0.0" else [])
        excludes, unchecked = sync.exclude_lists(self.website, self.agw, "1.8.x", names)
        self.assertEqual(unchecked, [])
        self.assertEqual(excludes["gen_ai.request.seed"], "1.0.x,2026.7.1,2.3.x,2.2.x")
        self.assertEqual(excludes["error.type"], "1.0.x,1.5.x,2026.7.1,2.3.x,2.2.x")
        self.assertEqual(excludes["agw.ai.original_model"], "1.0.x,1.5.x,1.6.x,2026.7.1,2.3.x,2.2.x")

    def test_database_only_fields_are_kept_off_the_releases_before_1_8(self):
        # The user, group, and session names are in the source from 1.3 as database log
        # fields. They are standard attributes on the request span from 1.8.
        names = ["agentgateway.user", "agentgateway.group", "agentgateway.session"]
        self._write(os.path.join(self.website, "hugo.yaml"), HUGO.replace("1.8.x", "1.9.x").replace("1.7.x", "1.8.x"))
        os.makedirs(os.path.join(self.website, "content", "docs", "kubernetes", "1.7.x"))
        for tag in ("v1.0.0", "v1.7.0", "v1.8.0"):
            self._release(tag, names if tag != "v1.0.0" else [])
        excludes, unchecked = sync.exclude_lists(self.website, self.agw, "1.9.x", names)
        self.assertEqual(unchecked, [])
        for name in names:
            self.assertEqual(excludes[name], "1.0.x,1.7.x,2026.7.1,2.3.x,2.2.x")

    def test_release_with_schema_file_ignores_the_source_search(self):
        # The 1.7 release has the generated schema, which lists `request.id` only. The source
        # also has `gen_ai.request.seed`, which is not on the request span of that release.
        self._release("v1.0.0", [])
        schema = "## Common\n\n| Attribute | Condition |\n| --- | --- |\n| `request.id` | — |\n"
        self._release("v1.7.0", ["request.id", "gen_ai.request.seed"], schema=schema)
        excludes, unchecked = sync.exclude_lists(
            self.website, self.agw, "1.8.x", ["request.id", "gen_ai.request.seed"]
        )
        self.assertEqual(unchecked, [])
        self.assertEqual(excludes["request.id"], "1.0.x,2026.7.1,2.3.x,2.2.x")
        self.assertEqual(excludes["gen_ai.request.seed"], EXCLUDES)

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
        self.assertIn("lists all 5 attributes", out)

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

    def _fail_search_for(self, failing_tag):
        real = sync.names_in_release
        sync.names_in_release = lambda directory, tag, names: None if tag == failing_tag else real(directory, tag, names)
        self.addCleanup(setattr, sync, "names_in_release", real)

    def test_failed_release_search_is_reported_as_unchecked(self):
        self._releases()
        self._fail_search_for("v1.0.0")
        _, unchecked = sync.exclude_lists(self.website, self.agw, "1.8.x", ["a2a.method"])
        self.assertEqual(unchecked, ["1.0.x"])

    def test_failed_release_search_writes_nothing_and_next_run_recovers(self):
        self._releases()
        self._fail_search_for("v1.0.0")
        with self.assertRaisesRegex(sync.SyncError, "Could not check the release for 1.0.x"):
            self._run()
        self.assertEqual(self._page(), PAGE)
        # The lookup works again, and the rows get the gates of a run that never failed.
        self.doCleanups()
        self._run()
        page = self._page()
        self.assertIn(f'{{{{< version exclude-if="{RELEASED_IN_1_7}" >}}}}', page)
        self.assertIn("| `a2a.method` |  |\n\n## Policy call child spans", page)

    def test_missing_schema_is_an_error(self):
        os.remove(os.path.join(self.agw, "schema", "tracing.md"))
        with self.assertRaisesRegex(sync.SyncError, "is missing"):
            self._run()
        self.assertEqual(self._page(), PAGE)

    def test_schema_without_attributes_is_an_error(self):
        self._write(os.path.join(self.agw, "schema", "tracing.md"), "# Trace span attributes\n")
        with self.assertRaisesRegex(sync.SyncError, "lists no attributes"):
            self._run()
        self.assertEqual(self._page(), PAGE)

    def _main(self, link_version, doc_version="1.8.x", extra=None):
        env = {"LINK_VERSION": link_version, "DOC_VERSION": doc_version,
               "WEBSITE_DIR": self.website, "AGENTGATEWAY_DIR": self.agw}
        saved = {k: os.environ.get(k) for k in [*env, "GITHUB_ACTIONS", "GITHUB_OUTPUT", "ADDED_NAMES_FILE"]}
        os.environ.update(env)
        for key in ("GITHUB_ACTIONS", "GITHUB_OUTPUT", "ADDED_NAMES_FILE"):
            os.environ.pop(key, None)
        os.environ.update(extra or {})
        out = io.StringIO()
        try:
            with redirect_stdout(out):
                sync.main()
        finally:
            for key, value in saved.items():
                os.environ.pop(key, None) if value is None else os.environ.__setitem__(key, value)
        return out.getvalue()

    def test_main_is_selected_by_link_version_not_by_hugo_yaml(self):
        # A comment between `versions:` and its first entry is valid YAML, and must not stop
        # the main entry from being synced.
        self._write(os.path.join(self.website, "hugo.yaml"), HUGO.replace("versions:\n", "versions:\n    # newest first\n"))
        self._bare_releases()
        self.assertIn("Added 3 attribute(s)", self._main("main"))

    def test_latest_is_skipped(self):
        self.assertIn("only main is synced", self._main("latest", "1.7.x"))
        self.assertEqual(self._page(), PAGE)

    def test_main_exits_with_an_error_when_the_sync_fails(self):
        os.remove(os.path.join(self.agw, "schema", "tracing.md"))
        with self.assertRaises(SystemExit) as exit_:
            self._main("main")
        self.assertEqual(exit_.exception.code, 1)


    def test_main_writes_the_added_names_and_count(self):
        self._bare_releases()
        names_file = os.path.join(self.tmp.name, "added.txt")
        output_file = os.path.join(self.tmp.name, "output.txt")
        self._main("main", extra={"ADDED_NAMES_FILE": names_file, "GITHUB_OUTPUT": output_file})
        with open(names_file, encoding="utf-8") as f:
            self.assertEqual(f.read().split(), ["request.id", "gen_ai.request.seed", "a2a.method"])
        with open(output_file, encoding="utf-8") as f:
            self.assertRegex(f.read(), r"^added=3\nnames_hash=[0-9a-f]{16}\n$")

    # The rows that a sync adds, as drafted_descriptions sees them before Codex edits the page.
    NEW_ROWS = (
        "| `gateway` | Always | Gateway name |{{< version exclude-if=\"1.0.x\" >}}\n"
        "| `request.id` | Debug logging is enabled. |  |\n"
        "| `error.type` |  |  |{{< /version >}}\n"
        "| `a2a.method` |  |\n"
    )
    NEW_NAMES = {"request.id", "error.type", "a2a.method"}

    def test_drafted_descriptions_are_counted(self):
        after = (
            self.NEW_ROWS
            .replace("| `error.type` |  |  |{{", "| `error.type` |  | Error type, such as `500`. |{{")
            .replace("| `a2a.method` |  |", "| `a2a.method` | A2A method, such as `message/send`. |")
        )
        self.assertEqual(
            sync.drafted_descriptions(self.NEW_ROWS, after, self.NEW_NAMES),
            {"error.type": "Error type, such as `500`.", "a2a.method": "A2A method, such as `message/send`."},
        )
        self.assertEqual(sync.drafted_descriptions(self.NEW_ROWS, self.NEW_ROWS, self.NEW_NAMES), {})

    def test_draft_that_changes_anything_else_is_rejected(self):
        changes = {
            "a gate": ('exclude-if="1.0.x"', 'exclude-if="1.1.x"'),
            "a closing gate": ("|  |  |{{< /version >}}", "|  | Error type. |"),
            "a condition": ("Debug logging is enabled. |  |", "Debug logging. | Request ID. |"),
            "a documented row": ("Gateway name", "Name of the gateway"),
            "an attribute name": ("| `a2a.method` |  |", "| `a2a.methods` | Method. |"),
            "a new line": ("| `a2a.method` |  |\n", "| `a2a.method` | Method. |\n\nA note.\n"),
        }
        for label, (old, new) in changes.items():
            with self.subTest(label):
                self.assertIn(old, self.NEW_ROWS)
                with self.assertRaises(sync.SyncError):
                    sync.drafted_descriptions(self.NEW_ROWS, self.NEW_ROWS.replace(old, new), self.NEW_NAMES)


    def test_unsafe_description_text_is_a_problem_of_that_row_only(self):
        bad = {
            "Method | extra": "pipe",
            "{{< version >}}": "shortcode",
            "Method <img src=x onerror=alert(1)>": "angle bracket",
            "Count as `Option<u64>`.": "angle bracket",
            "See [the spec](spec).": "link",
            "See https://example.com.": "URL",
            "  ": "blank",
        }
        for text, expected in bad.items():
            with self.subTest(text):
                self.assertIn(expected, sync.description_problem(text) or "")
        self.assertIsNone(sync.description_problem("A2A method, such as `message/send`. Escaped \\| pipe."))

    def _source(self):
        """A source tree where `a2a.method` is a literal next to its value, `error.type` is
        attached through a constant, and `request.id` is far from the line that is cited."""
        src = os.path.join(self.agw, "crates", "agentgateway", "src")
        os.makedirs(src)
        self._write(os.path.join(src, "attrs.rs"), 'pub const ERROR_TYPE: &str = "error.type";\n')
        log = ['("a2a.method",', "  log.a2a_method.display()),", "(ERROR_TYPE, log.error_type()),"]
        log += ['("a2a.task.state", log.state),']
        log += ["// filler"] * 40 + ['("request.id", log.request_id),']
        self._write(os.path.join(src, "log.rs"), "\n".join(log) + "\n")
        self._write(os.path.join(self.agw, "README.md"), '"a2a.method"\n')

    def test_citation_must_point_at_code_that_handles_the_attribute(self):
        self._source()
        log = "crates/agentgateway/src/log.rs"
        cases = [
            ("a2a.method", {"file": log, "line": 2}, None),
            ("error.type", {"file": log, "line": 3, "via": "ERROR_TYPE"}, None),
            ("a2a.method", None, "no citation"),
            ("a2a.method", {"file": log}, "needs a file and a line"),
            ("a2a.method", {"file": log, "line": 99}, "has no line 99"),
            ("a2a.method", {"file": "README.md", "line": 1}, "not a file in the agentgateway crates"),
            ("a2a.method", {"file": "crates/../README.md", "line": 1}, "not a file in the agentgateway crates"),
            ("a2a.method", {"file": os.path.join(self.agw, log), "line": 2}, "not a file in the agentgateway crates"),
            ("request.id", {"file": log, "line": 2}, "is not on"),
            ("error.type", {"file": log, "line": 3}, "is not on"),
            ("error.type", {"file": log, "line": 45, "via": "ERROR_TYPE"}, "ERROR_TYPE is not on"),
            ("request.id", {"file": log, "line": 3, "via": "ERROR_TYPE"}, "is not defined as"),
            ("error.type", {"file": log, "line": 3, "via": "log.error_type()"}, "not an identifier"),
            # The cited line belongs to the next attribute in the list.
            ("a2a.method", {"file": log, "line": 3}, "is also next to ERROR_TYPE"),
            ("a2a.method", {"file": log, "line": 4}, "could be for another attribute"),
            ("error.type", {"file": log, "line": 4, "via": "ERROR_TYPE"}, 'is also next to "a2a.task.state"'),
            # The name comes after the cited line.
            ("a2a.task.state", {"file": log, "line": 3}, "is not on"),
        ]
        for name, entry, expected in cases:
            with self.subTest(name=name, entry=entry):
                problem = sync.evidence_problem(self.agw, name, entry)
                if expected is None:
                    self.assertIsNone(problem)
                else:
                    self.assertIn(expected, problem or "")

    def test_check_descriptions_empties_the_cells_without_a_good_citation(self):
        self._source()
        paths = {key: os.path.join(self.tmp.name, key) for key in ("before", "page", "names", "evidence", "summary")}
        after = (
            self.NEW_ROWS
            .replace("| `request.id` | Debug logging is enabled. |  |", "| `request.id` | Debug logging is enabled. | Request ID. |")
            .replace("| `error.type` |  |  |{{", "| `error.type` |  | Error type as `Option<String>`. |{{")
            .replace("| `a2a.method` |  |", "| `a2a.method` | A2A method. |")
        )
        log = "crates/agentgateway/src/log.rs"
        evidence = (
            '{"a2a.method": {"file": "%s", "line": 2}, "request.id": {"file": "%s", "line": 2},'
            ' "error.type": {"file": "%s", "line": 3, "via": "ERROR_TYPE"}}' % (log, log, log)
        )
        for key, text in (("before", self.NEW_ROWS), ("page", after), ("names", "\n".join(self.NEW_NAMES)), ("evidence", evidence)):
            self._write(paths[key], text)
        out = io.StringIO()
        with redirect_stdout(out):
            sync.check_descriptions(paths["before"], paths["page"], paths["names"], paths["evidence"], self.agw, paths["summary"])
        with open(paths["page"], encoding="utf-8") as f:
            page = f.read()
        # Kept: the citation is next to the name. Emptied: a citation far from the name, and
        # a description with an angle bracket, whose citation is good. One bad description
        # does not cost the others. The gate after the emptied cell is still there.
        self.assertIn("| `a2a.method` | A2A method. |", page)
        self.assertIn("| `request.id` | Debug logging is enabled. |  |\n", page)
        self.assertIn("| `error.type` |  |  |{{< /version >}}", page)
        with open(paths["summary"], encoding="utf-8") as f:
            self.assertEqual(f.read(), f"- `a2a.method`: [{log}#L2]({sync.SOURCE_URL}/main/{log}#L2)\n")
        self.assertIn("`error.type` emptied: the description has an angle bracket", out.getvalue())
        self.assertIn("`request.id` emptied:", out.getvalue())

        # A link in place of the page is rejected before anything is read or written.
        os.remove(paths["page"])
        os.symlink(paths["before"], paths["page"])
        with self.assertRaises(SystemExit), redirect_stdout(io.StringIO()):
            sync.check_descriptions(paths["before"], paths["page"], paths["names"], paths["evidence"], self.agw, paths["summary"])
        with open(paths["before"], encoding="utf-8") as f:
            self.assertEqual(f.read(), self.NEW_ROWS)
        os.remove(paths["page"])

        # Without an evidence file, no drafted description is kept.
        self._write(paths["page"], after)
        os.remove(paths["evidence"])
        with redirect_stdout(io.StringIO()):
            sync.check_descriptions(paths["before"], paths["page"], paths["names"], paths["evidence"], self.agw, paths["summary"])
        with open(paths["page"], encoding="utf-8") as f:
            self.assertEqual(f.read(), self.NEW_ROWS)


    def test_gates_on_rows_must_be_paired(self):
        gate = '{{< version exclude-if="1.0.x" >}}'
        good = f"| `a` | A |{gate}\n| `b` | B |\n| `c` | C |{{{{< /version >}}}}{gate}\n| `d` | D |{{{{< /version >}}}}\n\nText.\n"
        self.assertEqual(sync.gate_problems(good), [])
        self.assertEqual(sync.gate_problems(PAGE), [])
        broken = {
            "the closing row was deleted": (f"| `d` | D |{{{{< /version >}}}}\n", "", "not closed before the table ends"),
            "the opening row was deleted": (f"| `a` | A |{gate}\n", "", "closes a gate that is not open"),
            "the closing half was dropped": (f"| `c` | C |{{{{< /version >}}}}{gate}", f"| `c` | C |{gate}", "opens a gate inside"),
            "text next to a gate": (f"| `a` | A |{gate}", f"| `a` | A |{gate} oops", "and something else"),
        }
        # A row without a closing pipe is valid Markdown.
        self.assertEqual(sync.gate_problems(good.replace("| `b` | B |", "| `b` | B")), [])
        for label, (old, new, expected) in broken.items():
            with self.subTest(label):
                self.assertIn(old, good)
                self.assertIn(expected, " ".join(sync.gate_problems(good.replace(old, new))))

    def test_synced_page_and_the_page_in_this_repo_have_paired_gates(self):
        self._releases()
        self._run()
        self.assertEqual(sync.gate_problems(self._page()), [])
        repo_page = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), sync.PAGE)
        if os.path.isfile(repo_page):
            with open(repo_page, encoding="utf-8") as f:
                self.assertEqual(sync.gate_problems(f.read()), [])


if __name__ == "__main__":
    unittest.main()
