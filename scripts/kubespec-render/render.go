// kubespec render — generate self-contained HTML widgets from either:
// 1) a Kubernetes CRD YAML file, or
// 2) a plain JSON Schema file (JSON or YAML).
//
// Entirely standalone: no dependency on the kubespec.dev project structure.
// Any valid CRD YAML file (apiVersion: apiextensions.k8s.io/v1) can be used.
// Any valid JSON Schema document can also be used directly.
//
// Usage:
//
//	go run render.go <schema.yaml|schema.json> [-output file.html] [-version v1]
//
// Examples:
//
//	go run render.go my-crd.yaml
//	go run render.go cert-manager.yaml -output cert-manager.html
//	go run render.go gateway-api-crds.yaml -version v1 -output httproute.html
//	go run render.go schema.json -output schema.html
//
// If the YAML contains multiple CRDs or multiple JSON Schema docs, each one is
// rendered and concatenated into the output. Use -version to restrict to a
// single schema version within each CRD.
//
// Run from the scripts/ directory:
//
//	cd scripts && go run render.go <schema.yaml|schema.json>
package main

import (
	"bytes"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"os"
	"path"
	"sort"
	"strconv"
	"strings"

	"gopkg.in/yaml.v3"
)

// ---------------------------------------------------------------------------
// Schema conversion
// ---------------------------------------------------------------------------

type propertyDef struct {
	description string
	propType    string
	required    bool
	isArray     bool
	validation  []validationItem
	definition  *propertyMap
}

type validationItem struct {
	label   string
	value   string
	isBlock bool
}

type docLink struct {
	label string
	href  string
}

type propertyMap struct {
	description string
	// ordered slice of (name, propertyDef) to preserve YAML key insertion order
	keys  []string
	props map[string]propertyDef
}

// schemaNode is a raw YAML node used to walk openAPIV3Schema while preserving
// map key order via yaml.Node's Content field.
func toPropertyMap(node *yaml.Node, parentRequired []string) *propertyMap {
	return toPropertyMapWithResolver(node, parentRequired, nil, nil)
}

func toPropertyMapWithResolver(node *yaml.Node, parentRequired []string, resolver *schemaResolver, visiting map[*yaml.Node]bool) *propertyMap {
	if node == nil {
		return &propertyMap{props: map[string]propertyDef{}}
	}
	if visiting == nil {
		visiting = map[*yaml.Node]bool{}
	}

	// Resolve aliases
	n := node
	if n.Kind == yaml.AliasNode {
		n = n.Alias
	}
	local := n
	n = resolveSchemaNode(n, resolver)
	if n.Kind != yaml.MappingNode {
		return &propertyMap{props: map[string]propertyDef{}}
	}

	// Build a flat map from the YAML mapping node (preserving key order)
	raw := decodeMapping(n)
	if resolver != nil {
		// JSON Schema allows siblings next to $ref; local keys take precedence.
		raw = mergeNodeMaps(decodeMapping(local), raw)
	}
	if visiting[n] {
		return &propertyMap{
			description: getString(raw, "description"),
			props:       map[string]propertyDef{},
		}
	}
	visiting[n] = true
	defer delete(visiting, n)

	pm := &propertyMap{
		description: getString(raw, "description"),
		props:       map[string]propertyDef{},
	}

	propsNode := getNode(raw, "properties")
	if propsNode == nil || propsNode.Kind != yaml.MappingNode {
		return pm
	}

	// Walk properties in declaration order (yaml.Node preserves it)
	for i := 0; i+1 < len(propsNode.Content); i += 2 {
		nameNode := propsNode.Content[i]
		propNode := propsNode.Content[i+1]
		name := nameNode.Value

		resolvedPropNode := resolveSchemaNode(resolveAlias(propNode), resolver)
		propRaw := decodeMapping(resolvedPropNode)
		if resolver != nil {
			propRaw = mergeNodeMaps(decodeMapping(resolveAlias(propNode)), propRaw)
		}
		propType := getTypeString(propRaw, "type")
		isArray := propType == "array"
		required := contains(parentRequired, name)
		var def *propertyMap

		if isArray {
			itemsNode := getNode(propRaw, "items")
			var itemType string
			if itemsNode != nil {
				resolvedItemsNode := resolveSchemaNode(resolveAlias(itemsNode), resolver)
				itemsRaw := decodeMapping(resolvedItemsNode)
				if resolver != nil {
					itemsRaw = mergeNodeMaps(decodeMapping(resolveAlias(itemsNode)), itemsRaw)
				}
				itemType = getTypeString(itemsRaw, "type")
				if itemType == "" {
					itemType = "object"
				}
				if getNode(itemsRaw, "properties") != nil {
					def = toPropertyMapWithResolver(itemsNode, getStringSlice(itemsRaw, "required"), resolver, visiting)
				}
			} else {
				itemType = "object"
			}
			propType = itemType + "[]"
		} else if getNode(propRaw, "properties") != nil {
			def = toPropertyMapWithResolver(propNode, getStringSlice(propRaw, "required"), resolver, visiting)
		} else if getBool(propRaw, "x-kubernetes-preserve-unknown-fields") {
			if propType == "" {
				propType = "object"
			}
		}

		pm.keys = append(pm.keys, name)
		pm.props[name] = propertyDef{
			description: getString(propRaw, "description"),
			propType:    propType,
			required:    required,
			isArray:     isArray,
			validation:  collectValidationItems(propRaw),
			definition:  def,
		}
	}

	// Externally-tagged enum variants serialize as a single-key object wrapper,
	// e.g. {"full": "..."} for HostRedirect::Full. schemars attaches the variant's
	// doc comment to the wrapper (this node's description) rather than to the inner
	// property, so the field would otherwise render as "No description". Surface the
	// wrapper description on the sole field when that field has none of its own.
	if pm.description != "" && len(pm.keys) == 1 {
		only := pm.keys[0]
		if p := pm.props[only]; p.description == "" {
			p.description = pm.description
			pm.props[only] = p
		}
	}

	return pm
}

// ---------------------------------------------------------------------------
// YAML node helpers
// ---------------------------------------------------------------------------

type nodeMap = map[string]*yaml.Node

type schemaResolver struct {
	root *yaml.Node
	// Synthesised union nodes, keyed by the node they were built from.
	//
	// LOAD-BEARING, not just a speed-up. toPropertyMapWithResolver guards against
	// a type that contains itself by pointer identity (`visiting[n]`), and a
	// merged union is a NEW node on every call, so without this each occurrence
	// looks unrelated and the guard never fires. Returning one node per source
	// keeps that guard working now that unions merge rather than collapse.
	merged map[*yaml.Node]*yaml.Node
}

func (r *schemaResolver) memoizeMerge(src, out *yaml.Node) *yaml.Node {
	if r == nil || src == nil {
		return out
	}
	if r.merged == nil {
		r.merged = map[*yaml.Node]*yaml.Node{}
	}
	r.merged[src] = out
	return out
}

func resolveAlias(n *yaml.Node) *yaml.Node {
	if n != nil && n.Kind == yaml.AliasNode {
		return n.Alias
	}
	return n
}

func decodeMapping(n *yaml.Node) nodeMap {
	m := nodeMap{}
	if n == nil || n.Kind != yaml.MappingNode {
		return m
	}
	for i := 0; i+1 < len(n.Content); i += 2 {
		m[n.Content[i].Value] = n.Content[i+1]
	}
	return m
}

func mergeNodeMaps(primary, secondary nodeMap) nodeMap {
	out := nodeMap{}
	for k, v := range secondary {
		out[k] = v
	}
	for k, v := range primary {
		out[k] = v
	}
	return out
}

func resolveSchemaNode(node *yaml.Node, resolver *schemaResolver) *yaml.Node {
	return resolveSchemaNodeWithState(resolveAlias(node), resolver, map[*yaml.Node]bool{}, 0)
}

// mergeObjectVariants exposes every externally tagged object alternative. Variant
// keys are alternatives, so none is individually required; requirements within
// each variant remain intact. Genuinely overlapping shapes retain the existing
// fallback, which keeps a single variant.
//
// Two shapes used to abandon the merge and cost the reader every variant but one.
// Both appear in `backendAuth`, which is why it rendered `key` alone out of ten
// alternatives:
//
//   - A serde unit variant serializes as the bare tag, so its schema is a scalar
//     with a `const` rather than an object (`backendAuth: copilot`). It is still
//     an alternative and now renders as a named leaf. A scalar with no `const`
//     names nothing, so those unions still fall back.
//   - A compat wrapper restates the same property across variants, sometimes
//     identically (`BackendAuthCompat` lists `credentials` twice) and sometimes
//     not (its legacy `key` shorthand against the canonical `key` object). A
//     repeat is a naming clash, not a reason to discard the other nine
//     alternatives, so it is now resolved in place: an identical restatement
//     collapses, and a genuine disagreement keeps the more specific schema.
//
// Merging can only ever ADD names, since the union of every variant's properties
// contains whatever single variant the fallback would have kept. So no shape
// renders fewer alternatives than before this change.
func mergeObjectVariants(alts *yaml.Node, resolver *schemaResolver, seen map[*yaml.Node]bool, depth int) *yaml.Node {
	props := &yaml.Node{Kind: yaml.MappingNode}
	byName := map[string]*yaml.Node{}
	count := 0
	for _, alt := range alts.Content {
		candidate := resolveSchemaNodeWithState(alt, resolver, seen, depth+1)
		raw := decodeMapping(candidate)
		if getTypeString(raw, "type") == "null" {
			continue
		}
		fields := getNode(raw, "properties")
		if fields == nil || fields.Kind != yaml.MappingNode || len(fields.Content) == 0 {
			tag := getString(raw, "const")
			if tag == "" {
				return nil
			}
			// The variant schema carries the type, the const and the description,
			// so reuse it as the leaf rather than synthesising one.
			if _, ok := byName[tag]; !ok {
				byName[tag] = candidate
				count++
				props.Content = append(props.Content, &yaml.Node{Kind: yaml.ScalarNode, Value: tag}, candidate)
			}
			continue
		}
		count++
		for i := 0; i+1 < len(fields.Content); i += 2 {
			name, value := fields.Content[i], fields.Content[i+1]
			if len(fields.Content) == 2 && getString(decodeMapping(value), "description") == "" {
				if desc := getNode(raw, "description"); desc != nil {
					copyValue := *value
					copyValue.Content = append(append([]*yaml.Node{}, value.Content...), &yaml.Node{Kind: yaml.ScalarNode, Value: "description"}, desc)
					value = &copyValue
				}
			}
			if prev, ok := byName[name.Value]; ok {
				if sameSchemaNode(prev, value) {
					continue
				}
				// Two spellings of one field, such as the legacy `key: <value>`
				// shorthand beside the canonical `key: {value, location}`. Keep
				// whichever describes more, so the row a reader expands is the
				// fuller one; the alternative is discarding every other variant.
				if specificity(value, resolver, seen, depth) <= specificity(prev, resolver, seen, depth) {
					continue
				}
				replaceProp(props, name.Value, value)
				byName[name.Value] = value
				continue
			}
			byName[name.Value] = value
			props.Content = append(props.Content, name, value)
		}
	}
	if count < 2 {
		return nil
	}
	return &yaml.Node{Kind: yaml.MappingNode, Content: []*yaml.Node{
		{Kind: yaml.ScalarNode, Value: "type"}, {Kind: yaml.ScalarNode, Value: "object"},
		{Kind: yaml.ScalarNode, Value: "properties"}, props,
	}}
}

