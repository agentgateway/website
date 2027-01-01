# agentgateway-dev/website Contribution Guide

## Getting Started

Required dependencies:

* `node.js` v18.18.2 or later
* Hugo Extended v0.160.1 to match CI
* Python 3.10 or later for the local version selector

To run a local preview:

1. `gh repo clone agentgateway/website`

2. `cd website`

3. `npm install`

4. Start the server with one of these commands:

   | Command | Builds |
   |---|---|
   | `make serve` | The doc versions listed under `params.versions` in `hugo.yaml`. Use this for most local work. |
   | `make serve VERSION=<linkVersion>` | Content for one listed version, such as `VERSION=main` or `VERSION=latest`. First run `make deps` in a Python virtual environment to install PyYAML. Links to skipped pages can break locally. |
   | `make serve NO_SEARCH=1` | Same as `make serve`, without the search index. The search box does nothing, but the build is faster. Combine with `VERSION=`. |
   | `make serve FULL=1` or `hugo server` | Both skip the local version filter. The `ignoreFiles` rule in `hugo.yaml` still excludes frozen version directories such as `1.8.x`. |

5. [`http://localhost:1313`](http://localhost:1313)

## Framework tests

Rendered-HTML quality is checked by a shared Playwright harness that lives in
[solo-io/docs-theme-extras](https://github.com/solo-io/docs-theme-extras). The
harness asserts structural things (no shortcode delimiter leaks, no raw
markdown bleed, image alt text, tabs/mermaid/copy-md rendered correctly,
internal links resolve, etc.) against the built `public/` tree.

These are distinct from the doc tests (`make test-run`), which execute code
blocks against a cluster. Framework targets are prefixed `framework-test-*`.

### One-time setup

Clone `docs-theme-extras` as a sibling of this repo:

```sh
cd ../
git clone https://github.com/solo-io/docs-theme-extras.git
cd <agentgateway/website_clone_directory>
make framework-test-install   # ~1-3 min, ~120-180 MB
```

### If your clone lives somewhere else

The Makefile defaults to `FRAMEWORK_EXTRAS_DIR=../docs-theme-extras`. Override
it when your clone is at a different path. Three ways, pick whichever fits
your workflow:

```sh
# 1. Per-command (no shell state):
make framework-test-static FRAMEWORK_EXTRAS_DIR=/abs/path/to/docs-theme-extras

# 2. Exported for the shell session (all subsequent `make` calls pick it up):
export FRAMEWORK_EXTRAS_DIR=/abs/path/to/docs-theme-extras
make framework-test-static

# 3. Persistent: add the export to your ~/.zshrc (or ~/.bashrc).
```

The same variable works for `framework-test-install` and every other
`framework-test-*` target.

### Day-to-day

```sh
make framework-test-static          # fastest, no browser launch
make framework-test-browser         # chromium only (tabs, mermaid, copy-md, ...)
make framework-test-cross-browser   # chromium + firefox + webkit
make framework-test                 # full suite
make framework-test-report          # re-open the last HTML report
```

Each target builds the site first with `hugo --gc --minify`, then runs the
harness via `DOCS_TEST_CONFIG=./.docs-test.toml`. The HTML report auto-opens
after the run; Ctrl+C dismisses the report server. CI pins Hugo to 0.160.1 via
[`peaceiris/actions-hugo@v3`](https://github.com/peaceiris/actions-hugo).

### CI

The same harness runs on PRs via
[`.github/workflows/framework-tests.yml`](.github/workflows/framework-tests.yml),
which pins to the SHA of `docs-theme-extras` recorded in `go.mod` so layouts
and tests stay in lockstep.

## Contributors

We’d love to highlight the contributors and organizations behind agentgateway! 🌟 See
[CONTRIBUTING.md](CONTRIBUTING.md) for how to contribute to the project and how to add your
organization’s logo to the [homepage](https://agentgateway.dev/). Thank you for your support! 💖
