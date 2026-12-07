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
  version whose newest release already has the attribute name in its source, so an attribute
  that shipped several releases ago is not hidden until the in-development version.
- Attributes that the page lists but upstream no longer emits are reported, not removed.

Environment:
  LINK_VERSION      "main" or "latest". Only the in-development version is synced.
  DOC_VERSION       Numbered version, such as 1.8.x.
  WEBSITE_DIR       Website checkout (default ".").
  AGENTGATEWAY_DIR  agentgateway checkout that holds schema/tracing.md (default "agentgateway").
                    Release tags that the checkout does not have are fetched from its origin.

Run the tests: python3 -m unittest discover -s scripts -p 'test_*.py'
"""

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

ROW_NAME = re.compile(r"^\|\s*`([^`]+)`")
VERSION_DIR = re.compile(r"^(\d+)\.(\d+)\.x(?:\.zip)?$")


def _warn(message: str) -> None:
    """Print a warning that also shows as an annotation on the GitHub Actions run."""
    if os.environ.get("GITHUB_ACTIONS"):
        print(f"::warning title=Trace span attribute sync::{message}")
    print(f"  ! {message}")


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


def in_development_version(website_dir: str) -> str:
    """The first entry of params.versions in hugo.yaml, which is the in-development version."""
    with open(os.path.join(website_dir, "hugo.yaml"), encoding="utf-8") as f:
        m = re.search(r'^\s*versions:\s*\n\s*-\s*version:\s*"?([^"\n]+)"?', f.read(), re.M)
    return m.group(1).strip() if m else ""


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


def release_tags(agentgateway_dir: str, versions: list[str]) -> dict[str, str]:
    """Return {version: newest release tag}. Tags that the checkout does not have, which is
    every tag in the shallow CI checkout, are fetched from origin. A version without a release
    tag is left out."""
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
    """The names that the source at a release tag has as a string literal, or None when the
    search itself fails."""
    patterns = [arg for name in names for arg in ("-e", f'"{name}"')]
    result = _git(agentgateway_dir, "grep", "-h", "-o", "-F", *patterns, tag, "--", "crates")
    # git grep exits with 1 when nothing matches, which is an answer and not a failure.
    if not result or result.returncode not in (0, 1):
        return None
    return {line.strip('"') for line in result.stdout.splitlines()}


def exclude_lists(website_dir: str, agentgateway_dir: str, doc_version: str, names: list[str]) -> dict[str, str]:
    """Return {name: exclude-if value}, which lists the versions to keep the new row off.

    A row is kept off each older version whose newest release does not have the name in its
    source. A version that cannot be checked, such as when its release tag cannot be fetched,
    counts as not having the name, so a row is hidden when its history is unknown. An empty
    value means every version has the name, so the row needs no gate."""
    older = [v for v in site_versions(website_dir) if v != doc_version and v not in HUB_VERSIONS]
    tags = release_tags(agentgateway_dir, older)
    present = {}
    for version in tags:
        found = names_in_release(agentgateway_dir, tags[version], names)
        if found is not None:
            present[version] = found
    unchecked = [v for v in older if v not in present]
    if unchecked:
        _warn(f"Could not check the release for {', '.join(unchecked)}. New rows stay off these versions.")
    excludes = {}
    for name in names:
        off = [v for v in older if name not in present.get(v, set())]
        off += [
            hub for hub, tracked in HUB_VERSIONS.items()
            if hub not in off and tracked != doc_version and (tracked in off or tracked not in older)
        ]
        excludes[name] = ",".join(off)
    return excludes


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


def sync(website_dir: str, agentgateway_dir: str, doc_version: str) -> bool:
    schema = os.path.join(agentgateway_dir, "schema", "tracing.md")
    if not os.path.isfile(schema):
        print(f"  → No {schema}; this agentgateway ref predates the tracing schema. Skipping.")
        return False
    page = os.path.join(website_dir, PAGE)
    with open(schema, encoding="utf-8") as f:
        generated = parse_generated(f.read())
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
        # A new upstream kind must not stop the other reference docs from being generated.
        names = ", ".join(n for n, _ in missing.pop(kind))
        _warn(f"Skipped {kind} attributes ({names}): no page section for this kind. Add it to NEW_SECTIONS in {os.path.basename(__file__)}.")

    emitted = {n for rows in generated.values() for n, _ in rows}
    stale = sorted(request_span_names(text) - emitted)

    added = 0
    if missing:
        names = [n for rows in missing.values() for n, _ in rows]
        text = add_rows(text, missing, exclude_lists(website_dir, agentgateway_dir, doc_version, names))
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
        print(f"  ✓ {PAGE} lists every attribute in {schema}")
    if stale:
        print(f"  ! Listed on the page but not emitted on the request span: {', '.join(stale)}")
    return True


def main() -> None:
    link_version = os.environ.get("LINK_VERSION", "").strip()
    doc_version = os.environ.get("DOC_VERSION", "").strip()
    website_dir = os.environ.get("WEBSITE_DIR", ".")
    agentgateway_dir = os.environ.get("AGENTGATEWAY_DIR", "agentgateway")
    if not doc_version:
        print("Error: DOC_VERSION must be set (e.g. 1.8.x)")
        sys.exit(1)
    current = in_development_version(website_dir)
    if doc_version != current:
        print(f"Skipping trace attributes for {link_version or doc_version}: only the in-development version ({current}) is synced.")
        return
    print(f"Syncing trace attributes for {doc_version} from {agentgateway_dir}")
    sync(website_dir, agentgateway_dir, doc_version)


if __name__ == "__main__":
    main()
