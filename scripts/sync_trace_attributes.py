#!/usr/bin/env python3
"""
Add new trace span attributes to the hand-written attribute reference.

Upstream agentgateway generates schema/tracing.md (`cargo xtask tracing`), which lists every
attribute on the request span, grouped by request kind. The docs page
assets/agw-docs/pages/observability/traces/attribute-reference.md keeps the descriptions, so
it cannot be overwritten. Instead, this script adds a row for each attribute that the page does
not list yet, with an empty description for the writer to fill in on the automated PR.

- Common, LLM, and MCP attributes go at the end of the matching table on the page.
- A2A and Substrate attributes go in their own section, created when first needed.
- New rows are gated because the page is shared by every version tree. A row shows on each
  version whose newest release already emits the attribute on the request span, so an
  attribute that shipped several releases ago is not hidden until the in-development version.
  See names_in_release for how a release is checked.
- When the release of any version cannot be checked, no rows are written and the script exits
  with an error. A gate that is written from a failed lookup would never be corrected, because
  later runs only look at the names that the page does not list yet.
- Version gates render only on the versions that hugo.yaml registers, plus the docs hub
  versions. On the frozen trees of older versions, a gated row never shows, even when its gate
  allows that version. Only the ungated rows show there.
- Attributes that the page lists but upstream no longer emits are reported, not removed.

The script exits with an error, and writes nothing, when schema/tracing.md is missing or has
no attributes, when the page is missing, or when a release cannot be checked.

In CI, Codex then drafts the empty descriptions from the upstream source, and writes a JSON
file that cites the source line where each attribute gets its value. The `check-descriptions`
command confirms that the draft changed nothing except those cells. It then empties each
drafted cell that has unsafe text or whose citation does not hold up, and writes the citations
that do as a Markdown list of links for the PR body:

  sync_trace_attributes.py check-descriptions BEFORE_PAGE PAGE NAMES_FILE EVIDENCE_JSON \
      AGENTGATEWAY_DIR SUMMARY_FILE

The `check-page` command checks that the gates on the table rows are still paired after a
hand edit. The unit tests run the same check on the page in this repo:

  sync_trace_attributes.py check-page [PAGE]

The evidence file maps each attribute name to {"file": ..., "line": ...}, with an optional
"via" for a name that the code attaches through a constant. See evidence_problem.

Environment:
  LINK_VERSION      "main" or "latest", from the workflow matrix. Only "main" is synced.
  DOC_VERSION       Numbered version of the main entry, such as 1.9.x.
  WEBSITE_DIR       Website checkout (default ".").
  AGENTGATEWAY_DIR  agentgateway checkout that holds schema/tracing.md (default "agentgateway").
                    Release tags that the checkout does not have are fetched from its origin.
  ADDED_NAMES_FILE  Optional. The names of the added attributes are written here, one per line.
  GITHUB_OUTPUT     Set by GitHub Actions. The script writes `added=<count>` and
                    `names_hash=<hash of the added names>` to this file.

Run the tests: python3 -m unittest discover -s scripts -p 'test_*.py'
"""

import hashlib
import json
import os
import re
import subprocess
import sys

PAGE = os.path.join("assets", "agw-docs", "pages", "observability", "traces", "attribute-reference.md")

# The page sections that hold each kind of attribute. A kind without a section gets a new one.
SECTIONS = {
    "Common": "## Conditional attributes",
    "LLM": "## Generative AI attributes (LLM)",
    "MCP": "## MCP attributes",
}
NEW_SECTIONS = {
    "A2A": "## A2A attributes {#a2a-attributes}",
    "Substrate": "## Substrate attributes {#substrate-attributes}",
}
# New sections go before this heading, which documents child spans, not the request span.
CHILD_SPANS_HEADING = "## Policy call child spans"

# Docs hub versions that also reuse this page, with the version in this repo that each one
# tracks. They are not in this repo's content tree, so a new row is kept off a hub version
# whenever it is kept off the version that the hub version tracks. Nothing checks this table,
# so update it by hand each time a hub version is added, retired, or moved to a new version.
HUB_VERSIONS = {"2026.11.1": "1.8.x", "2026.7.1": "1.4.x", "2.3.x": "1.1.x", "2.2.x": "1.0.x"}

