package main

import (
	"regexp"
	"strings"
	"testing"

	"gopkg.in/yaml.v3"
)

func TestObjectUnionLocations(t *testing.T) {
	for _, union := range []string{"oneOf", "anyOf"} {
		t.Run(union, func(t *testing.T) {
			var doc yaml.Node
			err := yaml.Unmarshal([]byte(`type: object
properties:
  location:
    description: Credential location
    anyOf:
      - $ref: '#/$defs/Location'
      - type: 'null'
$defs:
  Location:
    UNION:
      - type: object
        description: Read a header
        required: [header]
        properties:
          header:
            type: object
            required: [name]
            properties:
              name: {type: string}
              prefix: {type: string}
      - type: object
        description: Read a query parameter
        required: [queryParameter]
        properties:
          queryParameter:
            type: object
            required: [name]
            properties:
              name: {type: string}
      - type: object
        required: [cookie]
        properties:
          cookie: {type: string}
      - type: object
        required: [expression]
        properties:
          expression: {type: string}
`), &doc)
			if err != nil {
				t.Fatal(err)
			}
			root := doc.Content[0]
			// Switch the inner union while retaining the nullable outer anyOf.
			defs := getNode(decodeMapping(root), "$defs")
			location := getNode(decodeMapping(defs), "Location")
			location.Content[0].Value = union
			pm := toPropertyMapWithResolver(root, nil, &schemaResolver{root: root}, nil)
			loc := pm.props["location"]
			if loc.description != "Credential location" {
				t.Fatalf("description: %q", loc.description)
			}
			if loc.definition == nil || strings.Join(loc.definition.keys, ",") != "header,queryParameter,cookie,expression" {
				t.Fatalf("missing union variants: %+v", loc.definition)
			}
			for name, prop := range loc.definition.props {
				if prop.required {
					t.Errorf("alternative %s marked required", name)
				}
			}
			header := loc.definition.props["header"]
			if header.description != "Read a header" || !header.definition.props["name"].required || header.definition.props["prefix"].required {
				t.Fatalf("lost variant metadata: %+v", header)
			}
			html := renderWidget("Configuration schema", "", "", "Schema", pm, "test", nil)
			paths := expandedPaths(t, html)
			for _, name := range []string{"header.name", "queryParameter.name", "cookie", "expression"} {
				if !paths["location."+name] {
					t.Errorf("missing rendered path %s", name)
				}
			}
		})
	}
}

// The whole row is the disclosure control, so a field with children must be
// marked expandable on its row line as well as carrying the target on its type
// badge, and neither may render as already open. Rows without children must
// carry no marker at all, or clicking them would try to open nothing.
func TestRowDisclosure(t *testing.T) {
	var doc yaml.Node
	err := yaml.Unmarshal([]byte(`type: object
required: [spec]
properties:
  name:
    type: string
  spec:
    type: object
    properties:
      replicas: {type: integer}
`), &doc)
	if err != nil {
		t.Fatal(err)
	}
	root := doc.Content[0]
	pm := toPropertyMapWithResolver(root, nil, &schemaResolver{root: root}, nil)
	html := renderWidget("Configuration schema", "", "", "Schema", pm, "test", nil)

	for _, want := range []string{
		// The row line opens the same container the badge does. The row is only
		// marked expandable: the container is its next sibling, so repeating an
		// id here would cost bytes on every field for nothing.
		`data-ks-expandable><span class="ks-name-toggle"><span class="ks-name">spec</span>`,
		// Ids and aria-controls are added by the script when it clones the
		// level in, since one template is shared by every place it appears.
		`<button type="button" class="ks-type-toggle is-clickable" aria-expanded="false">`,
		`<div class="ks-children-container" data-ks-children-container data-ks-subtree="s0" hidden></div>`,
	} {
		if !strings.Contains(html, want) {
			t.Errorf("missing markup: %s", want)
		}
	}

	// A leaf row must stay inert: no marker, so the click only selects.
	if !strings.Contains(html, `<div class="ks-row-line" data-ks-panel="p0">`) {
		t.Error("leaf row line gained a children target")
	}

	// No glyph column: this change deliberately adds no visual affordance.
	for _, unwanted := range []string{"ks-expander", "ks-expander-spacer"} {
		if strings.Contains(html, unwanted) {
			t.Errorf("unexpected %s in output", unwanted)
		}
	}

	// Collapsed is the initial state, checked against the tree markup alone,
	// since the stylesheet and script carry these literals for their own reasons.
	markup := html
	if i := strings.Index(markup, "</style>"); i >= 0 {
		markup = markup[i:]
	}
	if i := strings.Index(markup, "<script"); i >= 0 {
		markup = markup[:i]
	}
	if strings.Contains(markup, `aria-expanded="true"`) {
		t.Error("a row rendered as already expanded")
	}
}