// specificity ranks two spellings of one property name by how much shape they
// describe, so a clash keeps the fuller one. Counting resolved properties is
// enough to separate the cases that occur here and stays deterministic.
func specificity(n *yaml.Node, resolver *schemaResolver, seen map[*yaml.Node]bool, depth int) int {
	resolved := resolveSchemaNodeWithState(n, resolver, seen, depth+1)
	fields := getNode(decodeMapping(resolved), "properties")
	if fields == nil || fields.Kind != yaml.MappingNode {
		return 0
	}
	return len(fields.Content) / 2
}

// replaceProp swaps the value of an already-appended property, keeping its
// position so the merged order still follows the order the variants declared.
func replaceProp(props *yaml.Node, name string, value *yaml.Node) {
	for i := 0; i+1 < len(props.Content); i += 2 {
		if props.Content[i].Value == name {
			props.Content[i+1] = value
			return
		}
	}
}

// sameSchemaNode reports whether two schema nodes describe the same thing.
// Serialising is enough here: these are small subtrees read from one document,
// and the alternative is hand-rolling a comparison over every node kind.
func sameSchemaNode(a, b *yaml.Node) bool {
	if a == b {
		return true
	}
	if a == nil || b == nil {
		return false
	}
	left, err := yaml.Marshal(a)
	if err != nil {
		return false
	}
	right, err := yaml.Marshal(b)
	if err != nil {
		return false
	}
	return bytes.Equal(left, right)
}

func resolveSchemaNodeWithState(node *yaml.Node, resolver *schemaResolver, seen map[*yaml.Node]bool, depth int) *yaml.Node {
	n := resolveAlias(node)
	if n == nil || resolver == nil {
		return n
	}
	if n.Kind != yaml.MappingNode {
		return n
	}
	if depth > 64 || seen[n] {
		return n
	}
	seen[n] = true
	defer delete(seen, n)

	raw := decodeMapping(n)

	// Resolve direct $ref chains first.
	if ref := getString(raw, "$ref"); ref != "" {
		resolved := resolver.resolveRef(ref)
		if resolved != nil {
			return resolveSchemaNodeWithState(resolved, resolver, seen, depth+1)
		}
	}

	// Combine disjoint object variants before falling back to the best non-null
	// branch for nullable or mixed scalar/object unions.
	//
	// KNOWN GAP, deliberately left: a node carrying its own `properties` AND a
	// union keeps only the union, so `OAuthTokenExchangeAuth` renders the three
	// ways of addressing the token endpoint but not the thirteen fields declared
	// beside them. Folding the two together is correct and was measured, but
	// back when every path was written out inline, `backendAuth` alone occurred
	// ~361 times and the output went from 18 MB to 98 MB. Subtrees are now
	// interned (see subtreeRegistry), so each type costs its bytes once and this
	// is worth measuring again. The search index still holds one entry per path.
	if resolver != nil {
		if cached, ok := resolver.merged[n]; ok {
			return cached
		}
	}
	for _, key := range []string{"anyOf", "oneOf"} {
		alts := getNode(raw, key)
		if alts == nil || alts.Kind != yaml.SequenceNode {
			continue
		}
		if merged := mergeObjectVariants(alts, resolver, seen, depth); merged != nil {
			return resolver.memoizeMerge(n, merged)
		}
		best := (*yaml.Node)(nil)
		bestScore := -1
		for _, alt := range alts.Content {
			candidate := resolveSchemaNodeWithState(alt, resolver, seen, depth+1)
			if candidate == nil || candidate.Kind != yaml.MappingNode {
				continue
			}
			candidateRaw := decodeMapping(candidate)
			t := getTypeString(candidateRaw, "type")
			if t == "null" {
				continue
			}
			score := 0
			if getNode(candidateRaw, "properties") != nil {
				score += 4
			}
			if getNode(candidateRaw, "items") != nil {
				score += 3
			}
			if t != "" {
				score += 2
			}
			if getString(candidateRaw, "$ref") != "" {
				score++
			}
			if score > bestScore {
				bestScore = score
				best = candidate
			}
		}
		if best != nil {
			return resolver.memoizeMerge(n, best)
		}
	}

	// allOf usually composes multiple schemas; for rendering we pick the first
	// branch that contributes concrete shape information.
	allOf := getNode(raw, "allOf")
	if allOf != nil && allOf.Kind == yaml.SequenceNode {
		for _, alt := range allOf.Content {
			candidate := resolveSchemaNodeWithState(alt, resolver, seen, depth+1)
			if candidate == nil || candidate.Kind != yaml.MappingNode {
				continue
			}
			candidateRaw := decodeMapping(candidate)
			if getNode(candidateRaw, "properties") != nil || getNode(candidateRaw, "items") != nil || getTypeString(candidateRaw, "type") != "" {
				return candidate
			}
		}
	}

	return n
}

func (r *schemaResolver) resolveRef(ref string) *yaml.Node {
	if r == nil || r.root == nil || ref == "" {
		return nil
	}
	if !strings.HasPrefix(ref, "#") {
		// External refs are intentionally not resolved in this standalone script.
		return nil
	}

	n := r.root
	if n.Kind == yaml.DocumentNode && len(n.Content) > 0 {
		n = n.Content[0]
	}
	if ref == "#" {
		return resolveAlias(n)
	}
	if !strings.HasPrefix(ref, "#/") {
		return nil
	}

	cur := resolveAlias(n)
	for _, token := range strings.Split(ref[2:], "/") {
		key := decodeJSONPointerToken(token)
		switch cur.Kind {
		case yaml.MappingNode:
			next := (*yaml.Node)(nil)
			for i := 0; i+1 < len(cur.Content); i += 2 {
				if cur.Content[i].Value == key {
					next = cur.Content[i+1]
					break
				}
			}
			if next == nil {
				return nil
			}
			cur = resolveAlias(next)
		case yaml.SequenceNode:
			idx, err := strconv.Atoi(key)
			if err != nil || idx < 0 || idx >= len(cur.Content) {
				return nil
			}
			cur = resolveAlias(cur.Content[idx])
		default:
			return nil
		}
	}
	return cur
}

func decodeJSONPointerToken(token string) string {
	token = strings.ReplaceAll(token, "~1", "/")
	token = strings.ReplaceAll(token, "~0", "~")
	return token
}

func getNode(m nodeMap, key string) *yaml.Node {
	if v, ok := m[key]; ok {
		return resolveAlias(v)
	}
	return nil
}

func getString(m nodeMap, key string) string {
	n := getNode(m, key)
	if n != nil && (n.Kind == yaml.ScalarNode) {
		return n.Value
	}
	return ""
}

func getTypeString(m nodeMap, key string) string {
	n := getNode(m, key)
	if n == nil {
		return ""
	}
	if n.Kind == yaml.ScalarNode {
		return n.Value
	}
	if n.Kind != yaml.SequenceNode {
		return ""
	}

	var types []string
	for _, item := range n.Content {
		if item.Kind != yaml.ScalarNode {
			continue
		}
		t := item.Value
		if t == "null" {
			continue
		}
		types = append(types, t)
	}
	if len(types) == 0 {
		for _, item := range n.Content {
			if item.Kind == yaml.ScalarNode {
				return item.Value
			}
		}
		return ""
	}
	return strings.Join(types, "|")
}

func getBool(m nodeMap, key string) bool {
	n := getNode(m, key)
	if n != nil && n.Kind == yaml.ScalarNode {
		return n.Value == "true"
	}
	return false
}

func getStringSlice(m nodeMap, key string) []string {
	n := getNode(m, key)
	if n == nil || n.Kind != yaml.SequenceNode {
		return nil
	}
	var result []string
	for _, item := range n.Content {
		if item.Kind == yaml.ScalarNode {
			result = append(result, item.Value)
		}
	}
	return result
}

func getNodeScalarString(n *yaml.Node) string {
	n = resolveAlias(n)
	if n == nil {
		return ""
	}
	if n.Kind == yaml.ScalarNode {
		return n.Value
	}
	out, err := yaml.Marshal(n)
	if err != nil {
		return ""
	}
	return strings.TrimSpace(string(out))
}

func getSequenceScalarStrings(m nodeMap, key string) []string {
	n := getNode(m, key)
	if n == nil || n.Kind != yaml.SequenceNode {
		return nil
	}
	var values []string
	for _, item := range n.Content {
		value := getNodeScalarString(item)
		if value != "" {
			values = append(values, value)
		}
	}
	return values
}

func appendValidationItem(items []validationItem, label, value string, isBlock bool) []validationItem {
	if strings.TrimSpace(value) == "" {
		return items
	}
	return append(items, validationItem{label: label, value: value, isBlock: isBlock})
}

func appendScalarValidation(items []validationItem, raw nodeMap, key, label string) []validationItem {
	return appendValidationItem(items, label, getNodeScalarString(getNode(raw, key)), false)
}