# The release check for a release that predates schema/tracing.md looks for the attribute name
# in the source. These names are in the source of older releases without being on the request
# span, so the source search is ignored for every version before the one listed here.
#   agw.ai.original_model  A database log field from 1.3. On the request span from 1.7.
#   error.type             On the policy child spans in 1.5. On the request span from 1.6.
#   agentgateway.user, agentgateway.group, agentgateway.session
#                          Database log fields from 1.3 (session from 1.7), which are added
#                          after the span is sent. On the request span from 1.8, where they
#                          became standard attributes that are added before the span is sent.
REQUEST_SPAN_SINCE = {
    "agw.ai.original_model": "1.7.x",
    "error.type": "1.6.x",
    "agentgateway.user": "1.8.x",
    "agentgateway.group": "1.8.x",
    "agentgateway.session": "1.8.x",
}

SCHEMA = "schema/tracing.md"

# How many lines before the cited line the attribute name, or its constant, can be. The name
# comes first in a tuple, and the expression that computes the value can be a few lines down.
EVIDENCE_REACH = 10
# Other attribute names between the name and the cited line make a citation ambiguous.
ATTRIBUTE_LITERAL = re.compile(r'"[a-z][a-z0-9_]*(?:\.[a-z0-9_]+)+"')
CONSTANT = re.compile(r"\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b")
# Text that a drafted description must not have: HTML, links, and URLs. The site renders raw
# HTML, and the draft is written from a public repository.
UNSAFE_TEXT = re.compile(r"<|\]\(|://|www\.")

GATE_OPEN = re.compile(r'\{\{< version [^>]*>\}\}')
GATE_CLOSE = "{{< /version >}}"
SOURCE_URL = "https://github.com/agentgateway/agentgateway/blob"

ROW_NAME = re.compile(r"^\|\s*`([^`]+)`")
VERSION_DIR = re.compile(r"^(\d+)\.(\d+)\.x(?:\.zip)?$")


class SyncError(Exception):
    """The sync cannot give a trustworthy result. Nothing is written to the page."""


def _annotate(level: str, message: str) -> None:
    """Print a message that also shows as an annotation on the GitHub Actions run."""
    if os.environ.get("GITHUB_ACTIONS"):
        print(f"::{level} title=Trace span attribute sync::{message}")
    print(f"  ! {message}")


def _warn(message: str) -> None:
    _annotate("warning", message)


def parse_generated(text: str) -> dict[str, list[tuple[str, str]]]:
    """Return {kind: [(name, condition)]} from schema/tracing.md."""
    groups: dict[str, list[tuple[str, str]]] = {}
    kind = None
    for line in text.splitlines():
        if line.startswith("## "):
            kind = line[3:].strip()
            groups[kind] = []
            continue
        m = ROW_NAME.match(line)
        if m and kind:
            cells = [c.strip() for c in line.strip().strip("|").split("|")]
            condition = cells[1] if len(cells) > 1 and cells[1] not in ("—", "-") else ""
            groups[kind].append((m.group(1), condition))
    return groups


def request_span_names(text: str) -> set[str]:
    """Names in the request span tables: skips the child span section and include-if blocks,
    which document older versions."""
    names = set()
    in_child_spans = False
    in_old = False
    in_attribute_table = False
    for line in text.splitlines():
        if line.startswith("## "):
            in_child_spans = line.startswith(CHILD_SPANS_HEADING)
        if "{{% version include-if=" in line:
            in_old = True
        elif "{{% /version %}}" in line:
            in_old = False
        if not line.startswith("|"):
            in_attribute_table = False
            continue
        if line.startswith("| Attribute"):
            in_attribute_table = True
            continue
        if in_child_spans or in_old or not in_attribute_table:
            continue
        m = ROW_NAME.match(line)
        if m:
            names.add(m.group(1))
    return names


