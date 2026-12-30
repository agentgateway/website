---
name: New release
about: Update the docs for a minor version release
title: 'Doc release for version <x.x.x>'
labels: 'documentation'
assignees: ''

---

> [!CAUTION]  
> Don't open a doc release PR too early! The release PR makes changes to the doc directories that content is published in. Therefore, in-progress doc PRs can be impacted. If those PRs update mostly only reuse files in the assets/docs directory, the impact is probably not as large, but they might need to update version tags or the content/docs skeleton pages that call the reuse files. 

## Pre-release

- [ ] Confirm that the upgrade and release note pages are updated. Typically, this is a separate issue.
- [ ] Rotate the version directories in `content/docs/kubernetes` and `content/docs/standalone`. agentgateway publishes only `n` as `latest` and `n+1` as `main` in development.
  - Move the old `latest` to a frozen `<version>` directory, such as `1.5.x`. Keep it unzipped, because downstream docs read the frozen trees as source. The frozen directory is not built or published: the `ignoreFiles` pattern in `hugo.yaml` skips every numbered directory, so it needs no edit. Older standalone versions are kept as `<version>.zip`.
  - In `static/_redirects`, add one rule per section for the frozen version, next to the other frozen-version rules, such as `/docs/kubernetes/1.8.x* /docs/kubernetes/latest:splat?fromversion=1.8.x 301`. Without the rule, old links to that version return a 404 page.
  - Copy `main` to `latest`, and keep `main` for the next version. Copy only tracked files, such as with `git archive`, so that `.DS_Store` and other ignored files stay out.
  - In the new `latest` trees, rewrite `/docs/<section>/main/` to `/docs/<section>/latest/`. This covers `aliases`, `url` overrides, links, and front-matter comments that name the prefix without a trailing slash.
  - In the frozen `<version>` trees, rewrite `/docs/<section>/latest/` and `content/docs/<section>/latest/` to `<version>`, including links between the two frozen trees. The frozen trees are not built here, but downstream docs read them as source, so their links must name their own version. Leave absolute `agentgateway.dev` URLs as they are.
- [ ] For the _index.md pages of each version, update the version in the title. Move the PDF `outputs: [... "book"]` opt-in to the new `latest` pages, and remove it from the frozen `<version>` pages.
- [ ] In the `hugo.yaml` file, update the `versions` to include the new minor version as main and the previous main as latest. The previous latest leaves the list.
- [ ] Update the version conrefs in the `assets/agw-docs/versions` directory. Often, there is not a release for the next version, so you might have to use the same for latest and main.
- [ ] Add the release date and compatibility versions to the version table in `assets/agw-docs/pages/reference/versions.md`. Keep the rows of earlier versions.
- [ ] Update the version shortcodes to include the newest version. For example, if 2.2.x is the latest release, search for `version include-if="2.1.x"` to add `version include-if="2.2.x,2.1.x"`. Keep in mind that the include-if might start with different versions, like `include-if="2.0.x,2.1.x,2.2.x"` so do a few searches.
  - Example find and replacements for a hypothetical 2.8 release
    1. `"2.8.x,` > `"2.9.x,2.8.x,`
    2. `,2.8.x"` > `,2.8.x,2.9.x"`
    3. `"2.8.x"` > `"2.9.x,2.8.x"`
  - Keep retired version tokens in the lists, and keep content that is gated to retired versions. The archived directories and downstream docs, which remap upstream tokens to their own versions, still use them. Gate with upstream version tokens only.
  - A gate around a generated snippet must reuse each version's own copy. For example, `include-if="<main version>"` reuses `metrics-control-plane-main.md`, and each released version reuses its numbered snapshot, such as `metrics-control-plane-1.6.x.md`.
  - Check each `include-if="main"` and `exclude-if="main"` gate. Gates around development-build instructions stay. A gate that hides a feature until release must now show it in `latest`, so check the feature against the release tag, and change the gate to `exclude-if=` with the list of older versions.