func collectValidationItems(raw nodeMap) []validationItem {
	var items []validationItem

	if values := getSequenceScalarStrings(raw, "enum"); len(values) > 0 {
		items = appendValidationItem(items, "Enum", strings.Join(values, ", "), false)
	}
	items = appendScalarValidation(items, raw, "const", "Const")
	items = appendScalarValidation(items, raw, "default", "Default")
	items = appendScalarValidation(items, raw, "format", "Format")
	items = appendScalarValidation(items, raw, "pattern", "Pattern")
	items = appendScalarValidation(items, raw, "multipleOf", "Multiple of")
	items = appendScalarValidation(items, raw, "minLength", "Min length")
	items = appendScalarValidation(items, raw, "maxLength", "Max length")
	items = appendScalarValidation(items, raw, "minItems", "Min items")
	items = appendScalarValidation(items, raw, "maxItems", "Max items")
	items = appendScalarValidation(items, raw, "uniqueItems", "Unique items")
	items = appendScalarValidation(items, raw, "minProperties", "Min properties")
	items = appendScalarValidation(items, raw, "maxProperties", "Max properties")
	items = appendScalarValidation(items, raw, "nullable", "Nullable")
	items = appendScalarValidation(items, raw, "x-kubernetes-int-or-string", "Int or string")
	items = appendScalarValidation(items, raw, "x-kubernetes-preserve-unknown-fields", "Preserve unknown fields")
	items = appendScalarValidation(items, raw, "x-kubernetes-list-type", "List type")
	items = appendScalarValidation(items, raw, "x-kubernetes-map-type", "Map type")

	minimum := getNodeScalarString(getNode(raw, "minimum"))
	switch getNodeScalarString(getNode(raw, "exclusiveMinimum")) {
	case "true":
		if minimum != "" {
			items = appendValidationItem(items, "Minimum", "> "+minimum, false)
		}
	case "":
		items = appendValidationItem(items, "Minimum", minimum, false)
	default:
		items = appendValidationItem(items, "Exclusive minimum", getNodeScalarString(getNode(raw, "exclusiveMinimum")), false)
		if minimum != "" {
			items = appendValidationItem(items, "Minimum", minimum, false)
		}
	}

	maximum := getNodeScalarString(getNode(raw, "maximum"))
	switch getNodeScalarString(getNode(raw, "exclusiveMaximum")) {
	case "true":
		if maximum != "" {
			items = appendValidationItem(items, "Maximum", "< "+maximum, false)
		}
	case "":
		items = appendValidationItem(items, "Maximum", maximum, false)
	default:
		items = appendValidationItem(items, "Exclusive maximum", getNodeScalarString(getNode(raw, "exclusiveMaximum")), false)
		if maximum != "" {
			items = appendValidationItem(items, "Maximum", maximum, false)
		}
	}

	if values := getSequenceScalarStrings(raw, "x-kubernetes-list-map-keys"); len(values) > 0 {
		items = appendValidationItem(items, "List map keys", strings.Join(values, ", "), false)
	}

	validations := getNode(raw, "x-kubernetes-validations")
	if validations != nil && validations.Kind == yaml.SequenceNode {
		for _, item := range validations.Content {
			m := decodeMapping(resolveAlias(item))
			message := getString(m, "message")
			items = appendValidationItem(items, "Rule", message, true)
		}
	}

	return items
}

func contains(slice []string, s string) bool {
	for _, v := range slice {
		if v == s {
			return true
		}
	}
	return false
}

func renderValidationDetails(items []validationItem) string {
	if len(items) == 0 {
		return ""
	}
	var b strings.Builder
	b.WriteString(`<details class="ks-validation"><summary class="ks-validation-summary">Validation</summary><div class="ks-validation-body">`)
	for _, item := range items {
		b.WriteString(`<div class="ks-validation-item">`)
		fmt.Fprintf(&b, `<span class="ks-validation-label">%s</span>`, esc(item.label))
		if item.isBlock || strings.Contains(item.value, "\n") {
			fmt.Fprintf(&b, `<div class="ks-validation-value ks-validation-value-block">%s</div>`, esc(item.value))
		} else {
			fmt.Fprintf(&b, `<span class="ks-validation-value">%s</span>`, esc(item.value))
		}
		b.WriteString(`</div>`)
	}
	b.WriteString(`</div></details>`)
	return b.String()
}

func renderDocumentationDetails(links []docLink) string {
	if len(links) == 0 {
		return ""
	}
	var b strings.Builder
	fmt.Fprintf(&b, `<details class="ks-validation ks-documentation"><summary class="ks-validation-summary">Documentation References (%d)</summary><div class="ks-validation-body">`, len(links))
	for _, link := range links {
		b.WriteString(`<div class="ks-doc-link-row">`)
		fmt.Fprintf(&b, `<a class="ks-doc-link" href="%s">%s</a>`, esc(link.href), esc(link.label))
		b.WriteString(`</div>`)
	}
	b.WriteString(`</div></details>`)
	return b.String()
}

func renderInlineRichText(text string) string {
	var b strings.Builder
	for i := 0; i < len(text); {
		switch {
		case strings.HasPrefix(text[i:], "`"):
			end := strings.Index(text[i+1:], "`")
			if end < 0 {
				b.WriteString(esc(text[i:]))
				return b.String()
			}
			end += i + 1
			fmt.Fprintf(&b, `<code class="ks-inline-code">%s</code>`, esc(text[i+1:end]))
			i = end + 1
		case strings.HasPrefix(text[i:], "**"):
			end := strings.Index(text[i+2:], "**")
			if end < 0 {
				b.WriteString(esc(text[i:]))
				return b.String()
			}
			end += i + 2
			fmt.Fprintf(&b, `<strong class="ks-strong">%s</strong>`, renderInlineRichText(text[i+2:end]))
			i = end + 2
		default:
			b.WriteString(esc(text[i : i+1]))
			i++
		}
	}
	return b.String()
}

func renderTextBlock(text string) string {
	text = strings.Trim(text, "\n")
	if strings.TrimSpace(text) == "" {
		return ""
	}
	lines := strings.Split(text, "\n")
	var blocks []string
	var paragraph []string

	flushParagraph := func() {
		if len(paragraph) == 0 {
			return
		}
		blocks = append(blocks, `<div class="ks-rich-block">`+strings.Join(paragraph, "<br />")+`</div>`)
		paragraph = nil
	}

	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" {
			flushParagraph()
			continue
		}
		if headingLevel, headingText, ok := parseHeadingLine(trimmed); ok {
			flushParagraph()
			blocks = append(blocks, fmt.Sprintf(
				`<div class="ks-rich-heading ks-rich-h%d">%s</div>`,
				headingLevel,
				renderInlineRichText(headingText),
			))
			continue
		}
		paragraph = append(paragraph, renderInlineRichText(line))
	}
	flushParagraph()

	return strings.Join(blocks, "")
}

func renderCodeBlock(code string) string {
	code = strings.Trim(code, "\n")
	if code == "" {
		return ""
	}
	var b strings.Builder
	b.WriteString(`<div class="ks-code-wrap">`)
	fmt.Fprintf(&b, `<pre class="ks-code-block"><code>%s</code></pre>`, esc(code))
	b.WriteString(`</div>`)
	return b.String()
}

func parseHeadingLine(line string) (int, string, bool) {
	level := 0
	for level < len(line) && level < 6 && line[level] == '#' {
		level++
	}
	if level == 0 || level >= len(line) || line[level] != ' ' {
		return 0, "", false
	}
	return level, strings.TrimSpace(line[level+1:]), true
}

func renderRichText(text string) string {
	text = strings.ReplaceAll(text, "\r\n", "\n")
	text = strings.ReplaceAll(text, "\r", "\n")
	if text == "" {
		return ""
	}

	var blocks []string
	var textLines []string
	var codeLines []string
	inCode := false

	flushText := func() {
		if block := renderTextBlock(strings.Join(textLines, "\n")); block != "" {
			blocks = append(blocks, block)
		}
		textLines = nil
	}
	flushCode := func() {
		if block := renderCodeBlock(strings.Join(codeLines, "\n")); block != "" {
			blocks = append(blocks, block)
		}
		codeLines = nil
	}

	for _, line := range strings.Split(text, "\n") {
		if strings.HasPrefix(line, "\t") {
			if !inCode {
				flushText()
				inCode = true
			}
			codeLines = append(codeLines, strings.TrimPrefix(line, "\t"))
			continue
		}
		if inCode {
			if strings.TrimSpace(line) == "" {
				codeLines = append(codeLines, "")
				continue
			}
			flushCode()
			inCode = false
		}
		textLines = append(textLines, line)
	}

	if inCode {
		flushCode()
	} else {
		flushText()
	}

	return strings.Join(blocks, "")
}

// renderFieldPanelBody builds the detail card for one field WITHOUT its path.
//
// The path is the only part of a panel that varies between two fields of the
// same shape, and it is already on the row as data-ks-path, so the widget fills
// it in when the panel is mounted. Everything else — type, required,
// description, validation, documentation links — depends on the shape alone,
// which lets identical bodies share one template. On the standalone config
// schema that is 713 distinct bodies for 28,725 fields.
func renderFieldPanelBody(prop propertyDef, isRequired bool, docs []docLink) string {
	var b strings.Builder
	b.WriteString(`<div class="ks-detail-card">`)
	b.WriteString(`<div class="ks-detail-path" data-ks-detail-path></div>`)
	b.WriteString(`<div class="ks-detail-meta-line">`)
	fmt.Fprintf(&b, `<span class="ks-detail-type %s">%s</span>`, typeClass(prop.propType, prop.definition != nil && len(prop.definition.keys) > 0), esc(prop.propType))
	if isRequired {
		b.WriteString(`<span class="ks-detail-required">Required</span>`)
	}
	b.WriteString(`</div>`)
	if prop.description != "" {
		fmt.Fprintf(&b, `<div class="ks-detail-desc">%s</div>`, renderRichText(prop.description))
	} else {
		b.WriteString(`<div class="ks-detail-empty">No description for this field.</div>`)
	}
	if validationHTML := renderValidationDetails(prop.validation); validationHTML != "" {
		b.WriteString(validationHTML)
	}
	if documentationHTML := renderDocumentationDetails(docs); documentationHTML != "" {
		b.WriteString(documentationHTML)
	}
	b.WriteString(`</div>`)
	return b.String()
}

// panelRegistry interns detail-card bodies so each distinct one is emitted once.
type panelRegistry struct {
	ids    map[string]string
	bodies []string
}

func newPanelRegistry() *panelRegistry {
	return &panelRegistry{ids: map[string]string{}}
}

// intern returns the template id for a body, emitting the body only the first
// time it is seen.
func (r *panelRegistry) intern(body string) string {
	if id, ok := r.ids[body]; ok {
		return id
	}
	id := fmt.Sprintf("p%d", len(r.bodies))
	r.ids[body] = id
	r.bodies = append(r.bodies, body)
	return id
}

func (r *panelRegistry) render() string {
	var b strings.Builder
	for i, body := range r.bodies {
		fmt.Fprintf(&b, `<template data-ks-field-panel="p%d">%s</template>`+"\n", i, body)
	}
	return b.String()
}