def site_versions(website_dir: str) -> list[str]:
    """Numbered versions from hugo.yaml and the content trees, oldest first."""
    found = set()
    for section in ("kubernetes", "standalone"):
        root = os.path.join(website_dir, "content", "docs", section)
        if os.path.isdir(root):
            for entry in os.listdir(root):
                m = VERSION_DIR.match(entry)
                if m:
                    found.add(f"{m.group(1)}.{m.group(2)}.x")
    hugo = os.path.join(website_dir, "hugo.yaml")
    if os.path.isfile(hugo):
        with open(hugo, encoding="utf-8") as f:
            found.update(re.findall(r'^\s*-\s*version:\s*"?(\d+\.\d+\.x)"?', f.read(), re.M))
    return sorted(found, key=lambda v: tuple(int(p) for p in v.split(".")[:2]))


def _git(agentgateway_dir: str, *args: str) -> subprocess.CompletedProcess | None:
    try:
        return subprocess.run(
            ["git", "-C", agentgateway_dir, *args], capture_output=True, text=True, timeout=300
        )
    except (OSError, subprocess.TimeoutExpired):
        return None


def _newest_tag(tags: list[str], version: str) -> str:
    """The newest stable release tag for a version, such as v1.8.1 for 1.8.x."""
    major, minor = version.split(".")[:2]
    pattern = re.compile(rf"^v{major}\.{minor}\.(\d+)$")
    patches = [int(m.group(1)) for tag in tags if (m := pattern.match(tag))]
    return f"v{major}.{minor}.{max(patches)}" if patches else ""


def _minor(version: str) -> tuple[int, int]:
    """(1, 7) for 1.7.x or v1.7.1."""
    major, minor = version.lstrip("v").split(".")[:2]
    return int(major), int(minor)


def release_tags(agentgateway_dir: str, versions: list[str]) -> dict[str, str]:
    """Return {version: newest release tag}. Tags that the checkout does not have, which is
    every tag in the shallow CI checkout, are fetched from origin. A version whose tag cannot
    be found or fetched is left out, and the caller treats that version as not checked."""
    local = _git(agentgateway_dir, "tag", "-l", "v*")
    local_tags = local.stdout.split() if local and local.returncode == 0 else []
    found = {v: tag for v in versions if (tag := _newest_tag(local_tags, v))}
    absent = [v for v in versions if v not in found]
    if not absent:
        return found
    remote = _git(agentgateway_dir, "ls-remote", "--tags", "--refs", "origin", "v*")
    if not remote or remote.returncode != 0:
        return found
    remote_tags = [line.split("refs/tags/")[-1] for line in remote.stdout.splitlines()]
    for version in absent:
        tag = _newest_tag(remote_tags, version)
        if not tag:
            continue
        ref = f"refs/tags/{tag}"
        fetched = _git(agentgateway_dir, "fetch", "--quiet", "--depth", "1", "--no-tags", "origin", f"{ref}:{ref}")
        if fetched and fetched.returncode == 0:
            found[version] = tag
    return found


def names_in_release(agentgateway_dir: str, tag: str, names: list[str]) -> set[str] | None:
    """The names that are on the request span at a release tag, or None when the check fails.

    A release that has schema/tracing.md gives an exact answer. An older release does not have
    the file, so the names are searched for as string literals in its source. A name can be in
    the source without being on the request span, such as a child span attribute or a database
    log field. REQUEST_SPAN_SINCE corrects the known cases."""
    listed = _git(agentgateway_dir, "ls-tree", "--name-only", tag, "--", SCHEMA)
    if not listed or listed.returncode != 0:
        return None
    if listed.stdout.strip():
        shown = _git(agentgateway_dir, "show", f"{tag}:{SCHEMA}")
        if not shown or shown.returncode != 0:
            return None
        on_span = {name for rows in parse_generated(shown.stdout).values() for name, _ in rows}
        return on_span & set(names)
    patterns = [arg for name in names for arg in ("-e", f'"{name}"')]
    result = _git(agentgateway_dir, "grep", "-h", "-o", "-F", *patterns, tag, "--", "crates")
    # git grep exits with 1 when nothing matches, which is an answer and not a failure.
    if not result or result.returncode not in (0, 1):
        return None
    found = {line.strip('"') for line in result.stdout.splitlines()}
    release = _minor(tag)
    return {name for name in found if name not in REQUEST_SPAN_SINCE or release >= _minor(REQUEST_SPAN_SINCE[name])}