// A union variant that is not an object, and a property restated by more than
// one variant, both used to abandon the merge and cost the reader every
// alternative but one. `backendAuth` has both, which is how a field with ten
// alternatives rendered only `key`.
func TestUnionVariantsSurvive(t *testing.T) {
	parse := func(t *testing.T, src string) *propertyMap {
		t.Helper()
		var doc yaml.Node
		if err := yaml.Unmarshal([]byte(src), &doc); err != nil {
			t.Fatal(err)
		}
		root := doc.Content[0]
		return toPropertyMapWithResolver(root, nil, &schemaResolver{root: root}, nil)
	}
	keys := func(t *testing.T, pm *propertyMap) string {
		t.Helper()
		auth := pm.props["auth"]
		if auth.definition == nil {
			t.Fatal("auth has no definition")
		}
		return strings.Join(auth.definition.keys, ",")
	}

	// A serde unit variant serializes as the bare tag (`auth: copilot`), so its
	// schema is a scalar with a const. It is an alternative like any other.
	t.Run("unit variant becomes a named leaf", func(t *testing.T) {
		pm := parse(t, `type: object
properties:
  auth: {$ref: '#/$defs/Auth'}
$defs:
  Auth:
    oneOf:
      - type: object
        required: [key]
        properties: {key: {type: string}}
      - type: string
        const: copilot
        description: Authenticate to GitHub Copilot.
      - type: object
        required: [jwtSign]
        properties: {jwtSign: {type: object, properties: {alg: {type: string}}}}
`)
		if got := keys(t, pm); got != "key,copilot,jwtSign" {
			t.Fatalf("variants = %q, want key,copilot,jwtSign", got)
		}
		copilot := pm.props["auth"].definition.props["copilot"]
		if copilot.description != "Authenticate to GitHub Copilot." {
			t.Errorf("unit variant lost its description: %q", copilot.description)
		}
		html := renderWidget("Configuration schema", "", "", "Schema", pm, "test", nil)
		paths := expandedPaths(t, html)
		for _, want := range []string{"auth.key", "auth.copilot", "auth.jwtSign"} {
			if !paths[want] {
				t.Errorf("missing rendered path %s", want)
			}
		}
	})

	// A compat wrapper restates one property across variants. Identical
	// restatements are not ambiguous, so they must not cost the other variants.
	t.Run("identical repeat collapses", func(t *testing.T) {
		pm := parse(t, `type: object
properties:
  auth: {$ref: '#/$defs/Auth'}
$defs:
  Auth:
    anyOf:
      - type: object
        required: [key]
        properties: {key: {type: string}}
      - type: object
        required: [credentials]
        properties: {credentials: {type: array, items: {type: string}}}
      - type: object
        required: [credentials]
        properties: {credentials: {type: array, items: {type: string}}}
`)
		if got := keys(t, pm); got != "key,credentials" {
			t.Fatalf("variants = %q, want key,credentials", got)
		}
	})

	// A repeat that genuinely disagrees is a naming clash, not a reason to drop
	// the other variants: the fuller schema wins the name and the rest survive.
	// This is `backendAuth`, where the legacy `key: <value>` shorthand meets the
	// canonical `key: {value, location}`.
	t.Run("conflicting repeat keeps the fuller schema", func(t *testing.T) {
		pm := parse(t, `type: object
properties:
  auth: {$ref: '#/$defs/Auth'}
$defs:
  Auth:
    anyOf:
      - type: object
        required: [key]
        properties: {key: {type: string}}
      - type: object
        required: [key]
        properties:
          key:
            type: object
            properties:
              value: {type: string}
              location: {type: string}
      - type: object
        required: [jwtSign]
        properties: {jwtSign: {type: object, properties: {alg: {type: string}}}}
`)
		if got := keys(t, pm); got != "key,jwtSign" {
			t.Fatalf("variants = %q, want key,jwtSign", got)
		}
		key := pm.props["auth"].definition.props["key"]
		if key.definition == nil || strings.Join(key.definition.keys, ",") != "value,location" {
			t.Fatalf("clash kept the thinner schema: %+v", key.definition)
		}
	})

	// The remaining guard: a scalar with no const names nothing, so there is no
	// row to merge it into and the single-variant fallback still applies.
	t.Run("const-less scalar falls back", func(t *testing.T) {
		pm := parse(t, `type: object
properties:
  auth: {$ref: '#/$defs/Auth'}
$defs:
  Auth:
    oneOf:
      - type: string
      - type: object
        required: [key]
        properties: {key: {type: string}}
      - type: object
        required: [jwtSign]
        properties: {jwtSign: {type: string}}
`)
		if got := keys(t, pm); got != "key" {
			t.Fatalf("variants = %q, want the fallback's single variant", got)
		}
	})
}