// ---------------------------------------------------------------------------
// HTML rendering
// ---------------------------------------------------------------------------

func esc(s string) string {
	s = strings.ReplaceAll(s, "&", "&amp;")
	s = strings.ReplaceAll(s, "<", "&lt;")
	s = strings.ReplaceAll(s, ">", "&gt;")
	s = strings.ReplaceAll(s, `"`, "&quot;")
	return s
}

func typeClass(propType string, hasChildren bool) string {
	if hasChildren {
		return "ks-type-complex"
	}
	base := strings.TrimSuffix(propType, "[]")
	switch base {
	case "string":
		return "ks-type-string"
	case "boolean":
		return "ks-type-boolean"
	case "integer", "number":
		return "ks-type-integer"
	case "object":
		return "ks-type-object"
	default:
		return "ks-type-other"
	}
}

// subtreeRegistry interns the markup of one level of the tree, so a type that
// is reached from many places is emitted once and cloned by the script when a
// reader opens it.
//
// The config schema needs this. A `$ref` resolves to a fresh copy of its type
// at every place it is used, so writing each subtree inline repeats the shared
// types (backend policies, backendAuth, callouts) thousands of times. That took
// the main-branch widget past 25 MiB, which is the largest file Cloudflare
// Pages accepts. Interned, each distinct subtree costs its bytes once.
//
// Rows inside a template carry no ids and no absolute paths, since one template
// is used at many paths. The script fills both in when it clones a template,
// and walks the templates to build the search index for rows not yet opened.
type subtreeRegistry struct {
	ids    map[string]string
	bodies []string
}

func newSubtreeRegistry() *subtreeRegistry {
	return &subtreeRegistry{ids: map[string]string{}}
}

func (r *subtreeRegistry) intern(body string) string {
	if id, ok := r.ids[body]; ok {
		return id
	}
	id := fmt.Sprintf("s%d", len(r.bodies))
	r.ids[body] = id
	r.bodies = append(r.bodies, body)
	return id
}

func (r *subtreeRegistry) render() string {
	var b strings.Builder
	for i, body := range r.bodies {
		fmt.Fprintf(&b, `<template data-ks-subtree="s%d">%s</template>`+"\n", i, body)
	}
	return b.String()
}

// renderSubtree renders one level of fields and returns the id of its
// template, or "" when the level has no fields. Children are rendered first,
// so two levels whose fields and descendants match produce the same markup and
// share one template.
//
// Everything that depends on the absolute path is resolved here and lands in
// the markup: whether a field is required (metadata.namespace on namespaced
// CRDs) and which documentation links its panel shows. Two places that differ
// in either render different markup, so they never share a template wrongly.
func renderSubtree(pm *propertyMap, scope string, level int, path string, docsByPath map[string][]docLink, panels *panelRegistry, subtrees *subtreeRegistry) string {
	if pm == nil || len(pm.keys) == 0 {
		return ""
	}

	var b strings.Builder
	nestedClass := ""
	if level > 0 {
		nestedClass = " ks-nested"
	}
	fmt.Fprintf(&b, `<ul class="ks-tree%s">`, nestedClass)

	for _, name := range pm.keys {
		prop := pm.props[name]
		propPath := path + "." + name
		searchPath := strings.TrimPrefix(propPath, ".")
		isRequired := prop.required || (scope == "Namespaced" && propPath == ".metadata.namespace")
		childID := ""
		if prop.definition != nil {
			childID = renderSubtree(prop.definition, scope, level+1, propPath, docsByPath, panels, subtrees)
		}
		hasChildren := childID != ""

		reqMark := ""
		if isRequired {
			reqMark = `<span class="ks-required" title="Required">*</span>`
		}
		typeCls := typeClass(prop.propType, hasChildren)
		typeHTML := fmt.Sprintf(`<span class="ks-type %s">%s</span>`, typeCls, esc(prop.propType))
		typeControl := fmt.Sprintf(`<span class="ks-type-toggle">%s</span>`, typeHTML)
		// A field with children is opened by clicking anywhere on its row, so the
		// row is marked expandable. The type badge stays a real button: it is
		// what keyboard users reach, and aria-expanded rides on it. The script
		// adds aria-controls when it gives the container an id.
		rowTarget := ""
		if hasChildren {
			typeControl = fmt.Sprintf(`<button type="button" class="ks-type-toggle is-clickable" aria-expanded="false">%s</button>`, typeHTML)
			rowTarget = " data-ks-expandable"
		}
		panelID := panels.intern(renderFieldPanelBody(prop, isRequired, docsByPath[normalizePath(searchPath)]))

		b.WriteString(`<li class="ks-row">`)
		fmt.Fprintf(&b, `<div class="ks-row-line" data-ks-panel="%s"%s>`, panelID, rowTarget)
		fmt.Fprintf(&b, `<span class="ks-name-toggle">%s<span class="ks-name">%s</span></span>`,
			reqMark, esc(name))
		b.WriteString(typeControl)
		b.WriteString(`</div>`)
		if hasChildren {
			// Empty until opened: the script clones the template into it.
			fmt.Fprintf(&b, `<div class="ks-children-container" data-ks-children-container data-ks-subtree="%s" hidden></div>`, childID)
		}
		b.WriteString("</li>")
	}

	b.WriteString("</ul>")
	return subtrees.intern(b.String())
}