def exclude_lists(
    website_dir: str, agentgateway_dir: str, doc_version: str, names: list[str]
) -> tuple[dict[str, str], list[str]]:
    """Return ({name: exclude-if value}, [versions that could not be checked]).

    The exclude-if value lists the versions to keep the new row off. A row is kept off each
    older version whose newest release does not have the name on the request span. An empty
    value means every version has the name, so the row needs no gate.

    When any version could not be checked, such as when its release tag cannot be fetched, the
    exclude-if values are not reliable and the caller must not write them to the page."""
    older = [v for v in site_versions(website_dir) if v != doc_version and v not in HUB_VERSIONS]
    tags = release_tags(agentgateway_dir, older)
    present = {}
    for version in tags:
        found = names_in_release(agentgateway_dir, tags[version], names)
        if found is not None:
            present[version] = found
    unchecked = [v for v in older if v not in present]
    excludes = {}
    for name in names:
        off = [v for v in older if name not in present.get(v, set())]
        off += [
            hub for hub, tracked in HUB_VERSIONS.items()
            if hub not in off and tracked != doc_version and (tracked in off or tracked not in older)
        ]
        excludes[name] = ",".join(off)
    return excludes, unchecked


def _row(name: str, columns: int, condition: str) -> str:
    cells = [f"`{name}`"] + [""] * (columns - 1)
    if columns == 3 and condition:
        cells[1] = condition
    return "| " + " | ".join(cells) + " |"


def _table_end(lines: list[str], heading: int) -> tuple[int, int]:
    """Return (index of the last row, column count) of the first table after a heading."""
    i = heading + 1
    while i < len(lines) and not lines[i].startswith("| Attribute"):
        if lines[i].startswith("## "):
            raise ValueError(f"no table under {lines[heading]!r}")
        i += 1
    if i == len(lines):
        raise ValueError(f"no table under {lines[heading]!r}")
    columns = lines[i].strip().strip("|").count("|") + 1
    while i + 1 < len(lines) and lines[i + 1].startswith("|"):
        i += 1
    return i, columns


def _groups(rows: list[tuple[str, str]], columns: int, excludes: dict[str, str]) -> list[tuple[str, list[str]]]:
    """Group the new rows by gate. The rows that show on the most versions come first."""
    groups: dict[str, list[str]] = {}
    for name, condition in rows:
        groups.setdefault(excludes.get(name, ""), []).append(_row(name, columns, condition))
    return sorted(groups.items(), key=lambda group: len(group[0].split(",")) if group[0] else 0)


def _insert(lines: list[str], last: int, groups: list[tuple[str, list[str]]]) -> None:
    """Insert each group of rows after lines[last]. A gate opens at the end of the previous
    row, so the table does not break on the trees where the gate renders empty."""
    for exclude, rows in groups:
        if exclude:
            lines[last] += f'{{{{< version exclude-if="{exclude}" >}}}}'
            rows[-1] += "{{< /version >}}"
        lines[last + 1 : last + 1] = rows
        last += len(rows)