- [ ] Search content for any hard-coded instances of the version, like `2.1`, as well as any retired versions, and update if needed. Example pages are upgrade, version skew, and reference pages.
- [ ] Pin the generated reference assets in `assets/agw-docs/pages/reference` to each version.
  - Refresh the moving `latest` assets from `main`: the `agctl`, `api`, `cel`, `configuration`, and `helm` directories, `api/api-latest.md`, and `snippets/metrics-control-plane-latest.md`.
  - Point the new `latest` trees at the `latest` assets instead of `main`.
  - Point the frozen `<version>` trees at frozen copies. The reference docs workflow already writes numbered `helm/<version>` and `metrics-control-plane-<version>.md` snapshots. Copy `agctl/latest` to `agctl/<version>` and `api/api-latest.md` to `api/api-<NN>x.md` yourself, before you refresh `latest`.
  - Do not add the frozen `<version>` to `$targets` in `content/docs/kubernetes/_content.gotmpl` or `content/docs/standalone/_content.gotmpl`. Frozen trees are not built, and a target makes the content adapter generate reference pages inside the unbuilt tree anyway. For the same reason, the frozen trees need no copies of the adapter inputs (`api/<version>/`, `cel/<version>/`, `configuration/<version>/`).
  - Run `python3 scripts/check_generated_asset_pins.py`.
  - Run `python3 scripts/normalize_doc_links.py --version <version> assets/agw-docs/pages/reference/helm/<version>/*.md` so that the frozen Helm reference links to its own docs.
- [ ] Pin the new `latest` trees to the agentgateway release tag, so that their example files, schema tables, and links stop following the agentgateway `main` branch: `python3 scripts/pin_agentgateway_git_refs.py --tag <tag> content/docs/kubernetes/latest content/docs/standalone/latest`. The script rewrites a URL only when its path exists at the tag, and lists the rest. The frozen `<version>` trees need nothing, because they were pinned when they were `latest`. Shared assets in `assets/agw-docs` serve every version, so the script leaves them on `main`. One shared page pins its tables by version instead: in `assets/agw-docs/pages/traffic-management/transformations/templating-language.md`, add a block for the frozen `<version>` with its tag to both tables, add `<version>` to the `exclude-if` list, and change the tag in the `exclude-if` block to the new release.
- [ ] Freeze the UI screenshots of the old `latest`, before you promote the `main` screenshots and before the screenshot workflow runs against the new release. Both steps overwrite the shared images in `assets/img/`. From the repo root, copy the images in the screenshot map to `assets/img/<version>/`, such as `assets/img/1.8.x/`:
  ```sh
  VERSION=<version>
  mkdir -p "assets/img/$VERSION"
  jq -r '.images[] | .light, .dark | strings' playwright/docs-image-map.json | sort -u | while read -r f; do
    if [ -f "$f" ]; then cp "$f" "assets/img/$VERSION/"; fi
  done
  ```
  The published site does not use these copies. They are for downstream docs that read the frozen trees as source. Those docs must be set up to look in `assets/img/<version>/`. Otherwise, they show the new UI.
- [ ] Promote the `main` UI screenshots: move `assets/img/main/*` over the shared `assets/img/` images, and remove `assets/img/main`. Check that no content references `img/main/` explicitly, because `reuse-image` renders nothing for a missing image.
- [ ] Restore retired URLs. Compare the `aliases` of the old `latest` trees with the new ones, and list the old `latest` pages that no longer exist. Add each missing URL as an alias, in both `latest` and `main` with that tree's own version segment.
- [ ] Build the site, and compare the old `latest` and `main` URLs and the broken internal links with a build of the commit before the release. Also compare each old `main` page with its new `latest` copy: count table rows and tab panels in the rendered page, without the `<script>` blocks. A difference means that a version gate behaves differently in `latest`.
- [ ] Open, review, and merge this release PR.

## Post-release

- [ ] Trigger the [reference docs workflow](https://github.com/agentgateway/website/actions/workflows/reference-docs.yaml).
- [ ] Merge in the autogenerated PR that the workflow created
- [ ] Verify that the docs are published