const css = `.ks-schema {
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 14px;
  line-height: 1.5;
  color: #0f172a;
  max-width: 56rem;
}
.ks-schema,
.ks-schema * {
  box-sizing: border-box;
}
.ks-schema :where(div, span, ul, li, details, summary, input, button, a) {
  margin: 0;
  padding: 0;
  border: 0;
  font: inherit;
  line-height: inherit;
  color: inherit;
  letter-spacing: inherit;
  text-transform: none;
  text-decoration: none;
}
.ks-schema :where(ul, li) {
  list-style: none;
}
.ks-schema :where(pre, code) {
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  font: inherit;
  color: inherit;
  white-space: inherit;
  overflow: visible;
}
.ks-schema :where(button, input) {
  background: none;
}
.ks-schema [hidden] {
  display: none !important;
}
.ks-header { margin-bottom: 1rem; }
.ks-apiversion {
  font-size: 0.875rem;
  font-weight: 700;
  letter-spacing: 0.01em;
  color: #0f766e;
  margin-bottom: 0.4rem;
}
.ks-resource-desc {
  margin: 0.75rem 0 1rem;
  padding: 0.8rem 0.95rem;
  border-left: 4px solid #14b8a6;
  border-radius: 0.75rem;
  background: linear-gradient(135deg, #ecfeff 0%, #f8fafc 100%);
  font-size: 0.875rem;
  color: #164e63;
  line-height: 1.65;
  white-space: pre-wrap;
  max-width: 48rem;
  box-shadow: inset 0 0 0 1px rgba(20, 184, 166, 0.08);
}
.ks-rich-block + .ks-rich-block,
.ks-code-wrap + .ks-rich-block,
.ks-rich-block + .ks-code-wrap,
.ks-code-wrap + .ks-code-wrap,
.ks-rich-heading + .ks-rich-block,
.ks-rich-block + .ks-rich-heading,
.ks-rich-heading + .ks-code-wrap,
.ks-code-wrap + .ks-rich-heading,
.ks-rich-heading + .ks-rich-heading {
  margin-top: 0.7rem;
}
.ks-rich-heading {
  color: #0f172a;
  font-weight: 700;
  line-height: 1.3;
}
.ks-rich-h1 {
  font-size: 1.1rem;
}
.ks-rich-h2 {
  font-size: 1rem;
}
.ks-rich-h3 {
  font-size: 0.94rem;
}
.ks-rich-h4,
.ks-rich-h5,
.ks-rich-h6 {
  font-size: 0.88rem;
}
.ks-strong {
  font-weight: 700;
  color: #0f172a;
}
.ks-inline-code {
  display: inline-block;
  padding: 0.02rem 0.34rem;
  border-radius: 0.35rem;
  background: #e2e8f0;
  color: #0f172a;
  font-family: ui-monospace, "Cascadia Code", "Source Code Pro", Menlo, monospace;
  font-size: 0.92em;
}
.ks-code-wrap {
  border: 1px solid #dbe2ea;
  border-radius: 0.75rem;
  overflow: hidden;
  background: #f8fafc;
}
.ks-code-block {
  margin: 0;
  padding: 0.75rem 0.85rem;
  overflow-x: auto;
  white-space: pre;
  color: #0f172a;
  font-family: ui-monospace, "Cascadia Code", "Source Code Pro", Menlo, monospace;
  font-size: 0.78rem;
  line-height: 1.55;
}
.ks-search {
  position: relative;
  margin: 0.875rem 0 1rem;
  max-width: 32rem;
}
.ks-search-input {
  width: 100%;
  box-sizing: border-box;
  padding: 0.625rem 0.75rem;
  border: 1px solid #cbd5e1;
  border-radius: 0.65rem;
  background: #ffffff;
  color: #0f172a;
  font: inherit;
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06);
}
.ks-search-input::placeholder { color: #9ca3af; }
.ks-search-input:focus {
  outline: none;
  border-color: #0f766e;
  box-shadow: 0 0 0 3px rgba(20, 184, 166, 0.14);
}
.ks-search-results {
  position: absolute;
  top: calc(100% + 0.375rem);
  left: 0;
  right: 0;
  z-index: 20;
  padding: 0.375rem;
  border: 1px solid #cbd5e1;
  border-radius: 0.75rem;
  background: rgba(255, 255, 255, 0.98);
  box-shadow: 0 18px 40px rgba(15, 23, 42, 0.14);
  backdrop-filter: blur(8px);
}
.ks-search-results[hidden] { display: none; }
.ks-search-result {
  display: block;
  width: 100%;
  padding: 0.5rem 0.625rem;
  border: 0;
  border-radius: 0.5rem;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.ks-search-result:hover,
.ks-search-result.is-active { background: #ccfbf1; }
.ks-search-result-path {
  display: block;
  font-family: ui-monospace, "Cascadia Code", "Source Code Pro", Menlo, monospace;
  font-size: 0.8125rem;
  font-weight: 600;
  color: #0f172a;
}
.ks-search-result-type {
  display: block;
  margin-top: 0.125rem;
  font-size: 0.75rem;
  color: #475569;
}
.ks-search-empty {
  padding: 0.5rem 0.625rem;
  font-size: 0.8125rem;
  color: #475569;
}
.ks-layout {
  display: grid;
  grid-template-columns: minmax(0, 2.35fr) minmax(20rem, clamp(18rem, 24vw, 30rem));
  gap: 1.25rem;
  align-items: start;
}
.ks-tree-pane {
  min-width: 0;
  overflow-x: auto;
  overflow-y: visible;
  overscroll-behavior-x: contain;
}
.ks-detail-pane {
  position: sticky;
  top: var(--ks-sticky-top, 1rem);
  max-height: calc(100vh - var(--ks-sticky-top, 1rem) - 1rem);
  overflow: auto;
}
.ks-detail-card {
  padding: 0.9rem 1rem;
  border: 1px solid #dbe2ea;
  border-radius: 0.9rem;
  background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
  box-shadow: 0 14px 36px rgba(15, 23, 42, 0.08);
}
.ks-detail-path {
  font-family: ui-monospace, "Cascadia Code", "Source Code Pro", Menlo, monospace;
  font-size: 0.82rem;
  font-weight: 700;
  color: #0f172a;
  word-break: break-word;
}
.ks-detail-meta-line {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  align-items: center;
  margin-top: 0.55rem;
}
.ks-detail-type {
  display: inline-flex;
  align-items: center;
  padding: 0.16rem 0.5rem;
  border-radius: 999px;
  background: #eef2ff;
  font-size: 0.74rem;
  font-weight: 700;
}
.ks-detail-required {
  display: inline-flex;
  align-items: center;
  padding: 0.16rem 0.5rem;
  border-radius: 999px;
  background: #fff1f2;
  color: #be123c;
  font-size: 0.74rem;
  font-weight: 700;
}
.ks-detail-desc,
.ks-detail-empty {
  margin-top: 0.8rem;
  font-size: 0.82rem;
  line-height: 1.65;
  color: #334155;
  white-space: pre-wrap;
}
.ks-detail-empty {
  color: #64748b;
}
.ks-tree {
  list-style: none;
  margin: 0;
  padding: 0;
  font-family: ui-monospace, "Cascadia Code", "Source Code Pro", Menlo, monospace;
  font-size: 0.8125rem;
}
.ks-tree.ks-nested {
  margin-left: 0.5rem;
  padding-left: 0.3125rem;
  border-left: 2px solid #cbd5e1;
}
.ks-row { font-weight: 600; }
.ks-row + .ks-row { margin-top: 0.125rem; }
.ks-row-line {
  display: inline-flex;
  align-items: baseline;
  gap: 0.25rem;
  padding: 0.125rem 0.375rem;
  border-radius: 0.35rem;
  cursor: pointer;
}
.ks-row-line:hover { background: #f8fafc; }
.ks-row-line.is-active { background: #ccfbf1; }
.ks-row-line.ks-search-hit { background: #99f6e4; }
.ks-name-toggle,
.ks-type-toggle {
  display: inline-flex;
  align-items: baseline;
  gap: 0.25rem;
  padding: 0.125rem 0.25rem;
  border-radius: 0.25rem;
  background: transparent;
  cursor: default;
  user-select: none;
}
.ks-name-toggle.is-clickable,
.ks-type-toggle.is-clickable {
  cursor: pointer;
}
.ks-name-toggle.is-clickable:hover,
.ks-type-toggle.is-clickable:hover {
  background: #f0fdfa;
}
.ks-name { color: #0f172a; }
.ks-required {
  color: #e11d48;
  font-size: 0.6875rem;
  margin-right: 0.125rem;
  font-family: system-ui, sans-serif;
}
.ks-type { font-weight: 400; }
.ks-type-string  { color: #ea580c; }
.ks-type-boolean { color: #2563eb; }
.ks-type-integer { color: #0284c7; }
.ks-type-object  { color: #7c3aed; }
.ks-type-complex { color: #db2777; }
.ks-type-other   { color: #0f766e; }
.ks-validation {
  margin-top: 0.8rem;
  border-top: 1px solid #dbe2ea;
  padding-top: 0.65rem;
}
.ks-validation-summary {
  display: flex;
  align-items: center;
  padding: 0;
  cursor: pointer;
  list-style: none;
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: #64748b;
  user-select: none;
}
.ks-validation-summary:hover { color: #0f766e; }
.ks-validation-summary::before {
  content: "▸" !important;
  margin-right: 0.4rem;
  color: #94a3b8;
  transition: transform 120ms ease;
}
.ks-validation[open] > .ks-validation-summary::before {
  transform: rotate(90deg);
}
.ks-validation-body {
  padding-top: 0.45rem;
}
.ks-validation-item {
  display: grid;
  grid-template-columns: minmax(0, 7rem) minmax(0, 1fr);
  gap: 0.25rem 0.6rem;
  padding-top: 0.35rem;
}
.ks-validation-label {
  font-size: 0.68rem;
  font-weight: 600;
  color: #64748b;
}
.ks-validation-value {
  min-width: 0;
  font-size: 0.68rem;
  font-weight: 400;
  color: #334155;
  white-space: pre-wrap;
  word-break: break-word;
}
.ks-validation-value-block {
  margin: 0;
  font-family: inherit;
  background: transparent;
  border-radius: 0;
  padding: 0;
}
.ks-documentation {
  margin-top: 0.7rem;
}
.ks-doc-link-row + .ks-doc-link-row {
  margin-top: 0.35rem;
}
.ks-doc-link {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  font-size: 0.72rem;
  color: #0f766e;
  text-decoration: underline;
  text-decoration-color: rgba(15, 118, 110, 0.28);
  text-underline-offset: 0.14em;
  word-break: break-word;
}
.ks-doc-link:hover {
  color: #115e59;
  text-decoration-color: currentColor;
}
@media (max-width: 900px) {
  .ks-layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .ks-detail-pane {
    position: static;
  }
}

/* Dark mode: ks-dark is mirrored from html.dark by the widget script. */
.ks-schema.ks-dark { color: #e2e8f0; }
.ks-schema.ks-dark .ks-apiversion { color: #5eead4; }
.ks-schema.ks-dark .ks-resource-desc {
  background: linear-gradient(135deg, rgba(20, 184, 166, 0.10) 0%, rgba(15, 23, 42, 0.6) 100%);
  border-left-color: #2dd4bf;
  color: #cbd5e1;
  box-shadow: inset 0 0 0 1px rgba(45, 212, 191, 0.18);
}
.ks-schema.ks-dark .ks-rich-heading,
.ks-schema.ks-dark .ks-strong { color: #f1f5f9; }
.ks-schema.ks-dark .ks-inline-code {
  background: #334155;
  color: #f1f5f9;
}
.ks-schema.ks-dark .ks-code-wrap {
  background: #0f172a;
  border-color: #334155;
}
.ks-schema.ks-dark .ks-code-block { color: #e2e8f0; }
.ks-schema.ks-dark .ks-search-input {
  background: #1e293b;
  border-color: #334155;
  color: #f1f5f9;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
}
.ks-schema.ks-dark .ks-search-input::placeholder { color: #64748b; }
.ks-schema.ks-dark .ks-search-input:focus {
  border-color: #2dd4bf;
  box-shadow: 0 0 0 3px rgba(45, 212, 191, 0.22);
}
.ks-schema.ks-dark .ks-search-results {
  background: rgba(15, 23, 42, 0.98);
  border-color: #334155;
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.5);
}
.ks-schema.ks-dark .ks-search-result:hover,
.ks-schema.ks-dark .ks-search-result.is-active { background: #134e4a; }
.ks-schema.ks-dark .ks-search-result-path { color: #f1f5f9; }
.ks-schema.ks-dark .ks-search-result-type,
.ks-schema.ks-dark .ks-search-empty { color: #94a3b8; }
.ks-schema.ks-dark .ks-detail-card {
  background: linear-gradient(180deg, #1e293b 0%, #0f172a 100%);
  border-color: #334155;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.5);
}
.ks-schema.ks-dark .ks-detail-path { color: #f1f5f9; }
.ks-schema.ks-dark .ks-detail-type {
  background: #312e81;
  color: #c7d2fe;
}
.ks-schema.ks-dark .ks-detail-required {
  background: rgba(190, 18, 60, 0.25);
  color: #fda4af;
}
.ks-schema.ks-dark .ks-detail-desc { color: #cbd5e1; }
.ks-schema.ks-dark .ks-detail-empty { color: #94a3b8; }
.ks-schema.ks-dark .ks-tree.ks-nested { border-left-color: #334155; }
.ks-schema.ks-dark .ks-row-line:hover { background: #1e293b; }
.ks-schema.ks-dark .ks-row-line.is-active { background: #134e4a; }
.ks-schema.ks-dark .ks-row-line.ks-search-hit { background: #115e59; }
.ks-schema.ks-dark .ks-name-toggle.is-clickable:hover,
.ks-schema.ks-dark .ks-type-toggle.is-clickable:hover { background: #134e4a; }
.ks-schema.ks-dark .ks-name { color: #f1f5f9; }
.ks-schema.ks-dark .ks-required { color: #fb7185; }
.ks-schema.ks-dark .ks-type-string  { color: #fdba74; }
.ks-schema.ks-dark .ks-type-boolean { color: #93c5fd; }
.ks-schema.ks-dark .ks-type-integer { color: #7dd3fc; }
.ks-schema.ks-dark .ks-type-object  { color: #c4b5fd; }
.ks-schema.ks-dark .ks-type-complex { color: #f9a8d4; }
.ks-schema.ks-dark .ks-type-other   { color: #5eead4; }
.ks-schema.ks-dark .ks-validation { border-top-color: #334155; }
.ks-schema.ks-dark .ks-validation-summary { color: #94a3b8; }
.ks-schema.ks-dark .ks-validation-summary:hover { color: #5eead4; }
.ks-schema.ks-dark .ks-validation-summary::before { color: #64748b; }
.ks-schema.ks-dark .ks-validation-label { color: #94a3b8; }
.ks-schema.ks-dark .ks-validation-value { color: #cbd5e1; }
.ks-schema.ks-dark .ks-doc-link {
  color: #5eead4;
  text-decoration-color: rgba(94, 234, 212, 0.35);
}
.ks-schema.ks-dark .ks-doc-link:hover { color: #99f6e4; }
`