def add_rows(text: str, missing: dict[str, list[tuple[str, str]]], excludes: dict[str, str]) -> str:
    """Insert the missing attributes into the page text. `excludes` maps each attribute name
    to its exclude-if value. A kind whose section cannot be found is skipped with a warning."""
    lines = text.split("\n")

    for kind, heading in SECTIONS.items():
        rows = missing.get(kind)
        if not rows:
            continue
        index = next((i for i, line in enumerate(lines) if line.startswith(heading)), None)
        try:
            if index is None:
                raise ValueError(f"section {heading!r} not found on the page")
            last, columns = _table_end(lines, index)
        except ValueError as error:
            # A renamed heading must not stop the other reference docs from being generated.
            names = ", ".join(name for name, _ in rows)
            _warn(f"Skipped {kind} attributes ({names}): {error}. Update SECTIONS in {os.path.basename(__file__)}.")
            continue
        _insert(lines, last, _groups(rows, columns, excludes))

    for kind, heading in NEW_SECTIONS.items():
        rows = missing.get(kind)
        if not rows:
            continue
        index = next((i for i, line in enumerate(lines) if line.startswith(heading.split(" {#")[0])), None)
        if index is not None:
            last, columns = _table_end(lines, index)
            _insert(lines, last, _groups(rows, columns, excludes))
            continue
        # The section shows wherever its first group of rows shows. That group needs no gate
        # of its own, and the later groups are gated inside the section.
        groups = _groups(rows, 2, excludes)
        section_exclude, first_rows = groups[0]
        block = [heading, "", "| Attribute | Description |", "|-----------|-------------|", *first_rows]
        _insert(block, len(block) - 1, groups[1:])
        if section_exclude:
            block = [f'{{{{% version exclude-if="{section_exclude}" %}}}}', *block, "{{% /version %}}"]
        block.append("")
        at = next((i for i, line in enumerate(lines) if line.startswith(CHILD_SPANS_HEADING)), len(lines))
        lines[at:at] = block

    return "\n".join(lines)


def gate_problems(text: str) -> list[str]:
    """Problems with the version gates that this script adds to table rows.

    A gate opens after the last pipe of one row and closes after the last pipe of a later row
    in the same table, so the gated rows are the ones in between plus the closing row. A hand
    edit that deletes or moves the row with either half leaves the other half behind, which
    hides or shows the wrong rows without any build error."""
    problems = []
    opened = None
    for number, line in enumerate(text.split("\n"), start=1):
        if not line.startswith("|"):
            if opened:
                problems.append(f"line {opened}: the gate that opens here is not closed before the table ends")
                opened = None
            continue
        tail = line[line.rfind("|") + 1 :].strip()
        # A row without a closing pipe is valid Markdown, so other text here is not a problem.
        if "version" not in tail or "{{" not in tail:
            continue
        closes = tail.startswith(GATE_CLOSE)
        rest = tail[len(GATE_CLOSE) :] if closes else tail
        if rest and not GATE_OPEN.fullmatch(rest):
            problems.append(
                f"line {number}: the text after the last pipe has a version gate and something else: {tail} "
                "A gate goes after the closing pipe of the row, with no other text."
            )
            continue
        if closes and not opened:
            problems.append(f"line {number}: closes a gate that is not open")
        if closes:
            opened = None
        if rest:
            if opened:
                problems.append(f"line {number}: opens a gate inside the gate from line {opened}")
            opened = number
    if opened:
        problems.append(f"line {opened}: the gate that opens here is never closed")
    return problems