// expandedPaths opens every level of a rendered widget the way its script
// does, by following each row's data-ks-subtree into the matching template,
// and returns every absolute field path. The paths are not in the markup
// itself, because a template is shared by every place its type appears.
func expandedPaths(t *testing.T, html string) map[string]bool {
	t.Helper()
	subtrees := map[string]string{}
	for _, m := range regexp.MustCompile(`(?s)<template data-ks-subtree="(s\d+)">(.*?)</template>`).FindAllStringSubmatch(html, -1) {
		subtrees[m[1]] = m[2]
	}
	root := regexp.MustCompile(`<div data-ks-tree-root data-ks-subtree="(s\d+)">`).FindStringSubmatch(html)
	if root == nil {
		t.Fatal("widget has no tree root")
	}
	nameRE := regexp.MustCompile(`<span class="ks-name">(.*?)</span>`)
	childRE := regexp.MustCompile(`data-ks-subtree="(s\d+)" hidden></div>`)
	paths := map[string]bool{}
	var walk func(id, prefix string, depth int)
	walk = func(id, prefix string, depth int) {
		if depth > 64 {
			t.Fatalf("subtree %s nests past 64 levels", id)
		}
		body, ok := subtrees[id]
		if !ok {
			t.Fatalf("row points at missing template %s", id)
		}
		for _, item := range strings.Split(body, `<li class="ks-row">`)[1:] {
			name := nameRE.FindStringSubmatch(item)
			if name == nil {
				t.Fatalf("row without a name in %s", id)
			}
			path := name[1]
			if prefix != "" {
				path = prefix + "." + path
			}
			paths[path] = true
			if child := childRE.FindStringSubmatch(item); child != nil {
				walk(child[1], path, depth+1)
			}
		}
	}
	walk(root[1], "", 0)
	return paths
}

// A type reached from several places is emitted once. Writing it out at every
// place is what took the main-branch config schema past the 25 MiB file limit
// on Cloudflare Pages, so this is the property the templates exist for.
func TestSharedTypeRendersOnce(t *testing.T) {
	var doc yaml.Node
	err := yaml.Unmarshal([]byte(`type: object
properties:
  first: {$ref: '#/$defs/Policies'}
  second: {$ref: '#/$defs/Policies'}
  nested:
    type: object
    properties:
      third: {$ref: '#/$defs/Policies'}
$defs:
  Policies:
    type: object
    properties:
      retry:
        type: object
        properties:
          attempts: {type: integer}
`), &doc)
	if err != nil {
		t.Fatal(err)
	}
	root := doc.Content[0]
	pm := toPropertyMapWithResolver(root, nil, &schemaResolver{root: root}, nil)
	html := renderWidget("Configuration schema", "", "", "Schema", pm, "test", nil)

	if got := strings.Count(html, `<span class="ks-name">attempts</span>`); got != 1 {
		t.Errorf("shared type written %d times, want 1", got)
	}
	paths := expandedPaths(t, html)
	for _, want := range []string{"first.retry.attempts", "second.retry.attempts", "nested.third.retry.attempts"} {
		if !paths[want] {
			t.Errorf("missing expanded path %s", want)
		}
	}
}

// Documentation links are looked up by absolute path, so two places with the
// same shape but different links must not share a template, or one of them
// would show the other's links.
func TestPathSpecificDocsKeepTemplatesApart(t *testing.T) {
	var doc yaml.Node
	err := yaml.Unmarshal([]byte(`type: object
properties:
  first: {$ref: '#/$defs/Policies'}
  second: {$ref: '#/$defs/Policies'}
$defs:
  Policies:
    type: object
    properties:
      attempts: {type: integer}
`), &doc)
	if err != nil {
		t.Fatal(err)
	}
	root := doc.Content[0]
	pm := toPropertyMapWithResolver(root, nil, &schemaResolver{root: root}, nil)
	docs := map[string][]docLink{"first.attempts": {{label: "Retries", href: "/docs/retries/"}}}
	html := renderWidget("Configuration schema", "", "", "Schema", pm, "test", docs)

	if got := strings.Count(html, `<span class="ks-name">attempts</span>`); got != 2 {
		t.Fatalf("attempts written %d times, want 2 (one per set of links)", got)
	}
	if got := strings.Count(html, `/docs/retries/`); got != 1 {
		t.Errorf("doc link appears in %d panels, want 1", got)
	}
}