func renderSearchScript(hostID, templateID string) string {
	var b strings.Builder
	fmt.Fprintf(&b, `<script>
(() => {
  const host = document.getElementById(%s);
  const template = document.getElementById(%s);
  if (!host || !template || host.dataset.ksWidgetReady === "true") {
    return;
  }
  host.dataset.ksWidgetReady = "true";

  const shadow = host.shadowRoot || host.attachShadow({ mode: "open" });
  shadow.innerHTML = "";
  shadow.appendChild(template.content.cloneNode(true));

  const root = shadow.querySelector(".ks-schema");
  if (!root) {
    return;
  }

  // Dark mode sync: mirror Hextra's html.dark class onto the shadow root so
  // the encapsulated CSS can react. MutationObserver covers theme toggling.
  const docEl = document.documentElement;
  const syncDark = () => {
    root.classList.toggle("ks-dark", docEl.classList.contains("dark"));
  };
  syncDark();
  new MutationObserver(syncDark).observe(docEl, { attributes: true, attributeFilter: ["class"] });

  // The tree ships as one <template> per distinct level (data-ks-subtree), and
  // a level is cloned into the page only when a reader opens it. A type used in
  // many places is therefore sent once, not once per place.
  const subtreeByID = new Map();
  shadow.querySelectorAll("template[data-ks-subtree]").forEach((element) => {
    subtreeByID.set(element.getAttribute("data-ks-subtree"), element);
  });
  const panelTemplateByID = new Map();
  shadow.querySelectorAll("[data-ks-field-panel]").forEach((element) => {
    panelTemplateByID.set(element.getAttribute("data-ks-field-panel"), element);
  });
  const treeRoot = shadow.querySelector("[data-ks-tree-root]");
  const input = shadow.querySelector("[data-ks-search-input]");
  const results = shadow.querySelector("[data-ks-search-results]");
  const detailPanel = shadow.querySelector("[data-ks-active-panel]");
  if (!treeRoot || !input || !results) {
    return;
  }

  // The rows of one template, read once: the name, the type badge, and the
  // template of the level below, if any.
  const rowsBySubtree = new Map();
  function rowsOf(subtreeID) {
    let rows = rowsBySubtree.get(subtreeID);
    if (rows) {
      return rows;
    }
    rows = [];
    const template = subtreeByID.get(subtreeID);
    const list = template ? template.content.firstElementChild : null;
    if (list) {
      for (const item of list.children) {
        const line = item.firstElementChild;
        const name = line ? line.querySelector(".ks-name") : null;
        const badge = line ? line.querySelector(".ks-type") : null;
        const container = line ? line.nextElementSibling : null;
        rows.push({
          name: name ? name.textContent : "",
          propType: badge ? badge.textContent : "",
          child: container ? container.getAttribute("data-ks-subtree") || "" : "",
        });
      }
    }
    rowsBySubtree.set(subtreeID, rows);
    return rows;
  }

  // The search index walks the templates, so it covers every field whether or
  // not its level has been opened. Entries come out in tree order, so
  // entries[0] is still the first root field. The renderer only nests a type
  // inside itself once, so the walk ends.
  const entries = [];
  function indexSubtree(subtreeID, segments) {
    for (const row of rowsOf(subtreeID)) {
      const path = segments.concat(row.name);
      entries.push({ index: entries.length, path: path.join("."), segments: path, propType: row.propType });
      if (row.child) {
        indexSubtree(row.child, path);
      }
    }
  }
  indexSubtree(treeRoot.getAttribute("data-ks-subtree"), []);
  if (entries.length === 0) {
    return;
  }
  const entryByPath = new Map(entries.map((entry) => [normalize(entry.path), entry]));

  // Clones a level's template into its container the first time it is opened,
  // filling in what a shared template cannot carry: each row's absolute path
  // and the ids that tie a badge to the container it opens.
  let containerCounter = 0;
  function fillContainer(container) {
    if (!container || container.hasAttribute("data-ks-filled")) {
      return;
    }
    container.setAttribute("data-ks-filled", "");
    const template = subtreeByID.get(container.getAttribute("data-ks-subtree"));
    if (!template) {
      return;
    }
    const parentLine = container === treeRoot ? null : container.previousElementSibling;
    const parentPath = parentLine ? parentLine.getAttribute("data-ks-path") || "" : "";
    const fragment = template.content.cloneNode(true);
    const list = fragment.firstElementChild;
    if (list) {
      for (const item of list.children) {
        const line = item.firstElementChild;
        if (!line) {
          continue;
        }
        const name = line.querySelector(".ks-name");
        line.setAttribute("data-ks-path", (parentPath ? parentPath + "." : "") + (name ? name.textContent : ""));
        const child = line.nextElementSibling;
        const toggle = line.querySelector(".ks-type-toggle.is-clickable");
        if (child && toggle) {
          child.id = "c" + containerCounter;
          containerCounter += 1;
          toggle.setAttribute("aria-controls", child.id);
        }
      }
    }
    container.appendChild(fragment);
  }
  fillContainer(treeRoot);

  let matches = [];
  let activeIndex = -1;
  let highlightTimer = 0;
  let activeLine = null;

  function normalize(value) {
    return value.toLowerCase().trim().replace(/^\./, "");
  }

  function scoreSegment(query, target) {
    if (!query) {
      return 0;
    }
    let qi = 0;
    let score = 0;
    let streak = 0;
    let lastIndex = -1;
    for (let i = 0; i < target.length && qi < query.length; i += 1) {
      if (target[i] !== query[qi]) {
        continue;
      }
      score += 1;
      if (i === 0) {
        score += 12;
      }
      if (lastIndex === i - 1) {
        streak += 1;
        score += 8 + Math.min(streak, 4);
      } else {
        streak = 0;
      }
      lastIndex = i;
      qi += 1;
    }
    if (qi !== query.length) {
      return -1;
    }
    if (target.startsWith(query)) {
      score += 18;
    }
    return score - (target.length - query.length);
  }

  function fuzzyScore(query, target) {
    const queryParts = normalize(query).split(".").filter(Boolean);
    const targetParts = normalize(target).split(".").filter(Boolean);
    if (queryParts.length === 0) {
      return -1;
    }

    let total = 0;
    let searchFrom = 0;
    for (const queryPart of queryParts) {
      let bestIndex = -1;
      let bestScore = -1;
      for (let i = searchFrom; i < targetParts.length; i += 1) {
        const partScore = scoreSegment(queryPart, targetParts[i]);
        if (partScore > bestScore) {
          bestIndex = i;
          bestScore = partScore;
        }
        if (targetParts[i].startsWith(queryPart)) {
          break;
        }
      }
      if (bestIndex === -1 || bestScore < 0) {
        return -1;
      }
      total += bestScore;
      if (bestIndex === searchFrom) {
        total += 6;
      }
      searchFrom = bestIndex + 1;
    }

    const normalizedTarget = normalize(target);
    const normalizedQuery = normalize(query);
    if (normalizedTarget.startsWith(normalizedQuery)) {
      total += 24;
    }
    return total - Math.max(0, targetParts.length - queryParts.length);
  }

  function escapeHtml(value) {
    return value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function hideResults() {
    results.hidden = true;
    results.innerHTML = "";
    matches = [];
    activeIndex = -1;
  }

  function setActiveIndex(nextIndex) {
    activeIndex = nextIndex;
    const buttons = results.querySelectorAll("[data-ks-search-result]");
    buttons.forEach((button, index) => {
      button.classList.toggle("is-active", index === activeIndex);
    });
  }

  function renderMatches() {
    const query = input.value.trim();
    if (!query) {
      hideResults();
      return;
    }

    matches = entries
      .map((entry) => ({ ...entry, score: fuzzyScore(query, entry.path) }))
      .filter((entry) => entry.score >= 0)
      .sort((a, b) => b.score - a.score || a.path.length - b.path.length || a.path.localeCompare(b.path))
      .slice(0, 8);

    if (matches.length === 0) {
      results.innerHTML = '<div class="ks-search-empty">No matching fields</div>';
      results.hidden = false;
      activeIndex = -1;
      return;
    }

    results.innerHTML = matches.map((entry, index) => (
      '<button type="button" class="ks-search-result' + (index === 0 ? ' is-active' : '') + '" data-ks-search-result data-entry-index="' + entry.index + '">' +
        '<span class="ks-search-result-path">' + escapeHtml(entry.path) + '</span>' +
        '<span class="ks-search-result-type">' + escapeHtml(entry.propType || "field") + '</span>' +
      '</button>'
    )).join("");
    results.hidden = false;
    activeIndex = 0;
  }

  function clearHighlight() {
    shadow.querySelectorAll(".ks-search-hit").forEach((element) => {
      element.classList.remove("ks-search-hit");
    });
  }

  function setActiveNode(next, entry) {
    if (!next || !entry) {
      return;
    }
    if (activeLine) {
      activeLine.classList.remove("is-active");
    }
    next.classList.add("is-active");
    activeLine = next;
    if (detailPanel) {
      // Panels are shared by every field of the same shape, so the path is
      // filled in here from the row that was selected.
      const panelTemplate = panelTemplateByID.get(next.getAttribute("data-ks-panel"));
      if (panelTemplate) {
        const panel = panelTemplate.content.cloneNode(true);
        const pathSlot = panel.querySelector("[data-ks-detail-path]");
        if (pathSlot) {
          pathSlot.textContent = entry.path;
        }
        detailPanel.replaceChildren(panel);
      } else {
        detailPanel.replaceChildren();
      }
    }
  }

  // Single place that opens or closes a subtree, so the badge's aria-expanded
  // can never drift out of step with what the tree is actually showing. Every
  // path that changes visibility (row click, badge, ctrl-click, search, deep
  // links) goes through here. Opening is also what clones a level in.
  function setChildrenOpen(container, open) {
    if (!container) {
      return;
    }
    if (open) {
      fillContainer(container);
    }
    container.hidden = !open;
    const line = container.previousElementSibling;
    const toggle = line ? line.querySelector(".ks-type-toggle.is-clickable") : null;
    if (toggle) {
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    }
  }

  // Finds an entry's row, opening (and so cloning in) each level on the way.
  function revealEntry(entry) {
    let container = treeRoot;
    let line = null;
    for (let i = 0; i < entry.segments.length; i += 1) {
      if (i > 0) {
        const children = line.nextElementSibling;
        if (!children || !children.hasAttribute("data-ks-children-container")) {
          return null;
        }
        setChildrenOpen(children, true);
        container = children;
      }
      const list = container.firstElementChild;
      line = null;
      if (!list) {
        return null;
      }
      for (const item of list.children) {
        const candidate = item.firstElementChild;
        const name = candidate ? candidate.querySelector(".ks-name") : null;
        if (name && name.textContent === entry.segments[i]) {
          line = candidate;
          break;
        }
      }
      if (!line) {
        return null;
      }
    }
    return line;
  }

  function setHash(path) {
    const nextHash = "#" + encodeURIComponent(path);
    if (window.location.hash === nextHash) {
      return;
    }
    if (window.history && typeof window.history.replaceState === "function") {
      window.history.replaceState(null, "", nextHash);
      return;
    }
    window.location.hash = path;
  }

  function selectEntry(entry, options = {}) {
    const { updateHash = false, scroll = true } = options;
    const node = revealEntry(entry);
    if (!node) {
      return;
    }
    setActiveNode(node, entry);
    clearHighlight();
    node.classList.add("ks-search-hit");
    window.clearTimeout(highlightTimer);
    highlightTimer = window.setTimeout(clearHighlight, 1800);
    if (scroll) {
      node.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    input.value = entry.path;
    hideResults();
    if (updateHash) {
      setHash(entry.path);
    }
  }

  function selectHashTarget() {
    const rawHash = window.location.hash.replace(/^#/, "");
    if (!rawHash) {
      if (entries.length > 0) {
        selectEntry(entries[0], { scroll: false });
      }
      return;
    }
    const entry = entryByPath.get(normalize(decodeURIComponent(rawHash)));
    if (entry) {
      selectEntry(entry);
      return;
    }
    if (entries.length > 0) {
      selectEntry(entries[0], { scroll: false });
    }
  }

  // The containers directly below one container's rows.
  function childContainersOf(container) {
    const found = [];
    const list = container.firstElementChild;
    if (!list) {
      return found;
    }
    for (const item of list.children) {
      const line = item.firstElementChild;
      const children = line ? line.nextElementSibling : null;
      if (children && children.hasAttribute("data-ks-children-container")) {
        found.push(children);
      }
    }
    return found;
  }

  // An open container is always filled, so a closed one anywhere below shows
  // up before the walk reaches a level that was never cloned in.
  function hasClosedLevel(container) {
    if (container.hidden) {
      return true;
    }
    return childContainersOf(container).some(hasClosedLevel);
  }

  // Opening clones every level below in; closing only touches levels that
  // were ever opened, since the rest are closed already.
  function setSubtreeOpen(container, open) {
    if (!open && !container.hasAttribute("data-ks-filled")) {
      setChildrenOpen(container, false);
      return;
    }
    setChildrenOpen(container, open);
    childContainersOf(container).forEach((child) => setSubtreeOpen(child, open));
  }

  function toggleSubtree(control) {
    const line = control.closest(".ks-row-line");
    const container = line ? line.nextElementSibling : null;
    if (!container || !container.hasAttribute("data-ks-children-container")) {
      return;
    }
    setSubtreeOpen(container, hasClosedLevel(container));
  }

  input.addEventListener("input", renderMatches);
  input.addEventListener("focus", () => {
    if (input.value.trim()) {
      renderMatches();
    }
  });
  input.addEventListener("keydown", (event) => {
    if (results.hidden || matches.length === 0) {
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((activeIndex + 1) %% matches.length);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((activeIndex - 1 + matches.length) %% matches.length);
      return;
    }
    if (event.key === "Enter" && activeIndex >= 0) {
      event.preventDefault();
      selectEntry(matches[activeIndex]);
      return;
    }
    if (event.key === "Escape") {
      hideResults();
    }
  });

  results.addEventListener("mousedown", (event) => {
    event.preventDefault();
  });
  results.addEventListener("click", (event) => {
    const target = event.target;
    const button = target instanceof Element ? target.closest("[data-entry-index]") : null;
    if (!button) {
      return;
    }
    const entry = entries[Number(button.getAttribute("data-entry-index"))];
    if (entry) {
      selectEntry(entry);
    }
  });

  document.addEventListener("click", (event) => {
    if (!host.contains(event.target)) {
      hideResults();
    }
  });
  // One delegated listener, since rows are cloned in after this runs. A type
  // badge only opens or closes; the rest of a row also selects the field.
  root.addEventListener("click", (event) => {
    const target = event.target;
    const typeButton = target instanceof Element ? target.closest(".ks-type-toggle.is-clickable") : null;
    if (typeButton && root.contains(typeButton)) {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        toggleSubtree(typeButton);
        return;
      }
      const line = typeButton.closest(".ks-row-line");
      const children = line ? line.nextElementSibling : null;
      if (children && children.hasAttribute("data-ks-children-container")) {
        setChildrenOpen(children, children.hidden);
      }
      return;
    }
    if (target instanceof Element && target.closest("button")) {
      return;
    }
    const selectable = target instanceof Element ? target.closest(".ks-row-line") : null;
    if (!selectable || !root.contains(selectable)) {
      return;
    }
    const path = selectable.getAttribute("data-ks-path");
    if (!path) {
      return;
    }
    if (event.ctrlKey || event.metaKey) {
      return;
    }
    // Clicking the field itself opens or closes it. Selecting still happens, so
    // one click both reveals the children and puts the field in the detail pane.
    const children = selectable.nextElementSibling;
    if (children && children.hasAttribute("data-ks-children-container")) {
      setChildrenOpen(children, children.hidden);
    }
    setHash(path);
    const entry = entryByPath.get(normalize(path));
    if (entry) {
      selectEntry(entry, { scroll: false });
    }
  });
  window.addEventListener("hashchange", selectHashTarget);
  selectHashTarget();
})();
</script>`,
		strconv.Quote(hostID),
		strconv.Quote(templateID),
	)
	return b.String()
}