def sync(website_dir: str, agentgateway_dir: str, doc_version: str) -> list[str]:
    """Add the missing attributes to the page and return the added names. Raises SyncError,
    and leaves the page as it was, when the result could not be trusted."""
    schema = os.path.join(agentgateway_dir, "schema", "tracing.md")
    page = os.path.join(website_dir, PAGE)
    if not os.path.isfile(schema):
        raise SyncError(f"{schema} is missing from the agentgateway checkout.")
    if not os.path.isfile(page):
        raise SyncError(f"{page} is missing from the website checkout.")
    with open(schema, encoding="utf-8") as f:
        generated = parse_generated(f.read())
    emitted = {n for rows in generated.values() for n, _ in rows}
    if not emitted:
        raise SyncError(f"{schema} lists no attributes. The file is empty or its format changed.")
    with open(page, encoding="utf-8") as f:
        text = f.read()

    # Only the request span tables count. A name that is also in the child span table, or in a
    # block for older versions, is still missing from the request span tables.
    documented = request_span_names(text)
    missing = {
        kind: [(n, c) for n, c in rows if n not in documented]
        for kind, rows in generated.items()
    }
    missing = {k: v for k, v in missing.items() if v}
    for kind in [k for k in missing if k not in SECTIONS and k not in NEW_SECTIONS]:
        # A new upstream kind must not stop the attributes of the other kinds from being added.
        names = ", ".join(n for n, _ in missing.pop(kind))
        _warn(f"Skipped {kind} attributes ({names}): no page section for this kind. Add it to NEW_SECTIONS in {os.path.basename(__file__)}.")

    stale = sorted(documented - emitted)

    added = 0
    if missing:
        names = [n for rows in missing.values() for n, _ in rows]
        excludes, unchecked = exclude_lists(website_dir, agentgateway_dir, doc_version, names)
        if unchecked:
            raise SyncError(
                f"Could not check the release for {', '.join(unchecked)}, so the gates for "
                f"{len(names)} new attribute(s) are unknown. No rows were added. The next run tries again."
            )
        text = add_rows(text, missing, excludes)
        problems = gate_problems(text)
        if problems:
            raise SyncError("The new rows would leave the page with broken gates. " + " ".join(problems))
        # add_rows skips a kind whose section it cannot find, so count what is on the page now.
        now_documented = request_span_names(text)
        missing = {k: [(n, c) for n, c in rows if n in now_documented] for k, rows in missing.items()}
        missing = {k: v for k, v in missing.items() if v}
        added = sum(len(v) for v in missing.values())
    if added:
        with open(page, "w", encoding="utf-8") as f:
            f.write(text)
        print(f"  ✓ Added {added} attribute(s) to {PAGE}:")
        for kind, rows in missing.items():
            print(f"    {kind}: {', '.join(n for n, _ in rows)}")
    elif any(n not in documented for n in emitted):
        print(f"  ✓ No attributes added to {PAGE}. See the skipped attributes above.")
    else:
        print(f"  ✓ {PAGE} lists all {len(emitted)} attributes in {schema}")
    if stale:
        print(f"  ! Listed on the page but not emitted on the request span: {', '.join(stale)}")
    return [n for rows in missing.values() for n, _ in rows] if added else []


def drafted_descriptions(before: str, after: str, names: set[str]) -> dict[str, str]:
    """Return {name: drafted text} for the empty descriptions of the new rows that were filled
    in between two copies of the page. Raises SyncError when anything else changed, such as a
    gate, an attribute name, a row of an attribute that was already documented, or the number
    of lines. The drafted text itself is checked row by row, in description_problem."""
    old, new = before.split("\n"), after.split("\n")
    if len(old) != len(new):
        raise SyncError(f"the page went from {len(old)} to {len(new)} lines")
    drafted = {}
    for number, (was, now) in enumerate(zip(old, new), start=1):
        if was == now:
            continue
        m = ROW_NAME.match(was)
        cut = was.rfind("|  |")
        if not m or m.group(1) not in names or cut < 0:
            raise SyncError(f"line {number} changed, and is not the empty description of a new row")
        # Everything before the description cell and after the closing pipe, which is where
        # the version gates are, must be the same.
        head, tail = was[:cut] + "| ", " |" + was[cut + 4 :]
        if not now.startswith(head) or not now.endswith(tail) or len(now) < len(head) + len(tail):
            raise SyncError(f"line {number} (`{m.group(1)}`) changed outside the description cell")
        drafted[m.group(1)] = now[len(head) : len(now) - len(tail)]
    return drafted


def description_problem(text: str) -> str | None:
    """Why a drafted description cannot go on the page, or None when it can. A problem empties
    that one description. The other drafted descriptions are kept."""
    if not text.strip():
        return "the description is blank"
    if "{{" in text or re.search(r"(?<!\\)\|", text):
        return "the description has a pipe or a shortcode"
    if UNSAFE_TEXT.search(text):
        return "the description has an angle bracket, a link, or a URL"
    return None


def _defines(agentgateway_dir: str, constant: str, name: str) -> bool:
    """Whether a line of the Rust source has both the constant and the quoted attribute name,
    such as `const ATE_ACTOR_NAME: &str = "ate.actor.name";`."""
    literal = f'"{name}"'
    for root, _, files in os.walk(os.path.join(agentgateway_dir, "crates")):
        for file in files:
            if not file.endswith(".rs"):
                continue
            try:
                with open(os.path.join(root, file), encoding="utf-8") as f:
                    if any(constant in line and literal in line for line in f):
                        return True
            except (OSError, UnicodeDecodeError):
                continue
    return False


def evidence_problem(agentgateway_dir: str, name: str, entry: object) -> str | None:
    """Why the citation for an attribute does not hold up, or None when it does.

    A citation holds up when its file is in the agentgateway `crates` directory, its line
    exists, and the quoted attribute name is on that line or at most EVIDENCE_REACH lines
    before it, with no other attribute name or constant in between. Without that last rule,
    a citation of the next attribute in a list would pass. When the code attaches the name
    through a constant, the citation gives the constant as "via". Then the same rules apply
    to the constant, which must be defined as the attribute name somewhere in the source.

    This check shows that the description was drafted from the code that handles the
    attribute. It cannot show that the description is right."""
    if not isinstance(entry, dict):
        return "no citation"
    file, line, via = entry.get("file"), entry.get("line"), entry.get("via")
    if not isinstance(file, str) or not isinstance(line, int) or isinstance(line, bool):
        return "the citation needs a file and a line number"
    root = os.path.realpath(agentgateway_dir)
    path = os.path.realpath(os.path.join(root, file))
    if os.path.isabs(file) or not path.startswith(os.path.join(root, "crates") + os.sep) or not os.path.isfile(path):
        return f"{file} is not a file in the agentgateway crates directory"
    try:
        with open(path, encoding="utf-8") as f:
            lines = f.read().split("\n")
    except (OSError, UnicodeDecodeError):
        return f"{file} cannot be read"
    if not 1 <= line <= len(lines):
        return f"{file} has no line {line}"
    if via is not None and (not isinstance(via, str) or not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", via)):
        return "the constant in the citation is not an identifier"
    token = via or f'"{name}"'
    has_token = re.compile(rf"\b{via}\b" if via else re.escape(token))
    first = max(0, line - 1 - EVIDENCE_REACH)
    at = next((i for i in range(line - 1, first - 1, -1) if has_token.search(lines[i])), None)
    if at is None:
        return f"{token} is not on {file}:{line} or in the {EVIDENCE_REACH} lines before it"
    span = "\n".join(lines[at:line])
    others = sorted((set(ATTRIBUTE_LITERAL.findall(span)) | set(CONSTANT.findall(span))) - {token})
    if others:
        return f"{file}:{line} is also next to {others[0]}, so the citation could be for another attribute"
    if via and not _defines(agentgateway_dir, via, name):
        return f'{via} is not defined as "{name}" in the source'
    return None


def keep_cited(
    before: str, after: str, drafted: dict[str, str], evidence: dict, agentgateway_dir: str
) -> tuple[str, dict[str, tuple[str, int]], dict[str, str]]:
    """Empty each drafted description that has a problem of its own or whose citation does
    not hold up.

    Returns (page text, {kept name: (file, line)}, {emptied name: reason}). `drafted` is the
    result of drafted_descriptions for the same two copies of the page, which also confirms
    that only description cells differ between them."""
    kept: dict[str, tuple[str, int]] = {}
    emptied: dict[str, str] = {}
    lines = after.split("\n")
    for index, (was, now) in enumerate(zip(before.split("\n"), lines)):
        if was == now:
            continue
        name = ROW_NAME.match(was).group(1)
        problem = description_problem(drafted[name]) or evidence_problem(agentgateway_dir, name, evidence.get(name))
        if problem:
            lines[index] = was
            emptied[name] = problem
        else:
            kept[name] = (os.path.normpath(evidence[name]["file"]), evidence[name]["line"])
    return "\n".join(lines), kept, emptied


def _commit(agentgateway_dir: str) -> str:
    result = _git(agentgateway_dir, "rev-parse", "HEAD")
    return result.stdout.strip() if result and result.returncode == 0 and result.stdout.strip() else "main"


def check_descriptions(
    before_path: str, page_path: str, names_path: str, evidence_path: str, agentgateway_dir: str, summary_path: str
) -> None:
    # Codex writes the page and the evidence file. A link in place of either file would make
    # this script read or overwrite a file somewhere else.
    for path in (page_path, evidence_path):
        if os.path.islink(path):
            _annotate("warning", f"The drafted descriptions were rejected: {path} is a link.")
            sys.exit(1)
    with open(before_path, encoding="utf-8") as f:
        before = f.read()
    with open(page_path, encoding="utf-8") as f:
        after = f.read()
    with open(names_path, encoding="utf-8") as f:
        names = {line.strip() for line in f if line.strip()}
    try:
        drafted = drafted_descriptions(before, after, names)
    except SyncError as error:
        _annotate("warning", f"The drafted descriptions were rejected: {error}.")
        sys.exit(1)
    try:
        with open(evidence_path, encoding="utf-8") as f:
            evidence = json.load(f)
        if not isinstance(evidence, dict):
            raise ValueError("not a JSON object")
    except (OSError, ValueError) as error:
        _warn(f"The evidence file could not be read ({error}), so no drafted description is kept.")
        evidence = {}
    text, kept, emptied = keep_cited(before, after, drafted, evidence, agentgateway_dir)
    with open(page_path, "w", encoding="utf-8") as f:
        f.write(text)
    commit = _commit(agentgateway_dir)
    with open(summary_path, "w", encoding="utf-8") as f:
        for name, (file, line) in sorted(kept.items()):
            f.write(f"- `{name}`: [{file}#L{line}]({SOURCE_URL}/{commit}/{file}#L{line})\n")
    print(f"  ✓ {len(drafted)} of {len(names)} description(s) drafted. Nothing else on the page changed.")
    print(f"  ✓ {len(kept)} kept with a citation that holds up.")
    for name, problem in sorted(emptied.items()):
        print(f"  ! `{name}` emptied: {problem}")
    if emptied:
        _warn(f"{len(emptied)} drafted description(s) were emptied. See the step log for the reason of each one.")


def main() -> None:
    if sys.argv[1:2] == ["check-descriptions"]:
        if len(sys.argv) != 8:
            print("Usage: sync_trace_attributes.py check-descriptions BEFORE_PAGE PAGE NAMES_FILE EVIDENCE_JSON AGENTGATEWAY_DIR SUMMARY_FILE")
            sys.exit(2)
        check_descriptions(*sys.argv[2:8])
        return
    if sys.argv[1:2] == ["check-page"]:
        path = sys.argv[2] if len(sys.argv) > 2 else PAGE
        with open(path, encoding="utf-8") as f:
            problems = gate_problems(f.read())
        for problem in problems:
            _annotate("error", f"{path} {problem}")
        sys.exit(1 if problems else 0)
    link_version = os.environ.get("LINK_VERSION", "").strip()
    doc_version = os.environ.get("DOC_VERSION", "").strip()
    website_dir = os.environ.get("WEBSITE_DIR", ".")
    agentgateway_dir = os.environ.get("AGENTGATEWAY_DIR", "agentgateway")
    if not link_version or not doc_version:
        _annotate("error", "LINK_VERSION (main or latest) and DOC_VERSION (such as 1.9.x) must be set.")
        sys.exit(1)
    if link_version != "main":
        print(f"Skipping trace attributes for {link_version}: only main is synced.")
        return
    print(f"Syncing trace attributes for {doc_version} from {agentgateway_dir}")
    try:
        added = sync(website_dir, agentgateway_dir, doc_version)
    except SyncError as error:
        _annotate("error", str(error))
        sys.exit(1)
    if os.environ.get("ADDED_NAMES_FILE"):
        with open(os.environ["ADDED_NAMES_FILE"], "w", encoding="utf-8") as f:
            f.writelines(f"{name}\n" for name in added)
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
            f.write(f"added={len(added)}\n")
            # Identifies this set of attributes, so the workflow can tell when a PR for the
            # same set was already closed without merging.
            f.write(f"names_hash={hashlib.sha256(' '.join(sorted(added)).encode()).hexdigest()[:16]}\n")


if __name__ == "__main__":
    main()