func renderWidget(kind, group, version, scope string, pm *propertyMap, widgetID string, docsByPath map[string][]docLink) string {
	apiVersion := version
	if group != "" {
		apiVersion = group + "/" + version
	}

	var b strings.Builder
	panels := newPanelRegistry()
	subtrees := newSubtreeRegistry()
	templateID := widgetID + "-template"
	fmt.Fprintf(&b, "<!-- kubespec widget: %s (%s) -->\n", esc(kind), esc(apiVersion))
	fmt.Fprintf(&b, `<div id="%s"></div>`+"\n", esc(widgetID))
	fmt.Fprintf(&b, `<template id="%s">`+"\n", esc(templateID))
	b.WriteString("<style>\n" + css + "\n</style>\n")
	b.WriteString(`<div class="ks-schema">` + "\n")
	b.WriteString(`<div class="ks-header">` + "\n")
	if apiVersion != "" {
		fmt.Fprintf(&b, `  <div class="ks-apiversion">%s</div>`+"\n", esc(apiVersion))
	}
	if pm.description != "" {
		fmt.Fprintf(&b, `  <div class="ks-resource-desc">%s</div>`+"\n", renderRichText(pm.description))
	}
	fmt.Fprintf(&b, `  <div class="ks-search"><input class="ks-search-input" type="search" placeholder="Search fields like spec.template.spec.containers" autocomplete="off" spellcheck="false" aria-label="Search schema fields" data-ks-search-input /><div class="ks-search-results" data-ks-search-results hidden></div></div>`+"\n")
	b.WriteString("</div>\n")
	b.WriteString(`<div class="ks-layout">` + "\n")
	b.WriteString(`<div class="ks-tree-pane">` + "\n")
	if rootID := renderSubtree(pm, scope, 0, "", docsByPath, panels, subtrees); rootID != "" {
		fmt.Fprintf(&b, `<div data-ks-tree-root data-ks-subtree="%s"></div>`+"\n", rootID)
	}
	b.WriteString(`</div>` + "\n")
	b.WriteString(`<aside class="ks-detail-pane"><div data-ks-active-panel></div></aside>` + "\n")
	b.WriteString(`</div>` + "\n")
	b.WriteString(subtrees.render())
	b.WriteString(panels.render())
	b.WriteString("\n")
	b.WriteString("</div>\n")
	b.WriteString("</template>\n")
	b.WriteString(renderSearchScript(widgetID, templateID) + "\n")

	// Embedded simplified markdown skeleton for Copy-as-Markdown extraction.
	// Hidden from browsers (HTML comment) and ignored by transform.HTMLToMarkdown.
	// Hugo partials extract content between the sentinel comments.
	b.WriteString("<!--ks-md-start\n")
	b.WriteString("## Field reference\n\n")
	if kind != "" {
		fmt.Fprintf(&b, "Kind: `%s`\n\n", kind)
	}
	if apiVersion != "" {
		fmt.Fprintf(&b, "API version: `%s`\n\n", apiVersion)
	}
	if scope != "" && scope != "Schema" {
		fmt.Fprintf(&b, "Scope: `%s`\n\n", scope)
	}
	b.WriteString("```text\n")
	renderMarkdownTree(pm, 0, &b)
	b.WriteString("```\n")
	b.WriteString("ks-md-end-->\n")

	return b.String()
}

// renderMarkdownTree writes a YAML-skeleton-style indented tree of fields.
// Each line is "<indent><name> <type>" with two spaces per nesting level.
func renderMarkdownTree(pm *propertyMap, depth int, b *strings.Builder) {
	if pm == nil {
		return
	}
	indent := strings.Repeat("  ", depth)
	for _, name := range pm.keys {
		prop := pm.props[name]
		t := prop.propType
		if t == "" {
			t = "object"
		}
		fmt.Fprintf(b, "%s%s %s\n", indent, name, t)
		if prop.definition != nil && len(prop.definition.keys) > 0 {
			renderMarkdownTree(prop.definition, depth+1, b)
		}
	}
}

// ---------------------------------------------------------------------------
// CRD YAML parsing
// ---------------------------------------------------------------------------

// crdDocument holds the raw yaml.Node for a single YAML document so that
// the openAPIV3Schema tree can be walked while preserving key insertion order.
type crdDocument struct {
	root *yaml.Node
}

func parseCRDDocuments(data []byte) ([]crdDocument, error) {
	dec := yaml.NewDecoder(strings.NewReader(string(data)))
	var docs []crdDocument
	for {
		var node yaml.Node
		err := dec.Decode(&node)
		if err == io.EOF {
			break
		}
		if err != nil {
			fmt.Fprintf(os.Stderr, "Warning: YAML parse error: %v\n", err)
			continue
		}
		docs = append(docs, crdDocument{root: &node})
	}
	return docs, nil
}

func (d crdDocument) mapping() nodeMap {
	n := d.root
	if n.Kind == yaml.DocumentNode && len(n.Content) > 0 {
		n = n.Content[0]
	}
	return decodeMapping(n)
}

func (d crdDocument) rootMappingNode() *yaml.Node {
	n := d.root
	if n.Kind == yaml.DocumentNode && len(n.Content) > 0 {
		n = n.Content[0]
	}
	return resolveAlias(n)
}

func isCRD(m nodeMap) bool {
	kind := getString(m, "kind")
	if kind != "CustomResourceDefinition" {
		return false
	}
	apiVer := getString(m, "apiVersion")
	return strings.HasPrefix(apiVer, "apiextensions.k8s.io/")
}

func looksLikeJSONSchema(m nodeMap) bool {
	if getString(m, "$schema") != "" {
		return true
	}
	if getNode(m, "properties") != nil {
		return true
	}
	if getNode(m, "$defs") != nil || getNode(m, "definitions") != nil {
		return true
	}
	if getNode(m, "allOf") != nil || getNode(m, "oneOf") != nil || getNode(m, "anyOf") != nil {
		return true
	}
	t := getTypeString(m, "type")
	return t != "" && (getString(m, "title") != "" || getNode(m, "required") != nil)
}

func renderJSONSchemaWidget(doc crdDocument, widgetID string, titleOverride string, docsByPath map[string][]docLink) (string, bool) {
	m := doc.mapping()
	if !looksLikeJSONSchema(m) {
		return "", false
	}

	title := getString(m, "title")
	if title == "" {
		title = "JSON Schema"
	}
	schemaVersion := getString(m, "$schema")
	if schemaVersion == "" {
		schemaVersion = "json-schema"
	}
	required := getStringSlice(m, "required")

	root := doc.rootMappingNode()
	if root == nil || root.Kind != yaml.MappingNode {
		return "", false
	}
	pm := toPropertyMapWithResolver(root, required, &schemaResolver{root: root}, nil)
	if title == "LocalConfig" || titleOverride == "Configuration schema" {
		preferRootKeys(pm, []string{"config", "frontendPolicies", "binds", "llm", "mcp"})
	}

	// When a title override is provided, use it and suppress the root description
	// and $schema URL (which are often internal implementation details, e.g. Rust doc comments).
	if titleOverride != "" {
		title = titleOverride
		schemaVersion = ""
		pm.description = ""
	}

	return renderWidget(title, "", schemaVersion, "Schema", pm, widgetID, docsByPath), true
}

func preferRootKeys(pm *propertyMap, preferred []string) {
	if pm == nil || len(pm.keys) == 0 {
		return
	}
	seen := map[string]bool{}
	next := make([]string, 0, len(pm.keys))
	for _, key := range preferred {
		if _, ok := pm.props[key]; ok {
			next = append(next, key)
			seen[key] = true
		}
	}
	for _, key := range pm.keys {
		if !seen[key] {
			next = append(next, key)
		}
	}
	pm.keys = next
}

func normalizePath(value string) string {
	return strings.ToLower(strings.TrimSpace(strings.TrimPrefix(value, ".")))
}

func docHref(raw string) string {
	if raw == "" {
		return ""
	}
	if suffix := docKubernetesSuffix(raw); suffix != "" {
		return "../../../" + suffix + "/"
	}
	if strings.HasPrefix(raw, "http://") || strings.HasPrefix(raw, "https://") || strings.HasPrefix(raw, "/") || strings.HasPrefix(raw, "#") {
		return raw
	}
	trimmed := strings.TrimPrefix(raw, "./")
	switch {
	case strings.HasSuffix(trimmed, "/index.html"):
		trimmed = strings.TrimSuffix(trimmed, "index.html")
	case strings.HasSuffix(trimmed, ".html"):
		trimmed = strings.TrimSuffix(trimmed, ".html")
	}
	return "/" + strings.TrimLeft(trimmed, "/")
}

func docLabel(raw string) string {
	if suffix := docKubernetesSuffix(raw); suffix != "" {
		return suffix
	}
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}
	trimmed = strings.TrimSuffix(trimmed, "index.html")
	trimmed = strings.TrimSuffix(trimmed, ".html")
	trimmed = strings.Trim(trimmed, "/")
	if trimmed == "" {
		return raw
	}
	return path.Clean(trimmed)
}

func docKubernetesSuffix(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}
	trimmed = strings.TrimPrefix(trimmed, "./")
	trimmed = strings.TrimPrefix(trimmed, "/")
	trimmed = strings.TrimPrefix(trimmed, "content/")
	trimmed = strings.TrimPrefix(trimmed, "public/")
	trimmed = strings.TrimSuffix(trimmed, "/index.html")
	trimmed = strings.TrimSuffix(trimmed, "/index.md")
	trimmed = strings.TrimSuffix(trimmed, ".html")
	trimmed = strings.TrimSuffix(trimmed, ".md")

	parts := strings.Split(path.Clean(trimmed), "/")
	for i := 0; i+3 < len(parts); i++ {
		if parts[i] != "docs" || parts[i+1] != "kubernetes" {
			continue
		}
		version := parts[i+2]
		if version == "" {
			return ""
		}
		suffix := strings.Join(parts[i+3:], "/")
		if suffix == "." || suffix == "" {
			return ""
		}
		return suffix
	}
	return ""
}

func parseDocsIndexFile(filename string) (map[string][]docLink, error) {
	if strings.TrimSpace(filename) == "" {
		return nil, nil
	}
	data, err := os.ReadFile(filename)
	if err != nil {
		return nil, err
	}
	var raw map[string][]string
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, err
	}

	docsByPath := map[string][]docLink{}
	seen := map[string]map[string]bool{}
	for source, paths := range raw {
		href := docHref(source)
		label := docLabel(source)
		if href == "" || label == "" {
			continue
		}
		for _, schemaPath := range paths {
			key := normalizePath(schemaPath)
			if key == "" {
				continue
			}
			if seen[key] == nil {
				seen[key] = map[string]bool{}
			}
			if seen[key][href] {
				continue
			}
			seen[key][href] = true
			docsByPath[key] = append(docsByPath[key], docLink{
				label: label,
				href:  href,
			})
		}
	}
	for key := range docsByPath {
		sort.Slice(docsByPath[key], func(i, j int) bool {
			if docsByPath[key][i].label == docsByPath[key][j].label {
				return docsByPath[key][i].href < docsByPath[key][j].href
			}
			return docsByPath[key][i].label < docsByPath[key][j].label
		})
	}

	return docsByPath, nil
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

func main() {
	outputFile := flag.String("output", "", "Write output to `FILE` instead of stdout")
	docsFile := flag.String("docs", "", "Optional JSON `FILE` mapping documentation pages to schema paths")
	versionFilter := flag.String("version", "", "Only render a specific schema `VERSION` (e.g. v1)")
	titleOverride := flag.String("title", "", "Override the widget title (suppresses root schema description when set)")
	flag.Usage = func() {
		fmt.Fprintf(os.Stderr,
			"Usage: go run render.go [flags] <schema.yaml|schema.json>\n\n"+
				"Flags:\n")
		flag.PrintDefaults()
		fmt.Fprintf(os.Stderr,
			"\nExamples:\n"+
				"  go run render.go my-crd.yaml\n"+
				"  go run render.go cert-manager.yaml -output cert-manager.html\n"+
				"  go run render.go gateway-crds.yaml -version v1 -output httproute.html\n"+
				"  go run render.go schema.json -output schema.html\n"+
				"  go run render.go schema.json -title \"CEL context\" -output schema.html\n")
	}
	flag.Parse()

	if flag.NArg() == 0 {
		flag.Usage()
		os.Exit(1)
	}
	inputFile := flag.Arg(0)
	docsByPath, err := parseDocsIndexFile(*docsFile)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Error reading docs index %s: %v\n", *docsFile, err)
		os.Exit(1)
	}

	data, err := os.ReadFile(inputFile)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Error reading %s: %v\n", inputFile, err)
		os.Exit(1)
	}

	docs, _ := parseCRDDocuments(data)

	var widgets []string

	for _, doc := range docs {
		m := doc.mapping()

		if !isCRD(m) {
			widgetID := fmt.Sprintf("ks-widget-%d", len(widgets)+1)
			if widget, ok := renderJSONSchemaWidget(doc, widgetID, *titleOverride, docsByPath); ok {
				widgets = append(widgets, widget)
			}
			continue
		}

		specNode := getNode(m, "spec")
		if specNode == nil {
			continue
		}
		spec := decodeMapping(specNode)

		group := getString(spec, "group")
		scope := getString(spec, "scope")
		if scope == "" {
			scope = "Cluster"
		}

		namesNode := getNode(spec, "names")
		var crdKind string
		if namesNode != nil {
			namesMap := decodeMapping(namesNode)
			crdKind = getString(namesMap, "kind")
		}

		versionsNode := getNode(spec, "versions")
		if versionsNode == nil || versionsNode.Kind != yaml.SequenceNode {
			continue
		}

		for _, verNode := range versionsNode.Content {
			verMap := decodeMapping(resolveAlias(verNode))
			verName := getString(verMap, "name")
			if *versionFilter != "" && verName != *versionFilter {
				continue
			}

			schemaNode := getNode(verMap, "schema")
			if schemaNode == nil {
				fmt.Fprintf(os.Stderr, "Warning: no schema for %s version %s, skipping\n", crdKind, verName)
				continue
			}
			schemaMap := decodeMapping(schemaNode)
			openAPINode := getNode(schemaMap, "openAPIV3Schema")
			if openAPINode == nil {
				fmt.Fprintf(os.Stderr, "Warning: no openAPIV3Schema for %s version %s, skipping\n", crdKind, verName)
				continue
			}

			openAPIMap := decodeMapping(openAPINode)
			pm := toPropertyMap(openAPINode, getStringSlice(openAPIMap, "required"))
			widgetID := fmt.Sprintf("ks-widget-%d", len(widgets)+1)
			widgets = append(widgets, renderWidget(crdKind, group, verName, scope, pm, widgetID, docsByPath))
		}
	}

	if len(widgets) == 0 {
		fmt.Fprintf(os.Stderr,
			"No CRDs or JSON Schemas found in %s.\n"+
				"Expected one of:\n"+
				"  1) A CRD document with apiVersion: apiextensions.k8s.io/v1 and kind: CustomResourceDefinition\n"+
				"  2) A plain JSON Schema document (for example containing $schema/properties/type)\n",
			inputFile)
		os.Exit(1)
	}

	html := strings.Join(widgets, "\n\n")

	if *outputFile != "" {
		if err := os.WriteFile(*outputFile, []byte(html), 0644); err != nil {
			fmt.Fprintf(os.Stderr, "Error writing %s: %v\n", *outputFile, err)
			os.Exit(1)
		}
		n := len(widgets)
		suffix := "s"
		if n == 1 {
			suffix = ""
		}
		fmt.Printf("Written to %s (%d widget%s)\n", *outputFile, n, suffix)
	} else {
		fmt.Println(html)
	}
}
