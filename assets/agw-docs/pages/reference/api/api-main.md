- [agentgateway.dev/v1alpha1](#agentgatewaydevv1alpha1)


## agentgateway.dev/v1alpha1


### Resource Types
- [AgentgatewayBackend](#agentgatewaybackend)
- [AgentgatewayModel](#agentgatewaymodel)
- [AgentgatewayModelList](#agentgatewaymodellist)
- [AgentgatewayParameters](#agentgatewayparameters)
- [AgentgatewayPolicy](#agentgatewaypolicy)



#### A2ABackend



A2A backend endpoint.



_Appears in:_
- [AgentgatewayBackendSpec](#agentgatewaybackendspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `host` _[ShortString](#shortstring)_ | Hostname or IP address of the A2A backend. |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `port` _integer_ | Port number of the A2A backend. |  | Maximum: 65535 <br />Minimum: 1 <br />Required: \{\} <br /> |


#### AIBackend



AI backend configuration.

_Validation:_
- ExactlyOneOf: [provider groups]

_Appears in:_
- [AgentgatewayBackendSpec](#agentgatewaybackendspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `provider` _[LLMProvider](#llmprovider)_ | Configuration for how to reach the configured LLM<br />provider. |  | ExactlyOneOf: [openai azureopenai azure anthropic gemini vertexai bedrock custom copilot databricks] <br />Optional: \{\} <br /> |
| `groups` _[PriorityGroup](#prioritygroup) array_ | LLM provider groups in priority order. Provider names must be unique across all groups;<br />backend policies can target a provider by name with `targetRefs[].sectionName`. |  | MaxItems: 8 <br />MinItems: 1 <br />Optional: \{\} <br /> |


#### AIPromptEnrichment



Enriches requests sent to the LLM provider by appending and prepending system prompts.

Prompt enrichment allows you to add additional context to the prompt before sending it to the model.
Unlike RAG or other dynamic context methods, prompt enrichment is static and is applied to every request.

**Note**: Some providers, including Anthropic, do not support `SYSTEM`
role messages, and instead have a dedicated `system` field in the input
JSON. In this case, use the [`defaults` setting](#fielddefault) to set the
`system` field.

The following example prepends a system prompt of
`Answer all questions in French.` and appends
`Describe the painting as if you were a famous art critic from the 17th century.`
to each request that is sent to the `openai` `HTTPRoute`.

	name: openai-opt
	namespace: agentgateway-system

spec:

	targetRefs:
	- group: gateway.networking.k8s.io
	  kind: HTTPRoute
	  name: openai
	ai:
	    promptEnrichment:
	      prepend:
	      - role: SYSTEM
	        content: "Answer all questions in French."
	      append:
	      - role: USER
	        content: "Describe the painting as if you were a famous art critic from the 17th century."



_Appears in:_
- [BackendAI](#backendai)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `prepend` _[Message](#message) array_ | Messages to prepend to the prompt sent by the client. |  | Optional: \{\} <br /> |
| `append` _[Message](#message) array_ | Messages to append to the prompt sent by the client. |  | Optional: \{\} <br /> |


#### AIPromptGuard



Prompt guards that block unwanted requests to the LLM provider and mask sensitive data.
Prompt guards can be used to reject requests based on the content of the prompt, as well as
mask responses based on the content of the response.

This example rejects any request prompts that contain
the string "credit card", and masks any credit card numbers in the response.

	promptGuard:
		request:
		- response:
		    message: "Rejected due to inappropriate content"
		  regex:
		    action: REJECT
		    matches:
		    - pattern: "credit card"
		      name: "CC"
		response:
		- regex:
		    builtins:
		    - CREDIT_CARD
		    action: MASK



_Appears in:_
- [BackendAI](#backendai)
- [ModelPolicies](#modelpolicies)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `streaming` _[PromptGuardStreamingMode](#promptguardstreamingmode)_ | Apply prompt guards to streaming responses and realtime websocket messages.<br />Defaults to disabled to preserve streaming throughput unless explicitly enabled. |  | Optional: \{\} <br /> |
| `request` _[PromptguardRequest](#promptguardrequest) array_ | Prompt guards to apply to requests sent by the client. |  | ExactlyOneOf: [regex webhook openAIModeration bedrockGuardrails googleModelArmor azureContentSafety] <br />MaxItems: 8 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `response` _[PromptguardResponse](#promptguardresponse) array_ | Prompt guards to apply to responses returned by the LLM provider. |  | ExactlyOneOf: [regex webhook bedrockGuardrails googleModelArmor azureContentSafety] <br />MaxItems: 8 <br />MinItems: 1 <br />Optional: \{\} <br /> |


#### APIKeyAuthentication





_Validation:_
- ExactlyOneOf: [secretRef secretSelector configMapSelector]

_Appears in:_
- [Traffic](#traffic)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `mode` _[APIKeyAuthenticationMode](#apikeyauthenticationmode)_ | Validation mode for API key authentication. Defaults to `Strict`. |  | Optional: \{\} <br /> |
| `secretRef` _[LocalSecretObjectRef](#localsecretobjectref)_ | Credential (a `Secret` by default) holding API keys, one per entry with an arbitrary name.<br />Each value is the key itself, or a JSON object with `key` or `keyHash` (`sha256:<hex>`) and<br />optional `metadata` usable by other policies, for example `apiKey.group`. For many keys, use<br />`secretSelector` or `configMapSelector`. |  | Optional: \{\} <br /> |
| `secretSelector` _[SecretSelector](#secretselector)_ | Selects Secrets holding API keys in the same format as `secretRef`. Avoid duplicate<br />credentials with conflicting metadata across the selected Secrets. |  | Optional: \{\} <br /> |
| `configMapSelector` _[ConfigMapSelector](#configmapselector)_ | Selects ConfigMaps holding API keys. Each entry requires a JSON object with `keyHash`<br />(`sha256:<hex>`) and optional `metadata`. Raw keys are rejected. Avoid duplicate digests<br />with conflicting metadata across the selected ConfigMaps. |  | Optional: \{\} <br /> |
| `location` _[AuthorizationExtractionLocation](#authorizationextractionlocation)_ | Where API keys are read from.<br />If omitted, credentials are read from the `Authorization` header with the `Bearer ` prefix. |  | ExactlyOneOf: [header queryParameter cookie expression] <br />Optional: \{\} <br /> |


#### APIKeyAuthenticationMode

_Underlying type:_ _string_





_Appears in:_
- [APIKeyAuthentication](#apikeyauthentication)

| Field | Description |
| --- | --- |
| `Strict` | A valid API Key must be present.<br />This is the default option.<br /> |
| `Optional` | If an API Key exists, validate it.<br />Warning: this allows requests without an API Key!<br /> |
| `Permissive` | Requests are never rejected for missing or invalid API keys.<br />Warning: this allows requests without a valid API key!<br /> |


#### AWSGuardrailConfig







_Appears in:_
- [BedrockConfig](#bedrockconfig)
- [BedrockSettings](#bedrocksettings)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `identifier` _[ShortString](#shortstring)_ | Identifier of the Guardrail policy to use for the backend. |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `version` _[ShortString](#shortstring)_ | Version of the Guardrail policy to use for the backend. |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |


#### AccessLog



Per-request access log settings.



_Appears in:_
- [Frontend](#frontend)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `preset` _[AccessLogPreset](#accesslogpreset)_ | Preset selects the built-in field set for standard output access logs.<br />When unset, legacy human-oriented fields are used.<br />`Otel` selects the OTel-aligned built-in HTTP field set. |  | Optional: \{\} <br /> |
| `filter` _[CELExpression](#celexpression)_ | CEL expression used to filter logs. A log<br />will only be emitted if the expression evaluates to `true`. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `attributes` _[LogTracingAttributes](#logtracingattributes)_ | Customizations to the key-value pairs that are<br />logged. |  | Optional: \{\} <br /> |
| `otlp` _[OtlpAccessLog](#otlpaccesslog)_ | OTLP access log export to an<br />OpenTelemetry-compatible backend. |  | ExactlyOneOf: [backendRef url] <br />Optional: \{\} <br /> |


#### AccessLogPreset

_Underlying type:_ _string_





_Appears in:_
- [AccessLog](#accesslog)

| Field | Description |
| --- | --- |
| `Otel` | AccessLogPresetOtel uses the OTel-aligned built-in HTTP field set for<br />stdout access logs.<br /> |


#### Action

_Underlying type:_ _string_

Action to take if a regex pattern is matched in a request or response.
The action applies to request and response matches alike. Note that
`Mask` is not applied to streamed responses: matched content in a
streamed response is passed through unmodified.



_Appears in:_
- [Regex](#regex)

| Field | Description |
| --- | --- |
| `Mask` | Mask the matched data in the request or response.<br /> |
| `Reject` | Reject the request or response that contains the matched content.<br /> |
| `Audit` | Audit runs the guard but never blocks or masks: the would-be action is<br />recorded (metrics + structured log) and the content passes through.<br /> |


#### AgentExtAuthGRPC







_Appears in:_
- [ExtAuth](#extauth)
- [ExtAuthOrConditional](#extauthorconditional)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `contextExtensions` _object (keys:string, values:string)_ | Additional arbitrary key-value pairs to<br />send to the authorization server in the `context_extensions` field. |  | MaxProperties: 64 <br />Optional: \{\} <br /> |
| `requestMetadata` _object (keys:string, values:[CELExpression](#celexpression))_ | Metadata to send to the authorization<br />server. This maps to the `metadata_context.filter_metadata` field of the<br />request, and allows dynamic CEL expressions. If unset, by default the<br />`envoy.filters.http.jwt_authn` key is set if the JWT policy is used as<br />well, for compatibility. |  | MaxProperties: 64 <br />Optional: \{\} <br /> |


#### AgentExtAuthHTTP







_Appears in:_
- [ExtAuth](#extauth)
- [ExtAuthOrConditional](#extauthorconditional)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `path` _[CELExpression](#celexpression)_ | Path to send to the authorization server. If<br />unset, this defaults to the original request path.<br />This is a CEL expression, which allows customizing the path based on the<br />incoming request. For example, to add a prefix, use<br />`"/prefix/" + request.path`. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `redirect` _[CELExpression](#celexpression)_ | Optional expression that determines a path to<br />redirect to on authorization failure. This is useful to redirect to a<br />sign-in page. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `body` _[CELExpression](#celexpression)_ | Body is a CEL expression that produces the HTTP authorization request body.<br />Strings and bytes are used directly; other values are JSON-encoded. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `allowedRequestHeaders` _[ShortString](#shortstring) array_ | Additional headers from the client request that<br />will be sent to the authorization server.<br />If unset, the following headers are sent by default: `Authorization`. |  | MaxItems: 64 <br />MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `addRequestHeaders` _object (keys:string, values:[CELExpression](#celexpression))_ | Additional headers to add to the<br />request to the authorization server. While `allowedRequestHeaders` just<br />passes the original headers through, `addRequestHeaders` allows defining<br />custom headers based on CEL expressions. |  | MaxProperties: 64 <br />Optional: \{\} <br /> |
| `allowedResponseHeaders` _[ShortString](#shortstring) array_ | Headers from the authorization response that<br />will be copied into the request to the backend. |  | MaxItems: 64 <br />MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `responseMetadata` _object (keys:string, values:[CELExpression](#celexpression))_ | Metadata fields to construct<br />from the authorization response. These will be included under the<br />`extauthz` variable in future CEL expressions. Setting this is useful<br />for things like logging usernames, without needing to include them as<br />headers to the backend, as `allowedResponseHeaders` would. |  | MaxProperties: 64 <br />Optional: \{\} <br /> |


#### AgentgatewayBackend









| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `apiVersion` _string_ | `agentgateway.dev/v1alpha1` | | |
| `kind` _string_ | `AgentgatewayBackend` | | |
| `kind` _string_ | Kind is a string value representing the REST resource this object represents.<br />Servers may infer this from the endpoint the client submits requests to.<br />Cannot be updated.<br />In CamelCase.<br />More info: https://git.k8s.io/community/contributors/devel/sig-architecture/api-conventions.md#types-kinds |  | Optional: \{\} <br /> |
| `apiVersion` _string_ | APIVersion defines the versioned schema of this representation of an object.<br />Servers should convert recognized schemas to the latest internal value, and<br />may reject unrecognized values.<br />More info: https://git.k8s.io/community/contributors/devel/sig-architecture/api-conventions.md#resources |  | Optional: \{\} <br /> |
| `metadata` _[ObjectMeta](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#objectmeta-v1-meta)_ | Refer to Kubernetes API documentation for fields of `metadata`. |  | Optional: \{\} <br /> |
| `spec` _[AgentgatewayBackendSpec](#agentgatewaybackendspec)_ | Desired backend configuration. |  | ExactlyOneOf: [ai static dynamicForwardProxy mcp aws a2a] <br />Required: \{\} <br /> |
| `status` _[AgentgatewayBackendStatus](#agentgatewaybackendstatus)_ | Current backend status. |  | Optional: \{\} <br /> |


#### AgentgatewayBackendSpec





_Validation:_
- ExactlyOneOf: [ai static dynamicForwardProxy mcp aws a2a]

_Appears in:_
- [AgentgatewayBackend](#agentgatewaybackend)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `static` _[StaticBackend](#staticbackend)_ | Static hostname, IP address, or Unix Domain Socket backend. |  | Optional: \{\} <br /> |
| `a2a` _[A2ABackend](#a2abackend)_ | A2A backend. |  | Optional: \{\} <br /> |
| `ai` _[AIBackend](#aibackend)_ | LLM backend.<br />This field is discouraged. Use AgentgatewayModel for new configurations.<br />Clients can then select a model by name on shared LLM endpoints. |  | ExactlyOneOf: [provider groups] <br />Optional: \{\} <br /> |
| `mcp` _[MCPBackend](#mcpbackend)_ | MCP backend. |  | Optional: \{\} <br /> |
| `dynamicForwardProxy` _[DynamicForwardProxyBackend](#dynamicforwardproxybackend)_ | Dynamically sends requests to the destination based on the incoming<br />request HTTP host header, or TLS SNI for TLS traffic.<br />Warning: this backend type can send requests to arbitrary destinations. Proper<br />access controls must be put in place when using this backend type. |  | Optional: \{\} <br /> |
| `aws` _[AwsBackend](#awsbackend)_ | AWS service backend, such as AgentCore. |  | ExactlyOneOf: [agentCore] <br />Optional: \{\} <br /> |
| `policies` _[BackendFull](#backendfull)_ | Policies for communicating with this backend. Policies may also be set<br />with AgentgatewayPolicy. Backend policies take precedence over policy<br />resources when they set the same field. |  | Optional: \{\} <br /> |


#### AgentgatewayBackendStatus



Current backend status.



_Appears in:_
- [AgentgatewayBackend](#agentgatewaybackend)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `conditions` _[Condition](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#condition-v1-meta) array_ | Current condition state for the backend. |  | MaxItems: 8 <br />Optional: \{\} <br /> |


#### AgentgatewayModel







_Appears in:_
- [AgentgatewayModelList](#agentgatewaymodellist)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `apiVersion` _string_ | `agentgateway.dev/v1alpha1` | | |
| `kind` _string_ | `AgentgatewayModel` | | |
| `kind` _string_ | Kind is a string value representing the REST resource this object represents.<br />Servers may infer this from the endpoint the client submits requests to.<br />Cannot be updated.<br />In CamelCase.<br />More info: https://git.k8s.io/community/contributors/devel/sig-architecture/api-conventions.md#types-kinds |  | Optional: \{\} <br /> |
| `apiVersion` _string_ | APIVersion defines the versioned schema of this representation of an object.<br />Servers should convert recognized schemas to the latest internal value, and<br />may reject unrecognized values.<br />More info: https://git.k8s.io/community/contributors/devel/sig-architecture/api-conventions.md#resources |  | Optional: \{\} <br /> |
| `metadata` _[ObjectMeta](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#objectmeta-v1-meta)_ | Refer to Kubernetes API documentation for fields of `metadata`. |  | Optional: \{\} <br /> |
| `spec` _[AgentgatewayModelSpec](#agentgatewaymodelspec)_ | Desired model configuration. |  | ExactlyOneOf: [provider virtualModel] <br />Required: \{\} <br /> |
| `status` _[AgentgatewayModelStatus](#agentgatewaymodelstatus)_ | Current model attachment status. |  | Optional: \{\} <br /> |


#### AgentgatewayModelList









| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `apiVersion` _string_ | `agentgateway.dev/v1alpha1` | | |
| `kind` _string_ | `AgentgatewayModelList` | | |
| `kind` _string_ | Kind is a string value representing the REST resource this object represents.<br />Servers may infer this from the endpoint the client submits requests to.<br />Cannot be updated.<br />In CamelCase.<br />More info: https://git.k8s.io/community/contributors/devel/sig-architecture/api-conventions.md#types-kinds |  | Optional: \{\} <br /> |
| `apiVersion` _string_ | APIVersion defines the versioned schema of this representation of an object.<br />Servers should convert recognized schemas to the latest internal value, and<br />may reject unrecognized values.<br />More info: https://git.k8s.io/community/contributors/devel/sig-architecture/api-conventions.md#resources |  | Optional: \{\} <br /> |
| `metadata` _[ListMeta](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#listmeta-v1-meta)_ | Refer to Kubernetes API documentation for fields of `metadata`. |  |  |
| `items` _[AgentgatewayModel](#agentgatewaymodel) array_ |  |  |  |


#### AgentgatewayModelSpec





_Validation:_
- ExactlyOneOf: [provider virtualModel]

_Appears in:_
- [AgentgatewayModel](#agentgatewaymodel)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `parentRefs` _[ParentReference](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#parentreference) array_ | Parent resources to which this model attaches. Supported parent kinds are<br />Gateway, ListenerSet, and HTTPRoute.<br />A Gateway or ListenerSet parent attaches the model directly to its<br />listeners. An HTTPRoute parent attaches the model to the referenced rule;<br />sectionName selects a named rule, or the HTTPRoute must contain exactly<br />one rule when sectionName is omitted. The selected rule must use exactly<br />one AgentgatewayModel backend with name "*". If the rule has path matches,<br />they must use PathPrefix matching. |  | MaxItems: 16 <br />MinItems: 1 <br />Required: \{\} <br /> |
| `match` _[ModelMatch](#modelmatch)_ | Conditions for selecting this model from client requests. |  | Optional: \{\} <br /> |
| `visibility` _[ModelVisibility](#modelvisibility)_ | Controls whether clients can request this model directly. Internal models<br />can only be selected by virtual models. Defaults to Public. |  | Optional: \{\} <br /> |
| `provider` _[ModelProvider](#modelprovider)_ | Provider serving this concrete model. Provider-specific configuration is<br />set by the corresponding field below when needed. |  | Optional: \{\} <br /> |
| `azure` _[AzureSettings](#azuresettings)_ | Provider-specific settings for Azure AI. |  | Optional: \{\} <br /> |
| `vertexai` _[VertexAISettings](#vertexaisettings)_ | Provider-specific settings for Vertex AI. |  | Optional: \{\} <br /> |
| `bedrock` _[BedrockSettings](#bedrocksettings)_ | Provider-specific settings for Amazon Bedrock. |  | Optional: \{\} <br /> |
| `custom` _[CustomProviderSettings](#customprovidersettings)_ | Provider-specific settings for a custom provider. |  | Optional: \{\} <br /> |
| `databricks` _[DatabricksSettings](#databrickssettings)_ | Provider-specific settings for Databricks. |  | Optional: \{\} <br /> |
| `baseURL` _[LongString](#longstring)_ | BaseURL overrides the provider address and base path prefix. It must use the<br />http or https scheme. Backend policies may override the default TLS<br />configuration. Query parameters, fragments, and user info are not supported.<br />The URL path is the upstream base path and defaults to / when omitted.<br />Provider-specific endpoint paths are appended to this base path.<br />For example, `https://api.openai.com/v1` sends completions to `/v1/chat/completions`,<br />while `https://api.openai.com` sends them to `/chat/completions`. |  | Format: uri <br />MaxLength: 1024 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `policies` _[ModelPolicies](#modelpolicies)_ | Policies applied to this concrete model. |  | Optional: \{\} <br /> |
| `virtualModel` _[VirtualModel](#virtualmodel)_ | Request-time routing among concrete AgentgatewayModel resources. |  | ExactlyOneOf: [weighted failover conditional callout] <br />Optional: \{\} <br /> |


#### AgentgatewayModelStatus



Current attachment status for an AgentgatewayModel.



_Appears in:_
- [AgentgatewayModel](#agentgatewaymodel)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `parents` _RouteParentStatus array_ | Status for each Gateway parent to which this model is attached. |  | MaxItems: 16 <br />Optional: \{\} <br /> |


#### AgentgatewayParameters



Configures dynamic provisioning for the agentgateway data plane.
Labels and annotations that apply to
all resources may be specified at a higher level; see
https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#gatewayinfrastructure





| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `apiVersion` _string_ | `agentgateway.dev/v1alpha1` | | |
| `kind` _string_ | `AgentgatewayParameters` | | |
| `kind` _string_ | Kind is a string value representing the REST resource this object represents.<br />Servers may infer this from the endpoint the client submits requests to.<br />Cannot be updated.<br />In CamelCase.<br />More info: https://git.k8s.io/community/contributors/devel/sig-architecture/api-conventions.md#types-kinds |  | Optional: \{\} <br /> |
| `apiVersion` _string_ | APIVersion defines the versioned schema of this representation of an object.<br />Servers should convert recognized schemas to the latest internal value, and<br />may reject unrecognized values.<br />More info: https://git.k8s.io/community/contributors/devel/sig-architecture/api-conventions.md#resources |  | Optional: \{\} <br /> |
| `metadata` _[ObjectMeta](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#objectmeta-v1-meta)_ | Refer to Kubernetes API documentation for fields of `metadata`. |  | Optional: \{\} <br /> |
| `spec` _[AgentgatewayParametersSpec](#agentgatewayparametersspec)_ | Desired data plane provisioning settings. |  | Required: \{\} <br /> |
| `status` _[AgentgatewayParametersStatus](#agentgatewayparametersstatus)_ | Current status for these provisioning settings. |  | Optional: \{\} <br /> |


#### AgentgatewayParametersConfigs







_Appears in:_
- [AgentgatewayParametersSpec](#agentgatewayparametersspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `workload` _[AgentgatewayParametersWorkload](#agentgatewayparametersworkload)_ | `workload` selects the Kubernetes workload kind for the managed Gateway<br />data plane. If unset, Deployment is used. |  | Optional: \{\} <br /> |
| `logging` _[AgentgatewayParametersLogging](#agentgatewayparameterslogging)_ | Logging configuration. By default, all logs are set to<br />`info` level. |  | Optional: \{\} <br /> |
| `rawConfig` _[JSON](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#json-v1-apiextensions-k8s-io)_ | Raw agentgateway configuration merged into the generated config file. Typed fields such as<br />`logging.format` take precedence. |  | Type: object <br />Optional: \{\} <br /> |
| `image` _[Image](#image)_ | The agentgateway container image. See<br />https://kubernetes.io/docs/concepts/containers/images<br />for details.<br />Default values, which may be overridden individually:<br />	registry: cr.agentgateway.dev<br />	repository: agentgateway<br />	tag: <agentgateway version><br />	pullPolicy: <omitted, relying on Kubernetes defaults which depend on the tag> |  | Optional: \{\} <br /> |
| `env` _[EnvVar](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#envvar-v1-core) array_ | Container environment variables, overriding existing values; to delete one, use<br />`$patch: delete` in an overlay. `$(VAR_NAME)` expansion applies but is discouraged;<br />`$$(VAR_NAME)` yields a literal. `SESSION_KEY` takes precedence over the controller-managed per-`Gateway`<br />session key `Secret`. |  | Optional: \{\} <br /> |
| `resources` _[ResourceRequirements](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#resourcerequirements-v1-core)_ | Compute resources required by this container. See<br />https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/<br />for details. |  | Optional: \{\} <br /> |
| `shutdown` _[ShutdownSpec](#shutdownspec)_ | Shutdown delay configuration. How graceful planned or unplanned data<br />plane changes happen is in tension with how quickly rollouts of the data<br />plane complete. How long a data plane pod must wait for shutdown to be<br />perfectly graceful depends on how you have configured your `Gateway`<br />resources. |  | Optional: \{\} <br /> |
| `istio` _[IstioSpec](#istiospec)_ | Istio integration settings. If enabled, agentgateway can natively connect to Istio-enabled pods with mTLS. |  | Optional: \{\} <br /> |
| `spiffe` _[SpiffeSpec](#spiffespec)_ | SPIFFE integration settings. When set, the gateway sources its TLS identity (X.509-SVID)<br />and trust bundle from the local SPIFFE Workload API, and the controller<br />mounts the Workload API socket into the pod. Listeners and backends opt in to SPIFFE individually<br />(via the `agentgateway.dev/tls-certificate-source: SPIFFE` listener option and the<br />AgentgatewayPolicy `backend.tls.certificateSource: SPIFFE` field respectively). |  | Optional: \{\} <br /> |
| `modelCatalog` _[ModelCatalogSpec](#modelcatalogspec)_ | Model cost catalog sources. Only effective when set on a Gateway-level<br />AgentgatewayParameters (via Gateway.spec.infrastructure.parametersRef);<br />ignored on GatewayClass-level parameters because ConfigMap references<br />are resolved from the Gateway's deployment namespace. |  | Optional: \{\} <br /> |


#### AgentgatewayParametersLogging







_Appears in:_
- [AgentgatewayParametersConfigs](#agentgatewayparametersconfigs)
- [AgentgatewayParametersSpec](#agentgatewayparametersspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `level` _string_ | Logging level in standard `RUST_LOG` syntax, for example `info` (the<br />default), or a comma-separated per-module setting such as<br />`rmcp=warn,hickory_server::server::server_future=off,typespec_client_core::http::policies::logging=warn`. |  | Optional: \{\} <br /> |
| `format` _[AgentgatewayParametersLoggingFormat](#agentgatewayparametersloggingformat)_ | Logging output format. |  | Optional: \{\} <br /> |


#### AgentgatewayParametersLoggingFormat

_Underlying type:_ _string_

The default logging format is text.



_Appears in:_
- [AgentgatewayParametersLogging](#agentgatewayparameterslogging)

| Field | Description |
| --- | --- |
| `json` |  |
| `text` |  |


#### AgentgatewayParametersOverlays







_Appears in:_
- [AgentgatewayParametersSpec](#agentgatewayparametersspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `deployment` _[KubernetesResourceOverlay](#kubernetesresourceoverlay)_ | Overrides for the generated<br />`Deployment` resource. |  | Optional: \{\} <br /> |
| `daemonSet` _[KubernetesResourceOverlay](#kubernetesresourceoverlay)_ | Overrides for the generated<br />`DaemonSet` resource. |  | Optional: \{\} <br /> |
| `service` _[KubernetesResourceOverlay](#kubernetesresourceoverlay)_ | Overrides for the generated `Service`<br />resource. |  | Optional: \{\} <br /> |
| `serviceAccount` _[KubernetesResourceOverlay](#kubernetesresourceoverlay)_ | Overrides for the generated<br />`ServiceAccount` resource. |  | Optional: \{\} <br /> |
| `podDisruptionBudget` _[KubernetesResourceOverlay](#kubernetesresourceoverlay)_ | Creates a `PodDisruptionBudget` for the<br />agentgateway proxy. If absent, no PDB is created. If present, a PDB is<br />created with its selector automatically configured to target the selected<br />generated workload. The `metadata` and `spec` fields from this overlay are<br />applied to the generated PDB. |  | Optional: \{\} <br /> |
| `horizontalPodAutoscaler` _[KubernetesResourceOverlay](#kubernetesresourceoverlay)_ | Creates a `HorizontalPodAutoscaler`<br />for Deployment-backed agentgateway proxies. If absent, no HPA is created.<br />If present, an HPA is created with its `scaleTargetRef` automatically<br />configured to target the generated `Deployment`. The `metadata` and `spec`<br />fields from this overlay are applied to the generated HPA. |  | Optional: \{\} <br /> |


#### AgentgatewayParametersSpec







_Appears in:_
- [AgentgatewayParameters](#agentgatewayparameters)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `workload` _[AgentgatewayParametersWorkload](#agentgatewayparametersworkload)_ | `workload` selects the Kubernetes workload kind for the managed Gateway<br />data plane. If unset, Deployment is used. |  | Optional: \{\} <br /> |
| `logging` _[AgentgatewayParametersLogging](#agentgatewayparameterslogging)_ | Logging configuration. By default, all logs are set to<br />`info` level. |  | Optional: \{\} <br /> |
| `rawConfig` _[JSON](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#json-v1-apiextensions-k8s-io)_ | Raw agentgateway configuration merged into the generated config file. Typed fields such as<br />`logging.format` take precedence. |  | Type: object <br />Optional: \{\} <br /> |
| `image` _[Image](#image)_ | The agentgateway container image. See<br />https://kubernetes.io/docs/concepts/containers/images<br />for details.<br />Default values, which may be overridden individually:<br />	registry: cr.agentgateway.dev<br />	repository: agentgateway<br />	tag: <agentgateway version><br />	pullPolicy: <omitted, relying on Kubernetes defaults which depend on the tag> |  | Optional: \{\} <br /> |
| `env` _[EnvVar](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#envvar-v1-core) array_ | Container environment variables, overriding existing values; to delete one, use<br />`$patch: delete` in an overlay. `$(VAR_NAME)` expansion applies but is discouraged;<br />`$$(VAR_NAME)` yields a literal. `SESSION_KEY` takes precedence over the controller-managed per-`Gateway`<br />session key `Secret`. |  | Optional: \{\} <br /> |
| `resources` _[ResourceRequirements](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#resourcerequirements-v1-core)_ | Compute resources required by this container. See<br />https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/<br />for details. |  | Optional: \{\} <br /> |
| `shutdown` _[ShutdownSpec](#shutdownspec)_ | Shutdown delay configuration. How graceful planned or unplanned data<br />plane changes happen is in tension with how quickly rollouts of the data<br />plane complete. How long a data plane pod must wait for shutdown to be<br />perfectly graceful depends on how you have configured your `Gateway`<br />resources. |  | Optional: \{\} <br /> |
| `istio` _[IstioSpec](#istiospec)_ | Istio integration settings. If enabled, agentgateway can natively connect to Istio-enabled pods with mTLS. |  | Optional: \{\} <br /> |
| `spiffe` _[SpiffeSpec](#spiffespec)_ | SPIFFE integration settings. When set, the gateway sources its TLS identity (X.509-SVID)<br />and trust bundle from the local SPIFFE Workload API, and the controller<br />mounts the Workload API socket into the pod. Listeners and backends opt in to SPIFFE individually<br />(via the `agentgateway.dev/tls-certificate-source: SPIFFE` listener option and the<br />AgentgatewayPolicy `backend.tls.certificateSource: SPIFFE` field respectively). |  | Optional: \{\} <br /> |
| `modelCatalog` _[ModelCatalogSpec](#modelcatalogspec)_ | Model cost catalog sources. Only effective when set on a Gateway-level<br />AgentgatewayParameters (via Gateway.spec.infrastructure.parametersRef);<br />ignored on GatewayClass-level parameters because ConfigMap references<br />are resolved from the Gateway's deployment namespace. |  | Optional: \{\} <br /> |
| `deployment` _[KubernetesResourceOverlay](#kubernetesresourceoverlay)_ | Overrides for the generated<br />`Deployment` resource. |  | Optional: \{\} <br /> |
| `daemonSet` _[KubernetesResourceOverlay](#kubernetesresourceoverlay)_ | Overrides for the generated<br />`DaemonSet` resource. |  | Optional: \{\} <br /> |
| `service` _[KubernetesResourceOverlay](#kubernetesresourceoverlay)_ | Overrides for the generated `Service`<br />resource. |  | Optional: \{\} <br /> |
| `serviceAccount` _[KubernetesResourceOverlay](#kubernetesresourceoverlay)_ | Overrides for the generated<br />`ServiceAccount` resource. |  | Optional: \{\} <br /> |
| `podDisruptionBudget` _[KubernetesResourceOverlay](#kubernetesresourceoverlay)_ | Creates a `PodDisruptionBudget` for the<br />agentgateway proxy. If absent, no PDB is created. If present, a PDB is<br />created with its selector automatically configured to target the selected<br />generated workload. The `metadata` and `spec` fields from this overlay are<br />applied to the generated PDB. |  | Optional: \{\} <br /> |
| `horizontalPodAutoscaler` _[KubernetesResourceOverlay](#kubernetesresourceoverlay)_ | Creates a `HorizontalPodAutoscaler`<br />for Deployment-backed agentgateway proxies. If absent, no HPA is created.<br />If present, an HPA is created with its `scaleTargetRef` automatically<br />configured to target the generated `Deployment`. The `metadata` and `spec`<br />fields from this overlay are applied to the generated HPA. |  | Optional: \{\} <br /> |


#### AgentgatewayParametersStatus



Current status for these provisioning settings.



_Appears in:_
- [AgentgatewayParameters](#agentgatewayparameters)



#### AgentgatewayParametersWorkload



AgentgatewayParametersWorkload selects the Kubernetes workload kind used for
a managed Gateway data plane.



_Appears in:_
- [AgentgatewayParametersConfigs](#agentgatewayparametersconfigs)
- [AgentgatewayParametersSpec](#agentgatewayparametersspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `kind` _[AgentgatewayParametersWorkloadKind](#agentgatewayparametersworkloadkind)_ | Kind selects the Kubernetes workload kind. When unset, Deployment is used. |  | Optional: \{\} <br /> |


#### AgentgatewayParametersWorkloadKind

_Underlying type:_ _string_

AgentgatewayParametersWorkloadKind selects the Kubernetes workload kind used
for a managed Gateway data plane.



_Appears in:_
- [AgentgatewayParametersWorkload](#agentgatewayparametersworkload)

| Field | Description |
| --- | --- |
| `Deployment` | AgentgatewayParametersWorkloadDeployment uses a Deployment for the managed<br />Gateway data plane.<br /> |
| `DaemonSet` | AgentgatewayParametersWorkloadDaemonSet uses a DaemonSet for the managed<br />Gateway data plane.<br /> |


#### AgentgatewayPolicy









| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `apiVersion` _string_ | `agentgateway.dev/v1alpha1` | | |
| `kind` _string_ | `AgentgatewayPolicy` | | |
| `kind` _string_ | Kind is a string value representing the REST resource this object represents.<br />Servers may infer this from the endpoint the client submits requests to.<br />Cannot be updated.<br />In CamelCase.<br />More info: https://git.k8s.io/community/contributors/devel/sig-architecture/api-conventions.md#types-kinds |  | Optional: \{\} <br /> |
| `apiVersion` _string_ | APIVersion defines the versioned schema of this representation of an object.<br />Servers should convert recognized schemas to the latest internal value, and<br />may reject unrecognized values.<br />More info: https://git.k8s.io/community/contributors/devel/sig-architecture/api-conventions.md#resources |  | Optional: \{\} <br /> |
| `metadata` _[ObjectMeta](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#objectmeta-v1-meta)_ | Refer to Kubernetes API documentation for fields of `metadata`. |  | Optional: \{\} <br /> |
| `spec` _[AgentgatewayPolicySpec](#agentgatewaypolicyspec)_ | Desired policy configuration. |  | ExactlyOneOf: [targetRefs targetSelectors] <br />Required: \{\} <br /> |
| `status` _[PolicyStatus](#policystatus)_ | Current policy status. |  | Optional: \{\} <br /> |


#### AgentgatewayPolicySpec





_Validation:_
- ExactlyOneOf: [targetRefs targetSelectors]

_Appears in:_
- [AgentgatewayPolicy](#agentgatewaypolicy)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `targetRefs` _[LocalPolicyTargetReferenceWithSectionName](#localpolicytargetreferencewithsectionname) array_ | Target resources to attach the<br />policy to. |  | AtMostOneOf: [sectionName port] <br />MaxItems: 16 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `targetSelectors` _[LocalPolicyTargetSelectorWithSectionName](#localpolicytargetselectorwithsectionname) array_ | Target selectors used to select resources to attach the policy to. |  | AtMostOneOf: [sectionName port] <br />MaxItems: 16 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `strategy` _[PolicyStrategy](#policystrategy)_ | Policy merge and conflict resolution strategy.<br />Strategy settings apply to the policy object as a whole. Individual strategy fields may<br />only be valid for specific policy kinds; for example, inheritance is only valid when this<br />policy contains traffic settings. |  | Optional: \{\} <br /> |
| `frontend` _[Frontend](#frontend)_ | Settings for how to handle incoming traffic.<br />A frontend policy can only target a `Gateway`. `Listener` and<br />`ListenerSet` are not valid targets.<br />When multiple policies are selected for a given request, they are merged on a field-level basis, but not a deep<br />merge. For example, policy A sets `tcp` and `tls`, and policy B sets<br />`tls`; the effective policy would be `tcp` from policy A, and `tls` from<br />policy B. |  | Optional: \{\} <br /> |
| `traffic` _[Traffic](#traffic)_ | Traffic processing settings. Can target a Gateway, ListenerSet, HTTPRoute, GRPCRoute, or<br />InferencePool. Use `sectionName` to select a listener or route rule. By default, route rules<br />take precedence over routes, routes over listeners, and listeners over gateways. |  | Optional: \{\} <br /> |
| `backend` _[BackendFull](#backendfull)_ | Connection policies for destination backends. For fields such as TLS, precedence from<br />highest to lowest is route rule, route, Service port or backend section (AI provider or MCP<br />target), Service or backend, listener, then gateway. Authorization rules accumulate and AI<br />settings have their own merge rules. Use `sectionName` for a listener, route rule, numeric<br />Service port, or AI provider or MCP target name. |  | Optional: \{\} <br /> |


#### AnthropicConfig



Settings for the [Anthropic](https://platform.claude.com/docs/en/release-notes/overview) LLM provider.



_Appears in:_
- [LLMProvider](#llmprovider)
- [NamedLLMProvider](#namedllmprovider)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `model` _[ShortString](#shortstring)_ | Model name override, such as `gpt-4o-mini`.<br />If unset, the model name is taken from the request. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### AttributeAdd







_Appears in:_
- [LogTracingAttributes](#logtracingattributes)
- [MetricAttributes](#metricattributes)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `name` _[ShortString](#shortstring)_ |  |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `expression` _[CELExpression](#celexpression)_ |  |  | MaxLength: 16384 <br />MinLength: 1 <br />Required: \{\} <br /> |


#### Authorization



Configures CEL-based authorization.



_Appears in:_
- [BackendFull](#backendfull)
- [BackendMCP](#backendmcp)
- [BackendWithAI](#backendwithai)
- [Frontend](#frontend)
- [ModelPolicies](#modelpolicies)
- [Traffic](#traffic)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `policy` _[AuthorizationPolicy](#authorizationpolicy)_ | CEL expressions evaluated for this authorization rule. |  | Required: \{\} <br /> |
| `action` _[AuthorizationPolicyAction](#authorizationpolicyaction)_ | Action for the rule's expressions. Any matching `Deny` rejects, and every `Require` must<br />match. If any `Allow` expressions exist, at least one must match. Defaults to `Allow`.<br />Prefer `Allow` or `Require` because evaluation errors in `Deny` expressions fail to deny. |  | Optional: \{\} <br /> |


#### AuthorizationCookieLocation







_Appears in:_
- [AuthorizationExtractionLocation](#authorizationextractionlocation)
- [AuthorizationLocation](#authorizationlocation)
- [AuthorizationLocationFields](#authorizationlocationfields)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `name` _string_ |  |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |


#### AuthorizationExtractionLocation





_Validation:_
- ExactlyOneOf: [header queryParameter cookie expression]

_Appears in:_
- [APIKeyAuthentication](#apikeyauthentication)
- [BasicAuthentication](#basicauthentication)
- [CrossAppAccessSubjectToken](#crossappaccesssubjecttoken)
- [JWTAuthentication](#jwtauthentication)
- [OAuthActorToken](#oauthactortoken)
- [OAuthTokenSpec](#oauthtokenspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `header` _[AuthorizationHeaderLocation](#authorizationheaderlocation)_ |  |  | Optional: \{\} <br /> |
| `queryParameter` _[AuthorizationQueryParameterLocation](#authorizationqueryparameterlocation)_ |  |  | Optional: \{\} <br /> |
| `cookie` _[AuthorizationCookieLocation](#authorizationcookielocation)_ |  |  | Optional: \{\} <br /> |
| `expression` _[CELExpression](#celexpression)_ | CEL expression that extracts the credential from the request. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### AuthorizationHeaderLocation







_Appears in:_
- [AuthorizationExtractionLocation](#authorizationextractionlocation)
- [AuthorizationLocation](#authorizationlocation)
- [AuthorizationLocationFields](#authorizationlocationfields)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `name` _[HTTPHeaderName](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#httpheadername)_ |  |  | MaxLength: 256 <br />MinLength: 1 <br />Pattern: `^[A-Za-z0-9!#$%&'*+\-.^_\x60\|~]+$` <br />Required: \{\} <br /> |
| `prefix` _string_ |  |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### AuthorizationLocation





_Validation:_
- ExactlyOneOf: [header queryParameter cookie]

_Appears in:_
- [BackendAuth](#backendauth)
- [BackendAuthCredential](#backendauthcredential)
- [BedrockGuardrailsAuth](#bedrockguardrailsauth)
- [JwtSignAuth](#jwtsignauth)
- [ModelBackendAuth](#modelbackendauth)
- [OAuthClientCredentials](#oauthclientcredentials)
- [OAuthTokenExchange](#oauthtokenexchange)
- [OpenAIModerationAuth](#openaimoderationauth)
- [PromptGuardAuth](#promptguardauth)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `header` _[AuthorizationHeaderLocation](#authorizationheaderlocation)_ |  |  | Optional: \{\} <br /> |
| `queryParameter` _[AuthorizationQueryParameterLocation](#authorizationqueryparameterlocation)_ |  |  | Optional: \{\} <br /> |
| `cookie` _[AuthorizationCookieLocation](#authorizationcookielocation)_ |  |  | Optional: \{\} <br /> |


#### AuthorizationLocationFields







_Appears in:_
- [AuthorizationExtractionLocation](#authorizationextractionlocation)
- [AuthorizationLocation](#authorizationlocation)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `header` _[AuthorizationHeaderLocation](#authorizationheaderlocation)_ |  |  | Optional: \{\} <br /> |
| `queryParameter` _[AuthorizationQueryParameterLocation](#authorizationqueryparameterlocation)_ |  |  | Optional: \{\} <br /> |
| `cookie` _[AuthorizationCookieLocation](#authorizationcookielocation)_ |  |  | Optional: \{\} <br /> |


#### AuthorizationPolicy



Defines CEL expressions for a single authorization rule.



_Appears in:_
- [Authorization](#authorization)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `matchExpressions` _[CELExpression](#celexpression) array_ | CEL expressions, each evaluated independently with this rule's<br />`action`. For `Allow` and `Deny`, any single matching expression<br />applies the action; for `Require`, every expression must match. |  | MaxItems: 256 <br />MaxLength: 16384 <br />MinItems: 1 <br />MinLength: 1 <br />Required: \{\} <br /> |


#### AuthorizationPolicyAction

_Underlying type:_ _string_

AuthorizationPolicyAction defines the action to take when the
`RBACPolicies` matches.



_Appears in:_
- [Authorization](#authorization)

| Field | Description |
| --- | --- |
| `Allow` | AuthorizationPolicyActionAllow defines the action to take when the<br />`RBACPolicies` matches.<br /> |
| `Deny` | AuthorizationPolicyActionDeny denies the action to take when the<br />`RBACPolicies` matches.<br /> |
| `Require` | AuthorizationPolicyActionRequire requires the action to take when the RBACPolicies matches.<br /> |


#### AuthorizationQueryParameterLocation







_Appears in:_
- [AuthorizationExtractionLocation](#authorizationextractionlocation)
- [AuthorizationLocation](#authorizationlocation)
- [AuthorizationLocationFields](#authorizationlocationfields)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `name` _string_ |  |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |


#### AwsAgentCoreBackend



Configures Amazon Bedrock AgentCore.



_Appears in:_
- [AwsBackend](#awsbackend)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `agentRuntimeArn` _string_ | ARN of the AgentCore runtime. |  | Required: \{\} <br /> |
| `qualifier` _string_ | Alias or version qualifier. |  | Optional: \{\} <br /> |


#### AwsAssumeRole



AWS STS AssumeRole settings for backend authentication.

_Validation:_
- AtMostOneOf: [sessionName sessionNameExpression]

_Appears in:_
- [AwsAuth](#awsauth)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `roleArn` _string_ | AWS IAM role ARN to assume. |  | MinLength: 1 <br />Pattern: `^arn:aws[a-z-]*:iam::[0-9]\{12\}:role/.+$` <br />Required: \{\} <br /> |
| `sessionName` _string_ | Role session name for CloudTrail and cost attribution. If both session-name fields are<br />omitted, the AWS SDK generates the name. |  | Pattern: `^[\w+=,.@-]\{2,64\}$` <br />Optional: \{\} <br /> |
| `sessionNameExpression` _[CELExpression](#celexpression)_ | CEL expression producing the session name per request, for example `jwt.sub`. Requests that<br />yield an invalid name are rejected. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `tags` _[AwsSessionTag](#awssessiontag) array_ | STS session tags for AWS cost attribution; at most 50. |  | MaxItems: 50 <br />Optional: \{\} <br /> |
| `externalId` _string_ | ExternalID is set when the role's trust policy requires sts:ExternalId. |  | MaxLength: 1224 <br />MinLength: 2 <br />Pattern: `^[\w+=,.@:/-]+$` <br />Optional: \{\} <br /> |


#### AwsAuth



AWS authentication settings for the backend.



_Appears in:_
- [BackendAuth](#backendauth)
- [BedrockGuardrailsAuth](#bedrockguardrailsauth)
- [ModelBackendAuth](#modelbackendauth)
- [PromptGuardAuth](#promptguardauth)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `secretRef` _[LocalSecretObjectRef](#localsecretobjectref)_ | AWS credentials (a `Secret` by default) with `accessKey`, `secretKey`, and optional<br />`sessionToken` keys. |  | Optional: \{\} <br /> |
| `assumeRole` _[AwsAssumeRole](#awsassumerole)_ | STS AssumeRole before signing requests, using ambient AWS credentials as the source. |  | AtMostOneOf: [sessionName sessionNameExpression] <br />Optional: \{\} <br /> |
| `serviceName` _[ShortString](#shortstring)_ | SigV4 signing service, for example `bedrock` or `execute-api`. If unset, typed AWS backends<br />may set it. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `region` _[ShortString](#shortstring)_ | SigV4 signing region, for example `us-east-1`. If unset, typed AWS backends may set it;<br />otherwise the ambient region is used. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### AwsBackend



Configures an AWS service backend.

_Validation:_
- ExactlyOneOf: [agentCore]

_Appears in:_
- [AgentgatewayBackendSpec](#agentgatewaybackendspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `agentCore` _[AwsAgentCoreBackend](#awsagentcorebackend)_ | Amazon Bedrock AgentCore backend settings. |  | Optional: \{\} <br /> |


#### AwsSessionTag



STS session tag. Set exactly one of `value` or `expression`.



_Appears in:_
- [AwsAssumeRole](#awsassumerole)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `key` _string_ | Key is the tag key. |  | MaxLength: 128 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `value` _string_ | Value is a static tag value. |  | MaxLength: 256 <br />Optional: \{\} <br /> |
| `expression` _[CELExpression](#celexpression)_ | CEL expression producing the tag value per request, for example `jwt.sub`. Invalid values<br />reject the request. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### AzureAuth



AzureAuth configures authentication to Azure services. At most one explicit
credential source may be set. When none is set, authentication is implicit:
the method is automatically detected from the environment, which resolves to
Workload Identity when running on Kubernetes.

_Validation:_
- AtMostOneOf: [secretRef managedIdentity workloadIdentity]

_Appears in:_
- [BackendAuth](#backendauth)
- [ModelBackendAuth](#modelbackendauth)
- [PromptGuardAuth](#promptguardauth)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `scopes` _string array_ | Scopes requested for the Azure access token. When omitted, the scope is<br />inferred from the backend hostname. Managed Identity supports exactly one<br />scope. |  | MaxItems: 64 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `secretRef` _[LocalSecretObjectRef](#localsecretobjectref)_ | Credential source for Azure credentials, defaulting to a Kubernetes<br />`Secret`. The default Secret resolver expects `clientID`, `tenantID`, and<br />`clientSecret` keys. |  | Optional: \{\} <br /> |
| `managedIdentity` _[AzureManagedIdentity](#azuremanagedidentity)_ | Managed identity authentication settings. Leave this object empty to use<br />the system-assigned identity. To use a user-assigned identity, set one of<br />`clientId`, `objectId`, or `resourceId`. |  | AtMostOneOf: [clientId objectId resourceId] <br />Optional: \{\} <br /> |
| `workloadIdentity` _[AzureWorkloadIdentity](#azureworkloadidentity)_ | Workload identity authentication settings. Uses the federated token and<br />Azure env vars projected into the data plane pod. Recommended on AKS with<br />Workload Identity enabled. |  | Optional: \{\} <br /> |


#### AzureConfig







_Appears in:_
- [LLMProvider](#llmprovider)
- [NamedLLMProvider](#namedllmprovider)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `resourceName` _[ShortString](#shortstring)_ | Azure resource name used in the endpoint host: `\{resourceName\}.openai.azure.com` for OpenAI,<br />`\{resourceName\}.services.ai.azure.com` for Foundry. Include any `-resource` suffix from the<br />Foundry legacy template. |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `resourceType` _[AzureResourceType](#azureresourcetype)_ | The type of Azure endpoint. Determines the host suffix. |  | Required: \{\} <br /> |
| `apiVersion` _[TinyString](#tinystring)_ | The version of the Azure OpenAI API to use.<br />If unset, defaults to `v1`. |  | MaxLength: 64 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `projectName` _[ShortString](#shortstring)_ | The Foundry project name, required when `resourceType` is `Foundry`.<br />Used to construct paths: /api/projects/\{projectName\}/openai/v1/... |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `model` _[ShortString](#shortstring)_ | Model name override, such as `gpt-4o-mini`.<br />If unset, the model name is taken from the request. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### AzureContentSafety







_Appears in:_
- [PromptguardRequest](#promptguardrequest)
- [PromptguardResponse](#promptguardresponse)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `failureMode` _[FailureMode](#failuremode)_ | On provider error: `FailClosed` (default) rejects, `FailOpen` continues. |  | Optional: \{\} <br /> |
| `endpoint` _[ShortString](#shortstring)_ | Endpoint of the Azure AI Content Safety resource, for example<br />`my-resource.cognitiveservices.azure.com`. An `https://` prefix is accepted<br />and ignored. |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `action` _[RejectAuditAction](#rejectauditaction)_ | `Reject` (default) blocks flagged content; `Audit` only records it. |  | Optional: \{\} <br /> |
| `analyzeText` _[AzureContentSafetyAnalyzeText](#azurecontentsafetyanalyzetext)_ | Checks content with the Analyze Text API for harmful content categories<br />(Hate, SelfHarm, Sexual, Violence) and blocklist matches. |  | Optional: \{\} <br /> |
| `detectJailbreak` _[AzureContentSafetyDetectJailbreak](#azurecontentsafetydetectjailbreak)_ | Checks content with the Detect Text Jailbreak API (Prompt Shields).<br />Only supported on request guards. |  | Optional: \{\} <br /> |


#### AzureContentSafetyAnalyzeText







_Appears in:_
- [AzureContentSafety](#azurecontentsafety)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `severityThreshold` _integer_ | Severity at or above which content is flagged (0-6). Defaults to 2. |  | Maximum: 6 <br />Minimum: 0 <br />Optional: \{\} <br /> |
| `categoryThresholds` _[AzureContentSafetyCategoryThresholds](#azurecontentsafetycategorythresholds)_ | Per-category thresholds; omitted categories are never blocked.<br />Mutually exclusive with severityThreshold. |  | Optional: \{\} <br /> |
| `apiVersion` _[ShortString](#shortstring)_ | Analyze Text API version. Defaults to `2024-09-01`. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `blocklistNames` _[ShortString](#shortstring) array_ | Names of custom blocklists to check. Any blocklist match flags the content. |  | MaxItems: 64 <br />MaxLength: 256 <br />MinItems: 1 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `haltOnBlocklistHit` _boolean_ | When true, further analysis stops if a blocklist is hit. |  | Optional: \{\} <br /> |


#### AzureContentSafetyCategoryThresholds







_Appears in:_
- [AzureContentSafetyAnalyzeText](#azurecontentsafetyanalyzetext)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `hate` _integer_ | Hate category threshold (0-6). Content at or above this level is blocked. |  | Maximum: 6 <br />Minimum: 0 <br />Optional: \{\} <br /> |
| `selfHarm` _integer_ | SelfHarm category threshold (0-6). Content at or above this level is blocked. |  | Maximum: 6 <br />Minimum: 0 <br />Optional: \{\} <br /> |
| `sexual` _integer_ | Sexual category threshold (0-6). Content at or above this level is blocked. |  | Maximum: 6 <br />Minimum: 0 <br />Optional: \{\} <br /> |
| `violence` _integer_ | Violence category threshold (0-6). Content at or above this level is blocked. |  | Maximum: 6 <br />Minimum: 0 <br />Optional: \{\} <br /> |


#### AzureContentSafetyDetectJailbreak







_Appears in:_
- [AzureContentSafety](#azurecontentsafety)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `apiVersion` _[ShortString](#shortstring)_ | Detect Text Jailbreak API version. Defaults to `2024-02-15-preview`. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### AzureManagedIdentity



AzureManagedIdentity configures authentication with an Azure managed
identity. Leave all identifiers unset to use the system-assigned identity.
To use a user-assigned identity, set one identifier.

_Validation:_
- AtMostOneOf: [clientId objectId resourceId]

_Appears in:_
- [AzureAuth](#azureauth)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `clientId` _string_ | Client ID of the user-assigned managed identity. |  | Optional: \{\} <br /> |
| `objectId` _string_ | Object ID of the user-assigned managed identity. |  | Optional: \{\} <br /> |
| `resourceId` _string_ | Resource ID of the user-assigned managed identity. |  | Optional: \{\} <br /> |


#### AzureOpenAIConfig



Settings for the [Azure OpenAI](https://learn.microsoft.com/en-us/azure/foundry/?view=foundry-classic) LLM provider.



_Appears in:_
- [LLMProvider](#llmprovider)
- [NamedLLMProvider](#namedllmprovider)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `endpoint` _[ShortString](#shortstring)_ | The endpoint for the Azure OpenAI API to use, such as `my-endpoint.openai.azure.com`.<br />If the scheme is included, it is stripped. |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `deploymentName` _[ShortString](#shortstring)_ | The name of the Azure OpenAI model deployment to use.<br />For more information, see the [Azure OpenAI model docs](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure?view=foundry-classic).<br />This is required if `apiVersion` is not `v1`. For `v1`, the model can be<br />set in the request. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `apiVersion` _[TinyString](#tinystring)_ | The version of the Azure OpenAI API to use.<br />For more information, see the [Azure OpenAI API version reference](https://learn.microsoft.com/en-us/azure/foundry/openai/reference).<br />If unset, defaults to `v1`. |  | MaxLength: 64 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### AzureResourceType

_Underlying type:_ _string_

Type of Azure endpoint.



_Appears in:_
- [AzureConfig](#azureconfig)
- [AzureSettings](#azuresettings)

| Field | Description |
| --- | --- |
| `OpenAI` | AzureResourceTypeOpenAI uses the Azure OpenAI endpoint: \{resourceName\}.openai.azure.com<br /> |
| `Foundry` | AzureResourceTypeFoundry uses the Azure AI Foundry endpoint: \{resourceName\}.services.ai.azure.com<br /> |


#### AzureSettings



Settings for Azure AI backends, supporting both Azure OpenAI and Azure AI Foundry.



_Appears in:_
- [AgentgatewayModelSpec](#agentgatewaymodelspec)
- [AzureConfig](#azureconfig)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `resourceName` _[ShortString](#shortstring)_ | Azure resource name used in the endpoint host: `\{resourceName\}.openai.azure.com` for OpenAI,<br />`\{resourceName\}.services.ai.azure.com` for Foundry. Include any `-resource` suffix from the<br />Foundry legacy template. |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `resourceType` _[AzureResourceType](#azureresourcetype)_ | The type of Azure endpoint. Determines the host suffix. |  | Required: \{\} <br /> |
| `apiVersion` _[TinyString](#tinystring)_ | The version of the Azure OpenAI API to use.<br />If unset, defaults to `v1`. |  | MaxLength: 64 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `projectName` _[ShortString](#shortstring)_ | The Foundry project name, required when `resourceType` is `Foundry`.<br />Used to construct paths: /api/projects/\{projectName\}/openai/v1/... |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### AzureWorkloadIdentity



AzureWorkloadIdentity configures Azure Workload Identity authentication.



_Appears in:_
- [AzureAuth](#azureauth)



#### BackendAI







_Appears in:_
- [BackendFull](#backendfull)
- [BackendWithAI](#backendwithai)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `prompt` _[AIPromptEnrichment](#aipromptenrichment)_ | Enriches requests sent to the LLM provider by appending and prepending system prompts. This can be configured only for<br />LLM providers that use the `CHAT` or `CHAT_STREAMING` API route type. |  | Optional: \{\} <br /> |
| `promptGuard` _[AIPromptGuard](#aipromptguard)_ | Guardrails for LLM requests and responses. |  | Optional: \{\} <br /> |
| `defaults` _[FieldDefault](#fielddefault) array_ | Defaults to merge with user input fields. If the field is already set, the field in the request is used. |  | MaxItems: 64 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `overrides` _[FieldDefault](#fielddefault) array_ | Overrides to merge with user input fields. If the field is already set, the field is overwritten. |  | MaxItems: 64 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `transformations` _[FieldTransformation](#fieldtransformation) array_ | CEL transformations to compute and set fields in the request body.<br />The expression result overwrites any existing value for that field.<br />This has a higher priority than `overrides` if both are set for the same<br />key. |  | MaxItems: 64 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `finalTransformations` _[FieldTransformation](#fieldtransformation) array_ | CEL transformations to compute and set fields in the request body.<br />The expression result overwrites any existing value for that field.<br />This has a higher priority than `overrides` if both are set for the same<br />key.<br />Those transformations are applied after the request is converted to the provider's format, so they can be used to set provider-specific fields. |  | MaxItems: 64 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `modelAliases` _object (keys:string, values:string)_ | Maps friendly model names to actual provider model names.<br />Example: `\{"fast": "gpt-3.5-turbo", "smart": "gpt-4-turbo"\}`.<br />Note: This field is only applicable when using the agentgateway data plane. |  | MaxProperties: 64 <br />Optional: \{\} <br /> |
| `promptCaching` _[PromptCachingConfig](#promptcachingconfig)_ | Automatic prompt caching for supported providers: Anthropic, Anthropic<br />models on Vertex AI, and AWS Bedrock (Claude 3+ and Nova models).<br />Reduces API costs by caching static content like system prompts and tool definitions.<br />Cache marks sent by the client take precedence: if a request already has any,<br />the policy adds none. |  | Optional: \{\} <br /> |
| `routes` _object (keys:string, values:[RouteType](#routetype))_ | Rules for identifying the type of traffic to handle.<br />The keys are URL path suffixes matched using ends-with comparison, for<br />example `"/v1/chat/completions"`.<br />The special `*` wildcard matches any path.<br />If not specified, all traffic defaults to `completions` type. |  | Optional: \{\} <br /> |


#### BackendAuth





_Validation:_
- AtMostOneOf: [key secretRef passthrough aws azure gcp oauthTokenExchange oauthClientCredentials crossAppAccess jwtSign]

_Appears in:_
- [BackendFull](#backendfull)
- [BackendSimple](#backendsimple)
- [BackendWithAI](#backendwithai)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `key` _string_ | Inline key to use as the value of the<br />`Authorization` header. This option is the least secure; usage of a<br />`Secret` is preferred. |  | MaxLength: 2048 <br />Optional: \{\} <br /> |
| `secretRef` _[LocalSecretKeyRef](#localsecretkeyref)_ | Credential source for the authorization value, defaulting to a Kubernetes<br />`Secret`. By default, the value is read from the `Authorization` key; set<br />`secretRef.key` to override it. A `Bearer ` prefix is stripped only from<br />the default `Authorization` key. |  | Optional: \{\} <br /> |
| `passthrough` _[BackendAuthPassthrough](#backendauthpassthrough)_ | Reuses a client token already validated by another policy. Those policies<br />may strip client credentials; passthrough adds the original token back to<br />the backend request. Without client auth policies, this has no effect. |  | Optional: \{\} <br /> |
| `aws` _[AwsAuth](#awsauth)_ | Explicit AWS authentication method for the backend.<br />When omitted, default AWS SDK credential discovery is used. |  | Optional: \{\} <br /> |
| `azure` _[AzureAuth](#azureauth)_ | Azure authentication method for the backend. |  | AtMostOneOf: [secretRef managedIdentity workloadIdentity] <br />Optional: \{\} <br /> |
| `gcp` _[GcpAuth](#gcpauth)_ | Google authentication method for the backend.<br />When omitted, default Google credential discovery is used. |  | Optional: \{\} <br /> |
| `oauthTokenExchange` _[OAuthTokenExchange](#oauthtokenexchange)_ | OAuth 2.0 token exchange (RFC 8693) / jwt-bearer (RFC 7523) authentication.<br />If this configuration is invalid, requests using it are rejected. |  | ExactlyOneOf: [backendRef url] <br />Optional: \{\} <br /> |
| `oauthClientCredentials` _[OAuthClientCredentials](#oauthclientcredentials)_ | OAuth 2.0 client credentials grant (RFC 6749 §4.4) authentication.<br />If this configuration is invalid, requests using it are rejected. |  | ExactlyOneOf: [backendRef url] <br />Optional: \{\} <br /> |
| `crossAppAccess` _[CrossAppAccessAuth](#crossappaccessauth)_ | Cross App Access (Identity Assertion / ID-JAG) authentication.<br />If this configuration is invalid, requests using it are rejected. |  | Optional: \{\} <br /> |
| `jwtSign` _[JwtSignAuth](#jwtsignauth)_ | Signs a short-lived JWT with a private key on each request and sends it<br />to the backend, for upstreams that require per-request keypair JWTs<br />(e.g. the Snowflake SQL API) rather than a static credential. |  | Optional: \{\} <br /> |
| `location` _[AuthorizationLocation](#authorizationlocation)_ | Where backend credentials are inserted.<br />If omitted, credentials are written to the `Authorization` header with the `Bearer ` prefix.<br />This applies to `key`, `secretRef`, and `passthrough`. Entries in `credentials` carry their own location. |  | ExactlyOneOf: [header queryParameter cookie] <br />Optional: \{\} <br /> |
| `credentials` _[BackendAuthCredential](#backendauthcredential) array_ | Credentials is a list of additional credentials to inject on the backend<br />request. Each entry writes its value to the entry's location.<br />`credentials` is independent of the primary `key`/`secretRef`/`passthrough`<br />mechanism and may be set on its own or alongside it. |  | ExactlyOneOf: [secretRef gcp] <br />MaxItems: 8 <br />MinItems: 1 <br />Optional: \{\} <br /> |


#### BackendAuthCredential



BackendAuthCredential specifies one additional credential to inject on the
backend request.

_Validation:_
- ExactlyOneOf: [secretRef gcp]

_Appears in:_
- [BackendAuth](#backendauth)
- [ModelBackendAuth](#modelbackendauth)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `location` _[AuthorizationLocation](#authorizationlocation)_ | Where the credential is inserted on the backend request. |  | ExactlyOneOf: [header queryParameter cookie] <br />Required: \{\} <br /> |
| `secretRef` _[LocalSecretKeyRef](#localsecretkeyref)_ | SecretRef references a Kubernetes Secret holding the credential value, and<br />optionally overrides the key read from it. Defaults to `Authorization`,<br />matching the key convention used by the top-level `secretRef`. |  | Optional: \{\} <br /> |
| `gcp` _[GcpAuth](#gcpauth)_ | Fetches a Google Cloud access or ID token and writes it to `location`. |  | Optional: \{\} <br /> |


#### BackendAuthPassthrough







_Appears in:_
- [BackendAuth](#backendauth)
- [ModelBackendAuth](#modelbackendauth)



#### BackendConnectionPolicy



BackendConnectionPolicy configures common connection behavior for auxiliary backend calls.



_Appears in:_
- [BedrockGuardrailsPolicy](#bedrockguardrailspolicy)
- [GoogleModelArmorPolicy](#googlemodelarmorpolicy)
- [OpenAIModerationPolicy](#openaimoderationpolicy)
- [PromptGuardPolicy](#promptguardpolicy)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `tcp` _[BackendTCP](#backendtcp)_ | Settings for managing TCP connections to the backend |  | Optional: \{\} <br /> |
| `tls` _[BackendTLS](#backendtls)_ | Originates TLS to the backend. An empty object uses system trust roots and the destination<br />as SNI. |  | AtMostOneOf: [verifySubjectAltNames insecureSkipVerify] <br />Optional: \{\} <br /> |
| `http` _[BackendHTTP](#backendhttp)_ | Settings for managing HTTP requests to the backend |  | Optional: \{\} <br /> |
| `tunnel` _[BackendTunnel](#backendtunnel)_ | Settings for managing tunnel connections to the backend, like `HTTPS_PROXY` |  | ExactlyOneOf: [backendRef url] <br />Optional: \{\} <br /> |


#### BackendEviction



Settings for evicting unhealthy backends.



_Appears in:_
- [Health](#health)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `duration` _[Duration](#duration)_ | Base time a backend should be evicted after being marked unhealthy.<br />Subsequent evictions use multiplicative backoff (duration * times_evicted).<br />If all endpoints are evicted, the load balancer falls back to returning evicted endpoints<br />rather than failing entirely.<br />If unset, defaults to `3s`. |  | MaxLength: 32 <br />Pattern: `^([0-9]\{1,5\}(h\|m\|s\|ms))\{1,4\}$` <br />Type: string <br />Optional: \{\} <br /> |
| `restoreHealth` _integer_ | Health score from 0 to 100 assigned to a backend when it returns from eviction.<br />For gradual recovery, set below 100; for full recovery immediately, set 100.<br />If unset, the backend resumes with the health it had when evicted. |  | Maximum: 100 <br />Minimum: 0 <br />Optional: \{\} <br /> |
| `consecutiveFailures` _integer_ | Number of consecutive unhealthy responses required before the backend is evicted.<br />For example, a value of 5 means the backend must receive 5 unhealthy responses in a row before being evicted.<br />When both consecutiveFailures and healthThreshold are set, the backend is evicted when either condition is met.<br />When neither is set, a single unhealthy response can trigger eviction. |  | Minimum: 0 <br />Optional: \{\} <br /> |
| `healthThreshold` _integer_ | EWMA health score threshold, from 0 to 100. When set, a backend is evicted<br />only if its computed health drops below this value after an unhealthy<br />response (e.g. 50 evicts when EWMA health falls below 50%). Unlike<br />consecutiveFailures, this sliding-window average lets a single success delay<br />eviction. If both are set, either condition evicts; if neither, a single<br />unhealthy response evicts. |  | Maximum: 100 <br />Minimum: 0 <br />Optional: \{\} <br /> |


#### BackendFull







_Appears in:_
- [AgentgatewayBackendSpec](#agentgatewaybackendspec)
- [AgentgatewayPolicySpec](#agentgatewaypolicyspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `tcp` _[BackendTCP](#backendtcp)_ | Settings for managing TCP connections to the backend |  | Optional: \{\} <br /> |
| `tls` _[BackendTLS](#backendtls)_ | Originates TLS to the backend. An empty object uses system trust roots and the destination<br />as SNI. |  | AtMostOneOf: [verifySubjectAltNames insecureSkipVerify] <br />Optional: \{\} <br /> |
| `http` _[BackendHTTP](#backendhttp)_ | Settings for managing HTTP requests to the backend |  | Optional: \{\} <br /> |
| `tunnel` _[BackendTunnel](#backendtunnel)_ | Settings for managing tunnel connections to the backend, like `HTTPS_PROXY` |  | ExactlyOneOf: [backendRef url] <br />Optional: \{\} <br /> |
| `auth` _[BackendAuth](#backendauth)_ | Settings for managing authentication to the backend |  | AtMostOneOf: [key secretRef passthrough aws azure gcp oauthTokenExchange oauthClientCredentials crossAppAccess jwtSign] <br />Optional: \{\} <br /> |
| `authorization` _[Authorization](#authorization)_ | Authorization rules that clients must satisfy after this backend is selected.<br />Unlike traffic authorization, this policy is evaluated against the request<br />associated with the selected destination backend. It runs before backend<br />authentication and before request modifications from `backendRef` filters and<br />backend policies, such as URL rewrites, header modifiers, and transformations. |  | Optional: \{\} <br /> |
| `sessionAffinity` _[SessionAffinity](#sessionaffinity)_ | Configures best-effort session affinity using an existing request attribute.<br />For AI backends, this applies across the backend's provider groups and must not<br />be configured on an individual provider. |  | Optional: \{\} <br /> |
| `ai` _[BackendAI](#backendai)_ | Settings for AI workloads. This is only applicable when<br />connecting to a `Backend` of type `ai`. |  | Optional: \{\} <br /> |
| `mcp` _[BackendMCP](#backendmcp)_ | Settings for MCP workloads. This is only applicable when<br />connecting to a `Backend` of type `mcp`. |  | Optional: \{\} <br /> |
| `transformation` _[Transformation](#transformation)_ | Mutates and transforms requests and responses sent to and from the backend. |  | Optional: \{\} <br /> |
| `health` _[Health](#health)_ | Settings for passive and active health checking. |  | Optional: \{\} <br /> |
| `extAuth` _[ExtAuth](#extauth)_ | External authentication configuration for requests<br />sent to this backend. |  | Optional: \{\} <br /> |


#### BackendHTTP







_Appears in:_
- [BackendConnectionPolicy](#backendconnectionpolicy)
- [BackendFull](#backendfull)
- [BackendSimple](#backendsimple)
- [BackendWithAI](#backendwithai)
- [BedrockGuardrailsPolicy](#bedrockguardrailspolicy)
- [GoogleModelArmorPolicy](#googlemodelarmorpolicy)
- [OpenAIModerationPolicy](#openaimoderationpolicy)
- [PromptGuardPolicy](#promptguardpolicy)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `version` _[HTTPVersion](#httpversion)_ | HTTP version for backend connections. If unset: the Service `appProtocol`, `HTTP2` for gRPC,<br />the client's protocol for plaintext, or `HTTP1` for HTTPS. |  | Optional: \{\} <br /> |
| `requestTimeout` _[Duration](#duration)_ | Deadline for receiving a response from the backend. |  | MaxLength: 32 <br />Pattern: `^([0-9]\{1,5\}(h\|m\|s\|ms))\{1,4\}$` <br />Type: string <br />Optional: \{\} <br /> |


#### BackendMCP







_Appears in:_
- [BackendFull](#backendfull)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `authorization` _[Authorization](#authorization)_ | MCP backend authorization. Unlike authorization at the HTTP level, which rejects<br />unauthorized requests with a `403` error, this policy works at the<br />`MCPBackend` level.<br />List operations, such as `list_tools`, will have each item evaluated.<br />Items that do not meet the rule will be filtered.<br />Get or call operations, such as `call_tool`, will evaluate the specific<br />item and reject requests that do not meet the rule. |  | Optional: \{\} <br /> |
| `authentication` _[MCPAuthentication](#mcpauthentication)_ | Backend MCP authentication is deprecated.<br />Use `spec.traffic.jwtAuthentication.mcp` on an `AgentgatewayPolicy`<br />to authenticate requests before transformation and rate limiting. |  | Optional: \{\} <br /> |
| `guardrails` _[MCPGuardrails](#mcpguardrails)_ | Remote and in-process CEL policy processors for MCP requests and responses. |  | Optional: \{\} <br /> |


#### BackendSimple







_Appears in:_
- [BackendFull](#backendfull)
- [BackendWithAI](#backendwithai)
- [McpTarget](#mcptarget)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `tcp` _[BackendTCP](#backendtcp)_ | Settings for managing TCP connections to the backend |  | Optional: \{\} <br /> |
| `tls` _[BackendTLS](#backendtls)_ | Originates TLS to the backend. An empty object uses system trust roots and the destination<br />as SNI. |  | AtMostOneOf: [verifySubjectAltNames insecureSkipVerify] <br />Optional: \{\} <br /> |
| `http` _[BackendHTTP](#backendhttp)_ | Settings for managing HTTP requests to the backend |  | Optional: \{\} <br /> |
| `tunnel` _[BackendTunnel](#backendtunnel)_ | Settings for managing tunnel connections to the backend, like `HTTPS_PROXY` |  | ExactlyOneOf: [backendRef url] <br />Optional: \{\} <br /> |
| `auth` _[BackendAuth](#backendauth)_ | Settings for managing authentication to the backend |  | AtMostOneOf: [key secretRef passthrough aws azure gcp oauthTokenExchange oauthClientCredentials crossAppAccess jwtSign] <br />Optional: \{\} <br /> |


#### BackendTCP







_Appears in:_
- [BackendConnectionPolicy](#backendconnectionpolicy)
- [BackendFull](#backendfull)
- [BackendSimple](#backendsimple)
- [BackendWithAI](#backendwithai)
- [BedrockGuardrailsPolicy](#bedrockguardrailspolicy)
- [GoogleModelArmorPolicy](#googlemodelarmorpolicy)
- [OpenAIModerationPolicy](#openaimoderationpolicy)
- [PromptGuardPolicy](#promptguardpolicy)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `keepalive` _[Keepalive](#keepalive)_ | Settings for enabling TCP keepalives on the<br />connection. |  | Optional: \{\} <br /> |
| `connectTimeout` _[Duration](#duration)_ | Deadline for establishing a connection to<br />the destination. |  | MaxLength: 32 <br />Pattern: `^([0-9]\{1,5\}(h\|m\|s\|ms))\{1,4\}$` <br />Type: string <br />Optional: \{\} <br /> |


#### BackendTLS





_Validation:_
- AtMostOneOf: [verifySubjectAltNames insecureSkipVerify]

_Appears in:_
- [BackendConnectionPolicy](#backendconnectionpolicy)
- [BackendFull](#backendfull)
- [BackendSimple](#backendsimple)
- [BackendWithAI](#backendwithai)
- [BedrockGuardrailsPolicy](#bedrockguardrailspolicy)
- [GoogleModelArmorPolicy](#googlemodelarmorpolicy)
- [ModelPolicies](#modelpolicies)
- [OpenAIModerationPolicy](#openaimoderationpolicy)
- [PromptGuardPolicy](#promptguardpolicy)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `certificateSource` _[BackendTLSCertificateSource](#backendtlscertificatesource)_ | Source for the gateway's client identity and trust roots (`Inline` default, or `SPIFFE`). |  | Optional: \{\} <br /> |
| `mtlsCertificateRef` _[BackendTLSCertificateRef](#backendtlscertificateref) array_ | Client identity for `Inline` mutual TLS. Supply `tls.crt` and `tls.key` in the credential<br />(a Secret by default), or use pod files with kind `File`. Omitting this reference in<br />`Inline` mode sends no client certificate. `SPIFFE` supplies its own identity. |  | MaxItems: 1 <br />Optional: \{\} <br /> |
| `caCertificateRefs` _[LocalCACertificateRef](#localcacertificateref) array_ | Trust roots for `Inline` TLS; they take precedence over the mTLS credential's `ca.crt`. Not<br />allowed with a `File` credential (use `file.root`). Defaults to system roots. `SPIFFE` uses<br />its workload trust bundle. |  | MaxItems: 1 <br />Optional: \{\} <br /> |
| `insecureSkipVerify` _[InsecureTLSMode](#insecuretlsmode)_ | Skips backend certificate verification (insecure). `All` disables all verification;<br />`Hostname` checks the CA chain but ignores hostname/SAN mismatches, so prefer<br />`verifySubjectAltNames`. |  | Optional: \{\} <br /> |
| `sni` _[SNI](#sni)_ | SNI for the TLS handshake. Defaults to the destination hostname. |  | MaxLength: 253 <br />MinLength: 1 <br />Pattern: `^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$` <br />Optional: \{\} <br /> |
| `verifySubjectAltNames` _[ShortString](#shortstring) array_ | SANs accepted for the server certificate; defaults to the destination hostname.<br />With SPIFFE, accepts DNS names or SPIFFE IDs; only SPIFFE IDs select federated bundles.<br />If omitted with SPIFFE, accepts any SVID in the local trust domain. |  | MaxItems: 16 <br />MaxLength: 256 <br />MinItems: 1 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `alpnProtocols` _[TinyString](#tinystring)_ | ALPN protocols for the TLS handshake. Defaults to `["h2", "http/1.1"]`. |  | MaxItems: 16 <br />MaxLength: 64 <br />MinItems: 1 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `keyExchangeGroups` _[KeyExchangeGroup](#keyexchangegroup) array_ | Ordered list of key exchange groups for a TLS connection.<br />For example: `X25519_MLKEM768,X25519`. |  | Optional: \{\} <br /> |


#### BackendTLSCertificateRef



Client credential: a same-namespace `Secret`, a custom credential (`group`/`kind`), or files
(kind `File`).



_Appears in:_
- [BackendTLS](#backendtls)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `name` _[ObjectName](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#objectname)_ | Name of the referenced credential. Required unless `kind` is `File`. |  | Optional: \{\} <br /> |
| `group` _string_ | API group of the referenced credential; empty selects the core API group. |  | Optional: \{\} <br /> |
| `kind` _string_ | Kind of the referenced credential; empty defaults to `Secret`. `File` reads from `file`. |  | Optional: \{\} <br /> |
| `file` _[BackendTLSFile](#backendtlsfile)_ | Paths on the agentgateway pod, which must be allowed by `fileAccess`. Required when `kind` is<br />`File`. |  | Optional: \{\} <br /> |


#### BackendTLSCertificateSource

_Underlying type:_ _string_

BackendTLSCertificateSource selects where the gateway's client identity and trust roots come
from when originating TLS to a backend.



_Appears in:_
- [BackendTLS](#backendtls)

| Field | Description |
| --- | --- |
| `Inline` | BackendTLSCertificateSourceInline uses the inline `mtlsCertificateRef`/`caCertificateRefs`<br />(or the system trust roots when unset). This is the default.<br /> |
| `SPIFFE` | BackendTLSCertificateSourceSPIFFE sources the gateway's X.509-SVID and trust bundle from<br />the SPIFFE Workload API (mutual TLS).<br /> |


#### BackendTLSFile



BackendTLSFile references client certificate, key and CA bundle files on the agentgateway
pod's local filesystem. The controller does not read them; it forwards the paths to the gateway.



_Appears in:_
- [BackendTLSCertificateRef](#backendtlscertificateref)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `cert` _[LongString](#longstring)_ | Path to the client certificate file. |  | MaxLength: 1024 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `key` _[LongString](#longstring)_ | Path to the client certificate's private key file. |  | MaxLength: 1024 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `root` _[LongString](#longstring)_ | CA bundle file used to verify the backend. Defaults to the system's trusted certificates. |  | MaxLength: 1024 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### BackendTunnel





_Validation:_
- ExactlyOneOf: [backendRef url]

_Appears in:_
- [BackendConnectionPolicy](#backendconnectionpolicy)
- [BackendFull](#backendfull)
- [BackendSimple](#backendsimple)
- [BackendWithAI](#backendwithai)
- [BedrockGuardrailsPolicy](#bedrockguardrailspolicy)
- [GoogleModelArmorPolicy](#googlemodelarmorpolicy)
- [ModelPolicies](#modelpolicies)
- [OpenAIModerationPolicy](#openaimoderationpolicy)
- [PromptGuardPolicy](#promptguardpolicy)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `backendRef` _[BackendObjectReference](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#backendobjectreference)_ | Backend for this policy; mutually exclusive with `url`. |  | Optional: \{\} <br /> |
| `url` _[LongString](#longstring)_ | HTTP(S) endpoint for this policy; mutually exclusive with `backendRef`. `https` enables<br />backend TLS. The host is used as-is, so a Service hostname gets no Service policies or load<br />balancing. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^https?://[^/?#@]+(/[^?#]*)?$` <br />Optional: \{\} <br /> |
| `mode` _[BackendTunnelMode](#backendtunnelmode)_ | How requests are sent through the proxy.<br />Defaults to `Auto`. |  | Optional: \{\} <br /> |


#### BackendTunnelMode

_Underlying type:_ _string_





_Appears in:_
- [BackendTunnel](#backendtunnel)

| Field | Description |
| --- | --- |
| `Auto` | Auto uses CONNECT for TLS and non-HTTP transports, and absolute-form requests for plaintext HTTP.<br /> |
| `Connect` | Connect uses CONNECT for all transports, including plaintext HTTP.<br /> |


#### BackendWithAI







_Appears in:_
- [NamedLLMProvider](#namedllmprovider)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `tcp` _[BackendTCP](#backendtcp)_ | Settings for managing TCP connections to the backend |  | Optional: \{\} <br /> |
| `tls` _[BackendTLS](#backendtls)_ | Originates TLS to the backend. An empty object uses system trust roots and the destination<br />as SNI. |  | AtMostOneOf: [verifySubjectAltNames insecureSkipVerify] <br />Optional: \{\} <br /> |
| `http` _[BackendHTTP](#backendhttp)_ | Settings for managing HTTP requests to the backend |  | Optional: \{\} <br /> |
| `tunnel` _[BackendTunnel](#backendtunnel)_ | Settings for managing tunnel connections to the backend, like `HTTPS_PROXY` |  | ExactlyOneOf: [backendRef url] <br />Optional: \{\} <br /> |
| `auth` _[BackendAuth](#backendauth)_ | Settings for managing authentication to the backend |  | AtMostOneOf: [key secretRef passthrough aws azure gcp oauthTokenExchange oauthClientCredentials crossAppAccess jwtSign] <br />Optional: \{\} <br /> |
| `authorization` _[Authorization](#authorization)_ | Authorization rules that clients must satisfy after this AI provider is selected. |  | Optional: \{\} <br /> |
| `ai` _[BackendAI](#backendai)_ | Settings for AI workloads. This is only applicable when<br />connecting to a `Backend` of type `ai`. |  | Optional: \{\} <br /> |
| `transformation` _[Transformation](#transformation)_ | Mutates and transforms requests and responses sent to and from the backend. |  | Optional: \{\} <br /> |
| `health` _[Health](#health)_ | Settings for passive and active health checking. |  | Optional: \{\} <br /> |


#### BasicAuthentication





_Validation:_
- ExactlyOneOf: [users secretRef]

_Appears in:_
- [Traffic](#traffic)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `mode` _[BasicAuthenticationMode](#basicauthenticationmode)_ | Validation mode for basic authentication. Defaults to `Strict`. |  | Optional: \{\} <br /> |
| `realm` _string_ | `realm` value to return in the `WWW-Authenticate`<br />header for failed authentication requests. If unset, `Restricted` will<br />be used. |  | Optional: \{\} <br /> |
| `users` _string array_ | Inline `htpasswd` lines (`user:hash`) to accept. Passwords must be hashed (MD5, bcrypt,<br />crypt, or SHA-1), for example with `htpasswd`. |  | MaxItems: 256 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `secretRef` _[LocalSecretKeyRef](#localsecretkeyref)_ | Credential (a `Secret` by default) holding a complete `.htaccess` file under `.htaccess`, or<br />`secretRef.key`. Passwords must be hashed (MD5, bcrypt, crypt, or SHA-1), for example with<br />`htpasswd`. |  | Optional: \{\} <br /> |
| `location` _[AuthorizationExtractionLocation](#authorizationextractionlocation)_ | Where Basic credentials are read from.<br />If omitted, credentials are read from the `Authorization` header with the `Basic ` prefix. |  | ExactlyOneOf: [header queryParameter cookie expression] <br />Optional: \{\} <br /> |


#### BasicAuthenticationMode

_Underlying type:_ _string_





_Appears in:_
- [BasicAuthentication](#basicauthentication)

| Field | Description |
| --- | --- |
| `Strict` | A valid username and password must be present.<br />This is the default option.<br /> |
| `Optional` | If a username and password exists, validate it.<br />Warning: this allows requests without a username!<br /> |


#### BedrockConfig







_Appears in:_
- [LLMProvider](#llmprovider)
- [NamedLLMProvider](#namedllmprovider)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `region` _string_ | AWS region to use for the backend.<br />Defaults to `us-east-1` if not specified. |  | MaxLength: 63 <br />MinLength: 1 <br />Pattern: `^[a-z0-9-]+$` <br />Optional: \{\} <br /> |
| `guardrail` _[AWSGuardrailConfig](#awsguardrailconfig)_ | Guardrail policy to use for the backend. See<br /><https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails.html>.<br />If not specified, the AWS Guardrail policy will not be used. |  | Optional: \{\} <br /> |
| `endpointPreference` _[BedrockEndpointPreference](#bedrockendpointpreference)_ | EndpointPreference selects which Bedrock API surface to prefer.<br />Defaults to `RuntimePreferred`, preferring runtime over mantle.<br />Decides which endpoint to pick mainly based on the catalog tags<br />`mantle` and `runtime`. |  | Optional: \{\} <br /> |
| `model` _[ShortString](#shortstring)_ | Model name override, such as `gpt-4o-mini`.<br />If unset, the model name is taken from the request. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### BedrockEndpointPreference

_Underlying type:_ _string_

BedrockEndpointPreference selects the Bedrock API endpoint preference.



_Appears in:_
- [BedrockConfig](#bedrockconfig)
- [BedrockSettings](#bedrocksettings)

| Field | Description |
| --- | --- |
| `RuntimePreferred` | BedrockEndpointPreferenceRuntimePreferred uses Runtime by default and routes to<br />Mantle only for models the catalog tags `mantle` but not `runtime`. This is the default.<br /> |
| `MantlePreferred` | BedrockEndpointPreferenceMantlePreferred uses Mantle by default and routes to<br />Runtime only for models the catalog tags `runtime` but not `mantle`.<br /> |
| `MantleOnly` | BedrockEndpointPreferenceMantleOnly always uses the Mantle endpoint, regardless of catalog tags.<br /> |
| `RuntimeOnly` | BedrockEndpointPreferenceRuntimeOnly always uses the Runtime endpoint, regardless of catalog tags.<br /> |


#### BedrockGuardrails







_Appears in:_
- [PromptguardRequest](#promptguardrequest)
- [PromptguardResponse](#promptguardresponse)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `failureMode` _[FailureMode](#failuremode)_ | On provider error: `FailClosed` (default) rejects, `FailOpen` continues. |  | Optional: \{\} <br /> |
| `identifier` _[ShortString](#shortstring)_ | Identifier of the Guardrail policy to use for the backend. |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `version` _[ShortString](#shortstring)_ | Version of the Guardrail policy to use for the backend. |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `region` _[ShortString](#shortstring)_ | AWS region where the guardrail is deployed, for example<br />`us-west-2`). |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `action` _[RejectAuditAction](#rejectauditaction)_ | `Reject` (default) enforces the guardrail, blocking or masking content; `Audit` invokes it<br />and records the assessment without blocking or masking. |  | Optional: \{\} <br /> |
| `policies` _[BedrockGuardrailsPolicy](#bedrockguardrailspolicy)_ | Policies for communicating with the provider.<br />This field is deprecated; prefer `policies` on the prompt guard entry.<br />It may not be set together with the guard-level `policies`. |  | Optional: \{\} <br /> |


#### BedrockGuardrailsAuth



BedrockGuardrailsAuth configures credentials for AWS Bedrock Guardrails requests.

_Validation:_
- ExactlyOneOf: [key secretRef aws]

_Appears in:_
- [BedrockGuardrailsPolicy](#bedrockguardrailspolicy)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `aws` _[AwsAuth](#awsauth)_ | AWS authentication method for Bedrock Guardrails. Use `aws: \{\}` for<br />default AWS SDK credential discovery. |  | Optional: \{\} <br /> |
| `key` _string_ | Inline API key to use as the value of the `Authorization` header.<br />This option is the least secure; usage of a `Secret` is preferred. |  | MaxLength: 2048 <br />Optional: \{\} <br /> |
| `secretRef` _[LocalSecretKeyRef](#localsecretkeyref)_ | Credential source for the API key, defaulting to a Kubernetes `Secret`.<br />By default, the value is read from the `Authorization` key; set<br />`secretRef.key` to override it. A `Bearer ` prefix is stripped only from<br />the default `Authorization` key. |  | Optional: \{\} <br /> |
| `location` _[AuthorizationLocation](#authorizationlocation)_ | Where API keys are inserted. Defaults to the `Authorization` header with<br />the `Bearer ` prefix. Applies to `key` and `secretRef`. |  | ExactlyOneOf: [header queryParameter cookie] <br />Optional: \{\} <br /> |


#### BedrockGuardrailsPolicy



BedrockGuardrailsPolicy configures calls to AWS Bedrock Guardrails.



_Appears in:_
- [BedrockGuardrails](#bedrockguardrails)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `tcp` _[BackendTCP](#backendtcp)_ | Settings for managing TCP connections to the backend |  | Optional: \{\} <br /> |
| `tls` _[BackendTLS](#backendtls)_ | Originates TLS to the backend. An empty object uses system trust roots and the destination<br />as SNI. |  | AtMostOneOf: [verifySubjectAltNames insecureSkipVerify] <br />Optional: \{\} <br /> |
| `http` _[BackendHTTP](#backendhttp)_ | Settings for managing HTTP requests to the backend |  | Optional: \{\} <br /> |
| `tunnel` _[BackendTunnel](#backendtunnel)_ | Settings for managing tunnel connections to the backend, like `HTTPS_PROXY` |  | ExactlyOneOf: [backendRef url] <br />Optional: \{\} <br /> |
| `auth` _[BedrockGuardrailsAuth](#bedrockguardrailsauth)_ | Settings for authenticating to AWS Bedrock Guardrails. |  | ExactlyOneOf: [key secretRef aws] <br />Optional: \{\} <br /> |


#### BedrockSettings







_Appears in:_
- [AgentgatewayModelSpec](#agentgatewaymodelspec)
- [BedrockConfig](#bedrockconfig)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `region` _string_ | AWS region to use for the backend.<br />Defaults to `us-east-1` if not specified. |  | MaxLength: 63 <br />MinLength: 1 <br />Pattern: `^[a-z0-9-]+$` <br />Optional: \{\} <br /> |
| `guardrail` _[AWSGuardrailConfig](#awsguardrailconfig)_ | Guardrail policy to use for the backend. See<br /><https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails.html>.<br />If not specified, the AWS Guardrail policy will not be used. |  | Optional: \{\} <br /> |
| `endpointPreference` _[BedrockEndpointPreference](#bedrockendpointpreference)_ | EndpointPreference selects which Bedrock API surface to prefer.<br />Defaults to `RuntimePreferred`, preferring runtime over mantle.<br />Decides which endpoint to pick mainly based on the catalog tags<br />`mantle` and `runtime`. |  | Optional: \{\} <br /> |


#### BodySendMode

_Underlying type:_ _string_

How HTTP bodies are delivered to the external processor.



_Appears in:_
- [ProcessingOptions](#processingoptions)

| Field | Description |
| --- | --- |
| `None` | BodySendModeNone does not send the body to the external processor.<br /> |
| `Buffered` | BodySendModeBuffered buffers the full body before sending it to the<br />external processor. Returns an error if the body exceeds the<br />configured body buffer limit.<br /> |
| `BufferedPartial` | BodySendModeBufferedPartial buffers up to the configured body buffer limit.<br />If the body exceeds that limit, it sends the buffered prefix instead of<br />returning an error.<br /> |
| `FullDuplexStreamed` | BodySendModeFullDuplexStreamed streams the body to the external processor.<br /> |


#### Buffer







_Appears in:_
- [Traffic](#traffic)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `request` _[BufferBody](#bufferbody)_ | Request body buffering settings. |  | Optional: \{\} <br /> |
| `response` _[BufferBody](#bufferbody)_ | Response body buffering settings. |  | Optional: \{\} <br /> |


#### BufferBody







_Appears in:_
- [Buffer](#buffer)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `maxBytes` _[ByteSize](#bytesize)_ | Maximum number of bytes to buffer from the request or response body.<br />If unset, defaults to the global proxy setting, which defaults to 2Mi. |  | MaxLength: 32 <br />MinLength: 1 <br />Pattern: `^[+-]?([0-9]+(\.[0-9]*)?\|\.[0-9]+)(([KMGTPE]i)\|[numkMGTPE]\|[eE](\+?0*([0-9]\|1[0-8])\|-0*[0-9]))?$` <br />XIntOrString: \{\} <br />Optional: \{\} <br /> |
| `failureMode` _[FailureMode](#failuremode)_ | Behavior when the request or response body exceeds the buffer limit.<br />If unset, defaults to FailClosed, returning 413 for oversized requests and 502 for oversized responses. |  | Optional: \{\} <br /> |


#### BuiltIn

_Underlying type:_ _string_

Built-in regex patterns for specific types of strings in prompts.
For example, if you specify `CreditCard`, any credit card numbers
in the request or response are matched.



_Appears in:_
- [Regex](#regex)

| Field | Description |
| --- | --- |
| `Ssn` | Default regex matching for Social Security numbers.<br /> |
| `CreditCard` | Default regex matching for credit card numbers.<br /> |
| `PhoneNumber` | Default regex matching for phone numbers.<br /> |
| `Email` | Default regex matching for email addresses.<br /> |
| `CaSin` | Default regex matching for Canadian Social Insurance Numbers.<br /> |


#### ByteSize



Byte quantity that must fit in the data plane size limit.

_Validation:_
- MaxLength: 32
- MinLength: 1
- Pattern: `^[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)(([KMGTPE]i)|[numkMGTPE]|[eE](\+?0*([0-9]|1[0-8])|-0*[0-9]))?$`
- XIntOrString: {}

_Appears in:_
- [BufferBody](#bufferbody)
- [ExtAuthBody](#extauthbody)
- [FrontendHTTP](#frontendhttp)
- [OtlpExportBatch](#otlpexportbatch)
- [OtlpExportQueue](#otlpexportqueue)



#### CELExpression

_Underlying type:_ _string_

A Common Expression Language (CEL) expression.

_Validation:_
- MaxLength: 16384
- MinLength: 1

_Appears in:_
- [AccessLog](#accesslog)
- [AgentExtAuthGRPC](#agentextauthgrpc)
- [AgentExtAuthHTTP](#agentextauthhttp)
- [AttributeAdd](#attributeadd)
- [AuthorizationExtractionLocation](#authorizationextractionlocation)
- [AuthorizationPolicy](#authorizationpolicy)
- [AwsAssumeRole](#awsassumerole)
- [AwsSessionTag](#awssessiontag)
- [CalloutCache](#calloutcache)
- [CalloutModelRouting](#calloutmodelrouting)
- [ConcurrencyLimit](#concurrencylimit)
- [ConditionalModelTarget](#conditionalmodeltarget)
- [CustomResponse](#customresponse)
- [Delay](#delay)
- [DirectResponse](#directresponse)
- [DirectResponseConditional](#directresponseconditional)
- [DirectResponseHeader](#directresponseheader)
- [DirectResponseOrConditional](#directresponseorconditional)
- [ExtAuthCache](#extauthcache)
- [ExtAuthConditional](#extauthconditional)
- [ExtProc](#extproc)
- [ExtProcConditional](#extprocconditional)
- [ExtProcOrConditional](#extprocorconditional)
- [FieldTransformation](#fieldtransformation)
- [HeaderTransformation](#headertransformation)
- [Health](#health)
- [JwtSignAuth](#jwtsignauth)
- [LocalRateLimit](#localratelimit)
- [MCPGuardrailsExpression](#mcpguardrailsexpression)
- [MCPGuardrailsRemote](#mcpguardrailsremote)
- [McpListCache](#mcplistcache)
- [McpTargetSelector](#mcptargetselector)
- [NamespacedMetadataContext](#namespacedmetadatacontext)
- [OAuthClientCredentials](#oauthclientcredentials)
- [OAuthTokenExchange](#oauthtokenexchange)
- [OtlpAccessLog](#otlpaccesslog)
- [RateLimitDescriptor](#ratelimitdescriptor)
- [RateLimitDescriptorEntry](#ratelimitdescriptorentry)
- [RateLimitsConditional](#ratelimitsconditional)
- [ResourceAdd](#resourceadd)
- [Retry](#retry)
- [SessionAffinity](#sessionaffinity)
- [Tracing](#tracing)
- [Transform](#transform)
- [TransformationConditional](#transformationconditional)
- [Webhook](#webhook)



#### CORS







_Appears in:_
- [Traffic](#traffic)



#### CSRF







_Appears in:_
- [Traffic](#traffic)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `additionalOrigins` _[ShortString](#shortstring) array_ | Additional source origins that will be<br />allowed in addition to the destination origin. The `Origin` consists of<br />a scheme and a host, with an optional port, and takes the form<br />`<scheme>://<host>(:<port>)`. |  | MaxItems: 16 <br />MaxLength: 256 <br />MinItems: 1 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### CalloutCache







_Appears in:_
- [CalloutModelRouting](#calloutmodelrouting)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `key` _[CELExpression](#celexpression) array_ | Ordered list of CEL expressions evaluated against the request to<br />construct the cache key. |  | MaxItems: 16 <br />MaxLength: 16384 <br />MinItems: 1 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `ttl` _[CELExpression](#celexpression)_ | Duration string, such as `5m`, or a CEL expression that returns the<br />duration that a cached callout response may be reused, or a timestamp<br />when it expires. The expression is evaluated with `callout` available,<br />before `transformation` is applied. |  | MaxLength: 16384 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `maxEntries` _integer_ | Maximum number of callout responses to keep in the cache. If unset, this<br />defaults to 10000. |  | Minimum: 1 <br />Optional: \{\} <br /> |


#### CalloutModelRouting





_Validation:_
- ExactlyOneOf: [backendRef url]

_Appears in:_
- [VirtualModel](#virtualmodel)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `backendRef` _[BackendObjectReference](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#backendobjectreference)_ | Backend for this policy; mutually exclusive with `url`. |  | Optional: \{\} <br /> |
| `url` _[LongString](#longstring)_ | HTTP(S) endpoint for this policy; mutually exclusive with `backendRef`. `https` enables<br />backend TLS. The host is used as-is, so a Service hostname gets no Service policies or load<br />balancing. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^https?://[^/?#@]+(/[^?#]*)?$` <br />Optional: \{\} <br /> |
| `headers` _object (keys:string, values:[CELExpression](#celexpression))_ | Headers to set on the callout request, computed from CEL expressions.<br />Keys may be header names or the `:path`, `:method`, and `:authority`<br />pseudo-headers. |  | MaxProperties: 64 <br />Optional: \{\} <br /> |
| `body` _[CELExpression](#celexpression)_ | CEL expression that computes the callout request body. Strings and bytes<br />are used directly; other values are JSON-encoded. If unset, the original<br />request body is forwarded. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `transformation` _object (keys:string, values:[CELExpression](#celexpression))_ | CEL expressions that compute request payload fields from the callout<br />response, overriding existing values. `callout.headers` holds the response<br />headers and `callout.body` the decoded JSON response body. `model` is<br />required and selects the concrete model name, which is matched against the<br />effective match.model of models attached to the same listener. |  | MaxProperties: 64 <br />MinProperties: 1 <br />Required: \{\} <br /> |
| `fallback` _[ModelTargetReference](#modeltargetreference)_ | Model used when the callout fails, returns a non-2xx or non-JSON<br />response, or selects an unknown model. `transformation` is not applied to<br />the fallback. If unset, the request is rejected. |  | Optional: \{\} <br /> |
| `cache` _[CalloutCache](#calloutcache)_ | Reuse callout responses using CEL expressions as the cache key. On a cache<br />hit, `transformation` is evaluated against the cached response. Keying on<br />a session identifier makes routing sticky for that session. |  | Optional: \{\} <br /> |


#### CipherSuite

_Underlying type:_ _string_





_Appears in:_
- [FrontendTLS](#frontendtls)

| Field | Description |
| --- | --- |
| `TLS13_AES_256_GCM_SHA384` | TLS 1.3 cipher suites<br /> |
| `TLS13_AES_128_GCM_SHA256` |  |
| `TLS13_CHACHA20_POLY1305_SHA256` |  |
| `TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384` | TLS 1.2 cipher suites<br /> |
| `TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256` |  |
| `TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305_SHA256` |  |
| `TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384` |  |
| `TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256` |  |
| `TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305_SHA256` |  |


#### Compression







_Appears in:_
- [Traffic](#traffic)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `response` _[CompressionResponse](#compressionresponse)_ | Compression applied to responses sent to the client. |  | Optional: \{\} <br /> |
| `request` _[CompressionRequest](#compressionrequest)_ | Compression applied to requests received from the client. |  | Optional: \{\} <br /> |


#### CompressionAlgorithm

_Underlying type:_ _string_





_Appears in:_
- [RequestDecompression](#requestdecompression)
- [ResponseCompression](#responsecompression)

| Field | Description |
| --- | --- |
| `Gzip` |  |
| `Brotli` |  |
| `Deflate` |  |
| `Zstd` |  |


#### CompressionRequest







_Appears in:_
- [Compression](#compression)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `decompress` _[RequestDecompression](#requestdecompression)_ | Decompresses request bodies before route-level body-aware policies (rate limiting,<br />ext_proc, transformations) run and before forwarding to the backend. Authentication,<br />authorization and gateway-phase policies run first and observe the encoded body. |  | Optional: \{\} <br /> |


#### CompressionResponse







_Appears in:_
- [Compression](#compression)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `compress` _[ResponseCompression](#responsecompression)_ | Compresses response bodies when the client advertises support in Accept-Encoding.<br />Only textual content types (JSON, HTML, CSS, JavaScript, XML, plain text, SVG) with a known<br />length of at least 32 bytes are compressed, so streamed responses are sent as-is.<br />Responses that are already encoded, partial (`Content-Range`), or marked `no-transform`<br />are never compressed. |  | Optional: \{\} <br /> |


#### ConcurrencyLimit



Limits how many requests may be in flight at once for a key. A slot is taken when a request is
admitted and released when its response has been fully sent. Counts are kept on each proxy
instance, without coordination between instances.



_Appears in:_
- [RateLimits](#ratelimits)
- [RateLimitsOrConditional](#ratelimitsorconditional)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `limit` _integer_ | Maximum number of in-flight requests allowed per key. Requests over the limit fail with a<br />`429` error. |  | Minimum: 1 <br />Required: \{\} <br /> |
| `key` _[CELExpression](#celexpression)_ | CEL expression selecting the counter, for example `jwt.sub` or<br />`jwt.sub + "/" + llm.requestModel`. Each distinct value gets its own counter. Requests<br />without a key, or whose key is empty or cannot be evaluated, share one counter. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### ConditionalModelRouting







_Appears in:_
- [VirtualModel](#virtualmodel)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `targets` _[ConditionalModelTarget](#conditionalmodeltarget) array_ | Model targets evaluated in order. The first matching condition is<br />selected. One final target may omit when to act as the fallback. Targets<br />may be concrete or virtual models. |  | MaxItems: 64 <br />MinItems: 1 <br />Required: \{\} <br /> |


#### ConditionalModelTarget







_Appears in:_
- [ConditionalModelRouting](#conditionalmodelrouting)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `modelRef` _[ModelObjectReference](#modelobjectreference)_ | Same-namespace model resource selected by this target. |  | Required: \{\} <br /> |
| `model` _[LongString](#longstring)_ | Concrete model name selected through the referenced model. It is required<br />when modelRef points to a wildcard match.model. When omitted, the referenced<br />model's exact effective match.model is used. |  | MaxLength: 1024 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `when` _[CELExpression](#celexpression)_ | CEL expression that must evaluate to true for this target to be selected.<br />Omit only on the final fallback target. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |






#### ConfigMapSelector







_Appears in:_
- [APIKeyAuthentication](#apikeyauthentication)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `matchLabels` _object (keys:string, values:string)_ | Labels that must be present on each selected ConfigMap. |  | Required: \{\} <br /> |


#### ContentScope

_Underlying type:_ _string_

Which category of request or response content a prompt guard inspects.
Encrypted payloads are excluded. Signed response payloads are scanned but
a mask that would change them rejects the response instead.



_Appears in:_
- [PromptguardRequest](#promptguardrequest)
- [PromptguardResponse](#promptguardresponse)

| Field | Description |
| --- | --- |
| `SystemPrompt` | The system/developer prompt.<br /> |
| `Messages` | Regular user/assistant message text, including plaintext reasoning.<br /> |
| `ToolOutput` | Tool call results, including results from serverside tools.<br /> |
| `ToolInput` | Tool call arguments, usually produced by the model.<br /> |


#### CopilotConfig



Settings for the GitHub Copilot LLM provider.



_Appears in:_
- [LLMProvider](#llmprovider)
- [NamedLLMProvider](#namedllmprovider)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `model` _[ShortString](#shortstring)_ | Model name override.<br />If unset, the model name is taken from the request. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### CrossAppAccessAuth



Cross App Access settings for backend authentication.



_Appears in:_
- [BackendAuth](#backendauth)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `identityProvider` _[CrossAppAccessEndpoint](#crossappaccessendpoint)_ | User identity provider authorization server, used for the RFC 8693 ID-JAG exchange. |  | ExactlyOneOf: [backendRef url] <br />Required: \{\} <br /> |
| `resourceAuthorizationServer` _[CrossAppAccessEndpoint](#crossappaccessendpoint)_ | Resource authorization server, used for the RFC 7523 jwt-bearer exchange. |  | ExactlyOneOf: [backendRef url] <br />Required: \{\} <br /> |
| `audience` _[ShortString](#shortstring)_ | Identifier of the resource authorization server. The issued ID-JAG is bound to this audience. |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `resources` _string array_ | Resources sent to the token endpoint. |  | MaxItems: 64 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `scopes` _string array_ | Scopes requested when obtaining the ID-JAG from the identity provider. |  | MaxItems: 64 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `accessTokenScopes` _string_ | Scopes requested when exchanging the ID-JAG for an access token.<br />When omitted, defaults to Scopes. Set to an empty list to omit scope. |  | MaxItems: 64 <br />Optional: \{\} <br /> |
| `subjectToken` _[CrossAppAccessSubjectToken](#crossappaccesssubjecttoken)_ | Subject token sent to the identity provider. Defaults to an OpenID Connect<br />ID token read from the Authorization Bearer header. |  | Optional: \{\} <br /> |
| `cache` _[OAuthTokenCache](#oauthtokencache)_ | Response cache configuration. |  | Optional: \{\} <br /> |


#### CrossAppAccessEndpoint





_Validation:_
- ExactlyOneOf: [backendRef url]

_Appears in:_
- [CrossAppAccessAuth](#crossappaccessauth)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `backendRef` _[BackendObjectReference](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#backendobjectreference)_ | Backend for this policy; mutually exclusive with `url`. |  | Optional: \{\} <br /> |
| `url` _[LongString](#longstring)_ | HTTP(S) endpoint for this policy; mutually exclusive with `backendRef`. `https` enables<br />backend TLS. The host is used as-is, so a Service hostname gets no Service policies or load<br />balancing. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^https?://[^/?#@]+(/[^?#]*)?$` <br />Optional: \{\} <br /> |
| `path` _string_ | Token endpoint path; defaults to "/". Must start with "/". |  | Pattern: `^/` <br />Optional: \{\} <br /> |
| `clientAuth` _[OAuthClientAuth](#oauthclientauth)_ | Client authentication for the token endpoint. |  | Required: \{\} <br /> |


#### CrossAppAccessSubjectToken







_Appears in:_
- [CrossAppAccessAuth](#crossappaccessauth)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `source` _[AuthorizationExtractionLocation](#authorizationextractionlocation)_ | Where to read the subject token. Defaults to the Authorization Bearer header. |  | ExactlyOneOf: [header queryParameter cookie expression] <br />Optional: \{\} <br /> |
| `tokenType` _[OAuthTokenType](#oauthtokentype)_ | OAuth RFC 8693 subject token type. Defaults to IdToken |  | Optional: \{\} <br /> |


#### CustomProvider



Provider with explicit API format support and an explicit target.



_Appears in:_
- [LLMProvider](#llmprovider)
- [NamedLLMProvider](#namedllmprovider)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `backendRef` _[LocalBackendObjectReference](#localbackendobjectreference)_ | Kubernetes backend that serves this provider.<br />`backendRef` may target only a namespace-local Service or InferencePool.<br />If unset, host and port must be set on the parent provider. |  | Optional: \{\} <br /> |
| `providerOverride` _[ShortString](#shortstring)_ | Provider identity used for cost-catalog lookup and telemetry.<br />Defaults to "custom" when unset. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `formats` _[ProviderFormatConfig](#providerformatconfig) array_ | Provider-native API formats this provider supports. |  | MaxItems: 6 <br />MinItems: 1 <br />Required: \{\} <br /> |
| `model` _[ShortString](#shortstring)_ | Model name override, such as `gpt-oss`.<br />If unset, the model name is taken from the request. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### CustomProviderSettings



Provider settings with explicit API format support and an explicit target.
Use this for local, self-hosted, or OpenAI-compatible providers whose
supported request/response formats are not fully described by the managed
provider types.



_Appears in:_
- [AgentgatewayModelSpec](#agentgatewaymodelspec)
- [CustomProvider](#customprovider)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `backendRef` _[LocalBackendObjectReference](#localbackendobjectreference)_ | Kubernetes backend that serves this provider.<br />`backendRef` may target only a namespace-local Service or InferencePool.<br />If unset, host and port must be set on the parent provider. |  | Optional: \{\} <br /> |
| `providerOverride` _[ShortString](#shortstring)_ | Provider identity used for cost-catalog lookup and telemetry.<br />Defaults to "custom" when unset. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `formats` _[ProviderFormatConfig](#providerformatconfig) array_ | Provider-native API formats this provider supports. |  | MaxItems: 6 <br />MinItems: 1 <br />Required: \{\} <br /> |


#### CustomResponse



Response to return to the client if request content
is matched against a regex pattern and the action is `Reject`.



_Appears in:_
- [PromptguardRequest](#promptguardrequest)
- [PromptguardResponse](#promptguardresponse)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `message` _string_ | Custom response message to return to the client. If not specified, defaults to<br />`The request was rejected due to inappropriate content`. |  | Optional: \{\} <br /> |
| `bodyExpression` _[CELExpression](#celexpression)_ | CEL expression that produces the response body. `guardrails[0]` describes<br />the guard that rejected. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `statusCode` _integer_ | Status code to return to the client. Defaults to 403. |  | Maximum: 599 <br />Minimum: 200 <br />Optional: \{\} <br /> |
| `headers` _HTTPHeader array_ | Headers to include in the rejection response. |  | Optional: \{\} <br /> |


#### DatabricksConfig







_Appears in:_
- [LLMProvider](#llmprovider)
- [NamedLLMProvider](#namedllmprovider)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `workspace` _[ShortString](#shortstring)_ | The Databricks workspace host, such as `my-workspace.cloud.databricks.com`. |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `model` _[ShortString](#shortstring)_ | Model name override, such as `system.ai.claude-sonnet-4-5`.<br />If unset, the model name is taken from the request. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### DatabricksSettings



Settings for the [Databricks](https://docs.databricks.com/aws/en/ai-gateway/) LLM provider.
Requests use the workspace's Unity AI Gateway, where models are addressed by their Unity
Catalog name, such as `system.ai.claude-sonnet-4-5`.



_Appears in:_
- [AgentgatewayModelSpec](#agentgatewaymodelspec)
- [DatabricksConfig](#databricksconfig)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `workspace` _[ShortString](#shortstring)_ | The Databricks workspace host, such as `my-workspace.cloud.databricks.com`. |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |


#### Delay



Artificial latency injection for fault-injection testing.



_Appears in:_
- [Traffic](#traffic)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `duration` _[CELExpression](#celexpression)_ | Latency to inject before forwarding the request to the backend. Either a duration string such<br />as `2s`, or a CEL expression evaluated against the request that returns a duration (e.g.<br />`duration("500ms")`) or a number interpreted as milliseconds (e.g. `random() < 0.1 ? 500 : 0`<br />for probabilistic delay, or `int(random() * 500)` for jitter). A non-positive result injects<br />no delay.<br />The injected delay counts against the request timeout. |  | MaxLength: 16384 <br />MinLength: 1 <br />Required: \{\} <br /> |


#### DirectResponse



Direct response policy.



_Appears in:_
- [DirectResponseConditional](#directresponseconditional)
- [DirectResponseOrConditional](#directresponseorconditional)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `status` _integer_ | HTTP status code to return. |  | Maximum: 599 <br />Minimum: 200 <br />Optional: \{\} <br /> |
| `body` _string_ | Content to return in the HTTP response body.<br />The maximum length of the body is restricted to prevent excessively large responses.<br />If this field is omitted, no body is included in the response. |  | MaxLength: 4096 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `bodyExpression` _[CELExpression](#celexpression)_ | CEL expression that produces the HTTP response body.<br />Strings and bytes are written directly; other values are serialized as JSON.<br />If this field is omitted, no expression body is included in the response. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `headers` _[DirectResponseHeader](#directresponseheader) array_ | Response headers to set on the direct response. |  | MaxItems: 16 <br />MinItems: 1 <br />Optional: \{\} <br /> |


#### DirectResponseConditional







_Appears in:_
- [DirectResponseOrConditional](#directresponseorconditional)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `condition` _[CELExpression](#celexpression)_ | CEL expression that must evaluate to true for this policy to execute. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `policy` _[DirectResponse](#directresponse)_ | Policy to apply when the condition matches. |  | Required: \{\} <br /> |


#### DirectResponseHeader







_Appears in:_
- [DirectResponse](#directresponse)
- [DirectResponseOrConditional](#directresponseorconditional)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `name` _[HTTPHeaderName](#httpheadername)_ | The name of the header to set. |  | MaxLength: 256 <br />MinLength: 1 <br />Pattern: `^[A-Za-z0-9!#$%&'*+\-.^_\x60\|~]+$` <br />Required: \{\} <br /> |
| `value` _[CELExpression](#celexpression)_ | CEL expression that generates the output value for<br />the header. |  | MaxLength: 16384 <br />MinLength: 1 <br />Required: \{\} <br /> |


#### DirectResponseOrConditional







_Appears in:_
- [Traffic](#traffic)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `status` _integer_ | HTTP status code to return. |  | Maximum: 599 <br />Minimum: 200 <br />Optional: \{\} <br /> |
| `body` _string_ | Content to return in the HTTP response body.<br />The maximum length of the body is restricted to prevent excessively large responses.<br />If this field is omitted, no body is included in the response. |  | MaxLength: 4096 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `bodyExpression` _[CELExpression](#celexpression)_ | CEL expression that produces the HTTP response body.<br />Strings and bytes are written directly; other values are serialized as JSON.<br />If this field is omitted, no expression body is included in the response. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `headers` _[DirectResponseHeader](#directresponseheader) array_ | Response headers to set on the direct response. |  | MaxItems: 16 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `conditional` _[DirectResponseConditional](#directresponseconditional) array_ | Conditional policy execution. Set this or the top-level directResponse fields.<br />The first matching policy will be executed.<br />A single policy may be provided without a condition set; if so, it must be the last policy and will be the fallback<br />in case no conditions are met. |  | MaxItems: 16 <br />MinItems: 1 <br />Optional: \{\} <br /> |


#### Duration



Duration is a string value representing a duration in time. The format is a
strict subset of the syntax parsed by time.ParseDuration, as specified by GEP-2257.

_Validation:_
- MaxLength: 32
- Pattern: `^([0-9]{1,5}(h|m|s|ms)){1,4}$`
- Type: string

_Appears in:_
- [BackendEviction](#backendeviction)
- [BackendHTTP](#backendhttp)
- [BackendTCP](#backendtcp)
- [FrontendHTTP](#frontendhttp)
- [FrontendTLS](#frontendtls)
- [JwtSignAuth](#jwtsignauth)
- [Keepalive](#keepalive)
- [McpListCache](#mcplistcache)
- [OAuthInMemoryTokenCache](#oauthinmemorytokencache)
- [OIDC](#oidc)
- [OtlpExportBatch](#otlpexportbatch)
- [RemoteJWKS](#remotejwks)
- [Timeouts](#timeouts)



#### DynamicForwardProxyBackend







_Appears in:_
- [AgentgatewayBackendSpec](#agentgatewaybackendspec)



#### ExtAuth







_Appears in:_
- [BackendFull](#backendfull)
- [ExtAuthConditional](#extauthconditional)
- [ExtAuthOrConditional](#extauthorconditional)
- [ModelPolicies](#modelpolicies)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `backendRef` _[BackendObjectReference](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#backendobjectreference)_ | Backend for this policy; mutually exclusive with `url`. |  | Optional: \{\} <br /> |
| `url` _[LongString](#longstring)_ | HTTP(S) endpoint for this policy; mutually exclusive with `backendRef`. `https` enables<br />backend TLS. The host is used as-is, so a Service hostname gets no Service policies or load<br />balancing. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^https?://[^/?#@]+(/[^?#]*)?$` <br />Optional: \{\} <br /> |
| `failureMode` _[FailureMode](#failuremode)_ | Behavior when the external authorization service is<br />unavailable or returns an error. "FailOpen" allows the request to continue.<br />"FailClosed" (default) denies the request. |  | Optional: \{\} <br /> |
| `grpc` _[AgentExtAuthGRPC](#agentextauthgrpc)_ | Uses the gRPC External Authorization<br />[protocol](https://www.envoyproxy.io/docs/envoy/latest/api-v3/service/auth/v3/external_auth.proto) should be used. |  | Optional: \{\} <br /> |
| `http` _[AgentExtAuthHTTP](#agentextauthhttp)_ | Uses HTTP to connect to<br />the authorization server. The authorization server must return a `200`<br />status code, otherwise the request is considered an authorization<br />failure. |  | Optional: \{\} <br /> |
| `forwardBody` _[ExtAuthBody](#extauthbody)_ | Whether to include the HTTP body in the authorization request.<br />If enabled, the request body will be buffered. |  | Optional: \{\} <br /> |
| `cache` _[ExtAuthCache](#extauthcache)_ | Caches authorization results. Include every request property used in the authorization<br />decision in `key` to prevent one request from reusing another's result. On key evaluation<br />errors or unsupported values, the gateway calls the authorization service and bypasses the cache. |  | Optional: \{\} <br /> |


#### ExtAuthBody







_Appears in:_
- [ExtAuth](#extauth)
- [ExtAuthOrConditional](#extauthorconditional)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `maxSize` _[ByteSize](#bytesize)_ | Largest body, in bytes, that will be buffered<br />and sent to the authorization server. If the body size is larger than<br />`maxSize`, then the request will be rejected with a response. |  | MaxLength: 32 <br />MinLength: 1 <br />Pattern: `^[+-]?([0-9]+(\.[0-9]*)?\|\.[0-9]+)(([KMGTPE]i)\|[numkMGTPE]\|[eE](\+?0*([0-9]\|1[0-8])\|-0*[0-9]))?$` <br />XIntOrString: \{\} <br />Required: \{\} <br /> |


#### ExtAuthCache







_Appears in:_
- [ExtAuth](#extauth)
- [ExtAuthOrConditional](#extauthorconditional)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `key` _[CELExpression](#celexpression) array_ | Ordered list of CEL expressions evaluated against the request<br />to construct the cache key. |  | MaxItems: 16 <br />MaxLength: 16384 <br />MinItems: 1 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `ttl` _[CELExpression](#celexpression)_ | Duration string, such as `5m`, or a CEL expression that<br />returns the duration that cached authorization results may be reused, or a<br />timestamp when the cached authorization result expires. The expression is<br />evaluated after the authorization response has been applied to the request. |  | MaxLength: 16384 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `maxEntries` _integer_ | Maximum number of authorization results to keep in<br />the cache. If unset, this defaults to 10000. |  | Minimum: 1 <br />Optional: \{\} <br /> |


#### ExtAuthConditional







_Appears in:_
- [ExtAuthOrConditional](#extauthorconditional)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `condition` _[CELExpression](#celexpression)_ | CEL expression that must evaluate to true for this policy to execute. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `policy` _[ExtAuth](#extauth)_ | Policy to apply when the condition matches. |  | Required: \{\} <br /> |


#### ExtAuthOrConditional







_Appears in:_
- [Traffic](#traffic)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `backendRef` _[BackendObjectReference](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#backendobjectreference)_ | Backend for this policy; mutually exclusive with `url`. |  | Optional: \{\} <br /> |
| `url` _[LongString](#longstring)_ | HTTP(S) endpoint for this policy; mutually exclusive with `backendRef`. `https` enables<br />backend TLS. The host is used as-is, so a Service hostname gets no Service policies or load<br />balancing. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^https?://[^/?#@]+(/[^?#]*)?$` <br />Optional: \{\} <br /> |
| `failureMode` _[FailureMode](#failuremode)_ | Behavior when the external authorization service is<br />unavailable or returns an error. "FailOpen" allows the request to continue.<br />"FailClosed" (default) denies the request. |  | Optional: \{\} <br /> |
| `grpc` _[AgentExtAuthGRPC](#agentextauthgrpc)_ | Uses the gRPC External Authorization<br />[protocol](https://www.envoyproxy.io/docs/envoy/latest/api-v3/service/auth/v3/external_auth.proto) should be used. |  | Optional: \{\} <br /> |
| `http` _[AgentExtAuthHTTP](#agentextauthhttp)_ | Uses HTTP to connect to<br />the authorization server. The authorization server must return a `200`<br />status code, otherwise the request is considered an authorization<br />failure. |  | Optional: \{\} <br /> |
| `forwardBody` _[ExtAuthBody](#extauthbody)_ | Whether to include the HTTP body in the authorization request.<br />If enabled, the request body will be buffered. |  | Optional: \{\} <br /> |
| `cache` _[ExtAuthCache](#extauthcache)_ | Caches authorization results. Include every request property used in the authorization<br />decision in `key` to prevent one request from reusing another's result. On key evaluation<br />errors or unsupported values, the gateway calls the authorization service and bypasses the cache. |  | Optional: \{\} <br /> |
| `conditional` _[ExtAuthConditional](#extauthconditional) array_ | Conditional policy execution. Set this or the top-level extAuth fields.<br />The first matching policy will be executed.<br />A single policy may be provided without a condition set; if so, it must be the last policy and will be the fallback<br />in case no conditions are met. |  | MaxItems: 16 <br />MinItems: 1 <br />Optional: \{\} <br /> |


#### ExtProc







_Appears in:_
- [ExtProcConditional](#extprocconditional)
- [ExtProcOrConditional](#extprocorconditional)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `backendRef` _[BackendObjectReference](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#backendobjectreference)_ | Backend for this policy; mutually exclusive with `url`. |  | Optional: \{\} <br /> |
| `url` _[LongString](#longstring)_ | HTTP(S) endpoint for this policy; mutually exclusive with `backendRef`. `https` enables<br />backend TLS. The host is used as-is, so a Service hostname gets no Service policies or load<br />balancing. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^https?://[^/?#@]+(/[^?#]*)?$` <br />Optional: \{\} <br /> |
| `failureMode` _[FailureMode](#failuremode)_ | Behavior when the external processor is unavailable or returns an error.<br />"FailOpen" allows the request to continue, as long as the request body has not<br />been sent (or started streaming) to the ext_proc. Once the request body has<br />started streaming to the ext_proc, the request will fail closed on error.<br />"FailClosed" (default) rejects the request on any failure. |  | Optional: \{\} <br /> |
| `processingOptions` _[ProcessingOptions](#processingoptions)_ | How request and response phases are sent to ext_proc. |  | Optional: \{\} <br /> |
| `metadataContext` _object (keys:string, values:[NamespacedMetadataContext](#namespacedmetadatacontext))_ | Metadata to send to the external processor in the<br />`metadata_context.filter_metadata` field of the ProcessingRequest.<br />Keyed by metadata namespace, then by key within that namespace; values are<br />CEL expressions evaluated per request. |  | MaxProperties: 64 <br />Optional: \{\} <br /> |
| `requestAttributes` _object (keys:string, values:[CELExpression](#celexpression))_ | Request attributes to send to the external processor in the request<br />`attributes` field of the ProcessingRequest. Values are CEL expressions<br />evaluated per request. |  | MaxProperties: 64 <br />Optional: \{\} <br /> |
| `responseAttributes` _object (keys:string, values:[CELExpression](#celexpression))_ | Response attributes to send to the external processor in the response<br />`attributes` field of the ProcessingRequest. Values are CEL expressions<br />evaluated per response. |  | MaxProperties: 64 <br />Optional: \{\} <br /> |


#### ExtProcConditional







_Appears in:_
- [ExtProcOrConditional](#extprocorconditional)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `condition` _[CELExpression](#celexpression)_ | CEL expression that must evaluate to true for this policy to execute. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `policy` _[ExtProc](#extproc)_ | Policy to apply when the condition matches. |  | Required: \{\} <br /> |


#### ExtProcOrConditional







_Appears in:_
- [Traffic](#traffic)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `backendRef` _[BackendObjectReference](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#backendobjectreference)_ | Backend for this policy; mutually exclusive with `url`. |  | Optional: \{\} <br /> |
| `url` _[LongString](#longstring)_ | HTTP(S) endpoint for this policy; mutually exclusive with `backendRef`. `https` enables<br />backend TLS. The host is used as-is, so a Service hostname gets no Service policies or load<br />balancing. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^https?://[^/?#@]+(/[^?#]*)?$` <br />Optional: \{\} <br /> |
| `failureMode` _[FailureMode](#failuremode)_ | Behavior when the external processor is unavailable or returns an error.<br />"FailOpen" allows the request to continue, as long as the request body has not<br />been sent (or started streaming) to the ext_proc. Once the request body has<br />started streaming to the ext_proc, the request will fail closed on error.<br />"FailClosed" (default) rejects the request on any failure. |  | Optional: \{\} <br /> |
| `processingOptions` _[ProcessingOptions](#processingoptions)_ | How request and response phases are sent to ext_proc. |  | Optional: \{\} <br /> |
| `metadataContext` _object (keys:string, values:[NamespacedMetadataContext](#namespacedmetadatacontext))_ | Metadata to send to the external processor in the<br />`metadata_context.filter_metadata` field of the ProcessingRequest.<br />Keyed by metadata namespace, then by key within that namespace; values are<br />CEL expressions evaluated per request. |  | MaxProperties: 64 <br />Optional: \{\} <br /> |
| `requestAttributes` _object (keys:string, values:[CELExpression](#celexpression))_ | Request attributes to send to the external processor in the request<br />`attributes` field of the ProcessingRequest. Values are CEL expressions<br />evaluated per request. |  | MaxProperties: 64 <br />Optional: \{\} <br /> |
| `responseAttributes` _object (keys:string, values:[CELExpression](#celexpression))_ | Response attributes to send to the external processor in the response<br />`attributes` field of the ProcessingRequest. Values are CEL expressions<br />evaluated per response. |  | MaxProperties: 64 <br />Optional: \{\} <br /> |
| `conditional` _[ExtProcConditional](#extprocconditional) array_ | Conditional policy execution. Set this or the top-level extProc fields.<br />The first matching policy will be executed.<br />A single policy may be provided without a condition set; if so, it must be the last policy and will be the fallback<br />in case no conditions are met. |  | MaxItems: 16 <br />MinItems: 1 <br />Optional: \{\} <br /> |


#### FailoverModelRouting







_Appears in:_
- [VirtualModel](#virtualmodel)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `targets` _[FailoverModelTarget](#failovermodeltarget) array_ | Concrete model targets grouped by priority. Lower values are preferred. |  | MaxItems: 64 <br />MinItems: 1 <br />Required: \{\} <br /> |


#### FailoverModelTarget







_Appears in:_
- [FailoverModelRouting](#failovermodelrouting)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `modelRef` _[ModelObjectReference](#modelobjectreference)_ | Same-namespace model resource selected by this target. |  | Required: \{\} <br /> |
| `model` _[LongString](#longstring)_ | Concrete model name selected through the referenced model. It is required<br />when modelRef points to a wildcard match.model. When omitted, the referenced<br />model's exact effective match.model is used. |  | MaxLength: 1024 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `priority` _integer_ | Priority of this target. Lower values are preferred. Targets at the same<br />priority are selected using a score that considers health and latency. The<br />next priority is used only when every target at this priority is degraded.<br />Configure policies.health on concrete target models to customize<br />degradation and eviction behavior. |  | Maximum: 1e+06 <br />Minimum: 0 <br />Required: \{\} <br /> |


#### FailureMode

_Underlying type:_ _string_





_Appears in:_
- [AzureContentSafety](#azurecontentsafety)
- [BedrockGuardrails](#bedrockguardrails)
- [BufferBody](#bufferbody)
- [ExtAuth](#extauth)
- [ExtAuthOrConditional](#extauthorconditional)
- [ExtProc](#extproc)
- [ExtProcOrConditional](#extprocorconditional)
- [GlobalRateLimit](#globalratelimit)
- [GoogleModelArmor](#googlemodelarmor)
- [MCPBackend](#mcpbackend)
- [MCPGuardrailsRemote](#mcpguardrailsremote)
- [OpenAIModeration](#openaimoderation)
- [Webhook](#webhook)

| Field | Description |
| --- | --- |
| `FailClosed` | FailClosed fails the entire MCP session if any target fails.<br /> |
| `FailOpen` | FailOpen skips failed targets and continues serving from healthy ones.<br /> |


#### FieldDefault



Default for a field in the JSON request body sent to the LLM provider. Client-supplied values win
unless `override` is `true`. `field` names a JSON body key, not a field in this CRD.



_Appears in:_
- [BackendAI](#backendai)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `field` _[ShortString](#shortstring)_ | Name of the field. |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `value` _[JSON](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#json-v1-apiextensions-k8s-io)_ | Default value for the field. This can be any JSON data type. |  | Required: \{\} <br /> |


#### FieldTransformation



Maps a request JSON field to a CEL expression.
The expression is evaluated against the current request body and its result
is assigned to the configured field.



_Appears in:_
- [BackendAI](#backendai)
- [ModelPolicies](#modelpolicies)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `field` _[ShortString](#shortstring)_ | Name of the field to set. |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `expression` _[CELExpression](#celexpression)_ | CEL expression used to compute the field value. |  | MaxLength: 16384 <br />MinLength: 1 <br />Required: \{\} <br /> |


#### Frontend







_Appears in:_
- [AgentgatewayPolicySpec](#agentgatewaypolicyspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `tcp` _[FrontendTCP](#frontendtcp)_ | Settings for managing incoming TCP connections. |  | Optional: \{\} <br /> |
| `networkAuthorization` _[Authorization](#authorization)_ | CEL authorization on downstream network connections.<br />This runs before protocol handling and is intended for L4 access control,<br />for example using `source.address` with `cidr(...).containsIP(...)`. |  | Optional: \{\} <br /> |
| `tls` _[FrontendTLS](#frontendtls)_ | Settings for managing incoming TLS connections. |  | Optional: \{\} <br /> |
| `http` _[FrontendHTTP](#frontendhttp)_ | Settings for managing incoming HTTP requests. |  | Optional: \{\} <br /> |
| `proxyProtocol` _[FrontendProxyProtocol](#frontendproxyprotocol)_ | Settings for downstream PROXY protocol handling.<br />If configured, incoming connections may require a PROXY header before<br />normal protocol handling. This can also be configured to allow both<br />PROXY and non-PROXY traffic on the same listener. |  | Optional: \{\} <br /> |
| `connect` _[FrontendConnect](#frontendconnect)_ | Settings for downstream HTTP CONNECT handling.<br />If unset, CONNECT requests are rejected with Method Not Allowed. |  | Optional: \{\} <br /> |
| `accessLog` _[AccessLog](#accesslog)_ | Access logging configuration. |  | Optional: \{\} <br /> |
| `tracing` _[Tracing](#tracing)_ | OpenTelemetry tracing settings. |  | ExactlyOneOf: [backendRef url] <br />Optional: \{\} <br /> |
| `metrics` _[MetricLabels](#metriclabels)_ | Custom Prometheus metric label configuration.<br />CEL expressions are evaluated per-request and added as labels to all<br />Prometheus metrics exposed by agentgateway. |  | Optional: \{\} <br /> |


#### FrontendConnect







_Appears in:_
- [Frontend](#frontend)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `mode` _[FrontendConnectMode](#frontendconnectmode)_ | Whether downstream CONNECT requests are accepted. |  | Required: \{\} <br /> |


#### FrontendConnectMode

_Underlying type:_ _string_





_Appears in:_
- [FrontendConnect](#frontendconnect)

| Field | Description |
| --- | --- |
| `Deny` | Deny rejects downstream CONNECT requests.<br /> |
| `Route` | Route treats CONNECT as an HTTP request and routes it through the HTTP<br />matching chain before establishing a raw tunnel to the selected backend.<br /> |
| `Tunnel` | Tunnel terminates CONNECT and sends the upgraded stream through the<br />addressed gateway bind as a new downstream connection.<br /> |


#### FrontendHTTP







_Appears in:_
- [Frontend](#frontend)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `maxBufferSize` _[ByteSize](#bytesize)_ | Maximum HTTP body size that will be buffered<br />into memory.<br />Bodies will only be buffered for policies which require buffering.<br />If unset, this defaults to `2mb`. |  | MaxLength: 32 <br />MinLength: 1 <br />Pattern: `^[+-]?([0-9]+(\.[0-9]*)?\|\.[0-9]+)(([KMGTPE]i)\|[numkMGTPE]\|[eE](\+?0*([0-9]\|1[0-8])\|-0*[0-9]))?$` <br />XIntOrString: \{\} <br />Optional: \{\} <br /> |
| `http1MaxHeaders` _integer_ | Maximum number of headers allowed<br />in `HTTP/1.1` requests.<br />If unset, this defaults to 100. |  | Maximum: 4096 <br />Minimum: 1 <br />Optional: \{\} <br /> |
| `http1IdleTimeout` _[Duration](#duration)_ | Timeout before an unused connection is<br />closed.<br />If unset, this defaults to 10 minutes. |  | MaxLength: 32 <br />Pattern: `^([0-9]\{1,5\}(h\|m\|s\|ms))\{1,4\}$` <br />Type: string <br />Optional: \{\} <br /> |
| `http1HeaderCase` _[HTTPHeaderCase](#httpheadercase)_ | Controls HTTP/1 request header name casing when encoding responses on the same connection.<br />This only applies to `HTTP/1`. If a request is HTTP/2 in either the incoming or outgoing request, this will be ignored.<br />HTTP/2 requests are always lower case.<br />Modifying the headers from other policies may result in the original case being lost. |  | Optional: \{\} <br /> |
| `http2WindowSize` _[ByteSize](#bytesize)_ | Initial window size for stream-level flow<br />control for received data. |  | MaxLength: 32 <br />MinLength: 1 <br />Pattern: `^[+-]?([0-9]+(\.[0-9]*)?\|\.[0-9]+)(([KMGTPE]i)\|[numkMGTPE]\|[eE](\+?0*([0-9]\|1[0-8])\|-0*[0-9]))?$` <br />XIntOrString: \{\} <br />Optional: \{\} <br /> |
| `http2ConnectionWindowSize` _[ByteSize](#bytesize)_ | Initial window size for<br />connection-level flow control for received data. |  | MaxLength: 32 <br />MinLength: 1 <br />Pattern: `^[+-]?([0-9]+(\.[0-9]*)?\|\.[0-9]+)(([KMGTPE]i)\|[numkMGTPE]\|[eE](\+?0*([0-9]\|1[0-8])\|-0*[0-9]))?$` <br />XIntOrString: \{\} <br />Optional: \{\} <br /> |
| `http2FrameSize` _[ByteSize](#bytesize)_ | Maximum frame size to use.<br />If unset, this defaults to `16kb`. |  | MaxLength: 32 <br />MinLength: 1 <br />Pattern: `^[+-]?([0-9]+(\.[0-9]*)?\|\.[0-9]+)(([KMGTPE]i)\|[numkMGTPE]\|[eE](\+?0*([0-9]\|1[0-8])\|-0*[0-9]))?$` <br />XIntOrString: \{\} <br />Optional: \{\} <br /> |
| `http2MaxHeaderSize` _[ByteSize](#bytesize)_ | Maximum aggregate size of decoded HTTP/2<br />request headers.<br />If unset, this defaults to `16Ki`. |  | MaxLength: 32 <br />MinLength: 1 <br />Pattern: `^[+-]?([0-9]+(\.[0-9]*)?\|\.[0-9]+)(([KMGTPE]i)\|[numkMGTPE]\|[eE](\+?0*([0-9]\|1[0-8])\|-0*[0-9]))?$` <br />XIntOrString: \{\} <br />Optional: \{\} <br /> |
| `http2KeepaliveInterval` _[Duration](#duration)_ | Interval between `HTTP/2` keepalive pings.<br />If unset, keepalive pings are not sent. |  | MaxLength: 32 <br />Pattern: `^([0-9]\{1,5\}(h\|m\|s\|ms))\{1,4\}$` <br />Type: string <br />Optional: \{\} <br /> |
| `http2KeepaliveTimeout` _[Duration](#duration)_ | Time to wait for a response to an `HTTP/2` keepalive ping before the connection is closed.<br />Only applies when `http2KeepaliveInterval` is set. |  | MaxLength: 32 <br />Pattern: `^([0-9]\{1,5\}(h\|m\|s\|ms))\{1,4\}$` <br />Type: string <br />Optional: \{\} <br /> |
| `maxConnectionDuration` _[Duration](#duration)_ | Maximum time a connection is allowed to remain open.<br />After this duration, the connection is gracefully closed after the current in-flight request completes.<br />Useful for ensuring even traffic distribution behind load balancers during scaling events. |  | MaxLength: 32 <br />Pattern: `^([0-9]\{1,5\}(h\|m\|s\|ms))\{1,4\}$` <br />Type: string <br />Optional: \{\} <br /> |
| `maxConcurrentRequests` _integer_ | Maximum number of in-flight HTTP requests across this gateway/port.<br />This includes HTTP/1 requests and HTTP/2 streams. Requests over the limit<br />are rejected immediately with a 503 response. Unset means unlimited. |  | Minimum: 1 <br />Optional: \{\} <br /> |
| `normalize` _[FrontendHTTPNormalize](#frontendhttpnormalize) array_ | `normalize` defines path normalization rules applied before route matching.<br />The normalized path is used for routing, policies and the upstream request;<br />access logs keep the original path. Rules are applied in a fixed order<br />regardless of how they are listed: percent-decoding, then `MergeSlash`,<br />then `DotSegment`.<br />Malformed percent-encoding and `%00` are rejected with 400 whenever any rule<br />other than `MergeSlash` is set.<br />`MergeSlash` collapses repeated slashes into one, treating `\` as `/`.<br />`DotSegment` resolves `.` and `..` segments, treating `%2E` as `.`, `\` as `/`,<br />and ignoring parameters on dot segments (`..;x`).<br />`DecodeUnreserved` decodes percent-encoded unreserved characters (`A-Z a-z 0-9 - . _ ~`).<br />`RejectEscapedSlash` rejects requests whose path contains `%2F` or `%5C` with 400.<br />`UnescapeSlash` decodes `%2F` and `%5C` into `/`. |  | MaxItems: 5 <br />MinItems: 1 <br />Optional: \{\} <br /> |


#### FrontendHTTPNormalize

_Underlying type:_ _string_





_Appears in:_
- [FrontendHTTP](#frontendhttp)

| Field | Description |
| --- | --- |
| `MergeSlash` |  |
| `DotSegment` |  |
| `DecodeUnreserved` |  |
| `RejectEscapedSlash` |  |
| `UnescapeSlash` |  |


#### FrontendProxyProtocol







_Appears in:_
- [Frontend](#frontend)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `version` _[ProxyProtocolVersion](#proxyprotocolversion)_ | PROXY protocol version to accept.<br />If unset, this defaults to `V2`. |  | Optional: \{\} <br /> |
| `mode` _[ProxyProtocolMode](#proxyprotocolmode)_ | Whether PROXY headers are required or optional.<br />If unset, this defaults to `Strict`. |  | Optional: \{\} <br /> |


#### FrontendTCP







_Appears in:_
- [Frontend](#frontend)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `keepalive` _[Keepalive](#keepalive)_ | Settings for enabling TCP keepalives on the connection. |  | Optional: \{\} <br /> |
| `maxConnections` _integer_ | Maximum number of active downstream connections on this gateway/port.<br />Connections over the limit are closed immediately. Unset means unlimited. |  | Minimum: 1 <br />Optional: \{\} <br /> |


#### FrontendTLS







_Appears in:_
- [Frontend](#frontend)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `handshakeTimeout` _[Duration](#duration)_ | Deadline for a TLS handshake to<br />complete. If unset, this defaults to `15s`. |  | MaxLength: 32 <br />Pattern: `^([0-9]\{1,5\}(h\|m\|s\|ms))\{1,4\}$` <br />Type: string <br />Optional: \{\} <br /> |
| `alpnProtocols` _[TinyString](#tinystring)_ | ALPN protocols for the TLS handshake. Defaults to `["h2", "http/1.1"]`. |  | MaxItems: 16 <br />MaxLength: 64 <br />MinItems: 1 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `minProtocolVersion` _[TLSVersion](#tlsversion)_ | Minimum TLS version to support. |  | Optional: \{\} <br /> |
| `maxProtocolVersion` _[TLSVersion](#tlsversion)_ | Maximum TLS version to support. |  | Optional: \{\} <br /> |
| `cipherSuites` _[CipherSuite](#ciphersuite) array_ | Cipher suites for a TLS listener.<br />The value is a comma-separated list of cipher suites, for example<br />`TLS13_AES_256_GCM_SHA384,TLS13_AES_128_GCM_SHA256`.<br />Use this in the TLS options field of a TLS listener. |  | Optional: \{\} <br /> |
| `keyExchangeGroups` _[KeyExchangeGroup](#keyexchangegroup) array_ | Ordered list of key exchange groups for a TLS listener.<br />For example: `X25519_MLKEM768,X25519`. |  | Optional: \{\} <br /> |


#### GcpAuth



Google Cloud authentication settings.



_Appears in:_
- [BackendAuth](#backendauth)
- [BackendAuthCredential](#backendauthcredential)
- [GoogleModelArmorAuth](#googlemodelarmorauth)
- [ModelBackendAuth](#modelbackendauth)
- [PromptGuardAuth](#promptguardauth)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `type` _[GcpAuthType](#gcpauthtype)_ | Token type: `AccessToken` (default) for most GCP services, or `IdToken`, for example for<br />Cloud Run. |  | Optional: \{\} <br /> |
| `secretRef` _[LocalSecretKeyRef](#localsecretkeyref)_ | Credential (a `Secret` by default) holding ADC-compatible Google credential JSON under<br />`credentials.json`, or `secretRef.key`. If unset, ambient credentials are used. |  | Optional: \{\} <br /> |
| `audience` _[ShortString](#shortstring)_ | Audience for an `IdToken`. Defaults to `https://<backend-hostname>` for hostname targets.<br />Required for other targets. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### GcpAuthType

_Underlying type:_ _string_





_Appears in:_
- [GcpAuth](#gcpauth)

| Field | Description |
| --- | --- |
| `AccessToken` |  |
| `IdToken` |  |


#### GeminiConfig



Settings for the [Gemini](https://aistudio.google.com/docs) LLM provider.



_Appears in:_
- [LLMProvider](#llmprovider)
- [NamedLLMProvider](#namedllmprovider)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `model` _[ShortString](#shortstring)_ | Model name override, such as `gemini-2.5-pro`.<br />If unset, the model name is taken from the request. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### GlobalRateLimit





_Validation:_
- ExactlyOneOf: [backendRef url]

_Appears in:_
- [RateLimits](#ratelimits)
- [RateLimitsOrConditional](#ratelimitsorconditional)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `backendRef` _[BackendObjectReference](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#backendobjectreference)_ | Backend for this policy; mutually exclusive with `url`. |  | Optional: \{\} <br /> |
| `url` _[LongString](#longstring)_ | HTTP(S) endpoint for this policy; mutually exclusive with `backendRef`. `https` enables<br />backend TLS. The host is used as-is, so a Service hostname gets no Service policies or load<br />balancing. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^https?://[^/?#@]+(/[^?#]*)?$` <br />Optional: \{\} <br /> |
| `failureMode` _[FailureMode](#failuremode)_ | Behavior when the remote rate limit service is<br />unavailable or returns an error. `FailOpen` allows the request to continue.<br />`FailClosed` (default) denies the request. |  | Optional: \{\} <br /> |
| `domain` _[ShortString](#shortstring)_ | Domain under which this limit should apply.<br />This is an arbitrary string that enables a rate limit server to distinguish between different applications. |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `descriptors` _[RateLimitDescriptor](#ratelimitdescriptor) array_ | Dimensions for rate limiting. These values are<br />passed to the rate limit service which applies configured limits based<br />on them. Each descriptor represents a single rate limit rule with one or<br />more entries. |  | MaxItems: 16 <br />MinItems: 1 <br />Required: \{\} <br /> |


#### GoogleModelArmor







_Appears in:_
- [PromptguardRequest](#promptguardrequest)
- [PromptguardResponse](#promptguardresponse)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `failureMode` _[FailureMode](#failuremode)_ | On provider error: `FailClosed` (default) rejects, `FailOpen` continues. |  | Optional: \{\} <br /> |
| `templateId` _[ShortString](#shortstring)_ | Template ID for Google Model Armor. |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `projectId` _[ShortString](#shortstring)_ | Google Cloud project ID. |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `location` _[ShortString](#shortstring)_ | Google Cloud location, for example `us-central1`.<br />Defaults to `us-central1` if not specified. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `action` _[RejectAuditAction](#rejectauditaction)_ | `Reject` (default) blocks flagged content; `Audit` only records it. |  | Optional: \{\} <br /> |
| `policies` _[GoogleModelArmorPolicy](#googlemodelarmorpolicy)_ | Policies for communicating with the provider.<br />This field is deprecated; prefer `policies` on the prompt guard entry.<br />It may not be set together with the guard-level `policies`. |  | Optional: \{\} <br /> |


#### GoogleModelArmorAuth



GoogleModelArmorAuth configures credentials for Google Model Armor requests.

_Validation:_
- ExactlyOneOf: [gcp]

_Appears in:_
- [GoogleModelArmorPolicy](#googlemodelarmorpolicy)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `gcp` _[GcpAuth](#gcpauth)_ | Google authentication method for Model Armor. Use `gcp: \{\}` for default<br />Google credential discovery. |  | Optional: \{\} <br /> |


#### GoogleModelArmorPolicy



GoogleModelArmorPolicy configures calls to Google Model Armor.



_Appears in:_
- [GoogleModelArmor](#googlemodelarmor)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `tcp` _[BackendTCP](#backendtcp)_ | Settings for managing TCP connections to the backend |  | Optional: \{\} <br /> |
| `tls` _[BackendTLS](#backendtls)_ | Originates TLS to the backend. An empty object uses system trust roots and the destination<br />as SNI. |  | AtMostOneOf: [verifySubjectAltNames insecureSkipVerify] <br />Optional: \{\} <br /> |
| `http` _[BackendHTTP](#backendhttp)_ | Settings for managing HTTP requests to the backend |  | Optional: \{\} <br /> |
| `tunnel` _[BackendTunnel](#backendtunnel)_ | Settings for managing tunnel connections to the backend, like `HTTPS_PROXY` |  | ExactlyOneOf: [backendRef url] <br />Optional: \{\} <br /> |
| `auth` _[GoogleModelArmorAuth](#googlemodelarmorauth)_ | Settings for authenticating to Google Model Armor. |  | ExactlyOneOf: [gcp] <br />Optional: \{\} <br /> |


#### HTTPHeaderCase

_Underlying type:_ _string_





_Appears in:_
- [FrontendHTTP](#frontendhttp)

| Field | Description |
| --- | --- |
| `Lowercase` |  |
| `Preserve` |  |


#### HTTPHeaderName

_Underlying type:_ _string_

HTTP header name that does not allow pseudo-headers.

_Validation:_
- MaxLength: 256
- MinLength: 1
- Pattern: `^[A-Za-z0-9!#$%&'*+\-.^_\x60|~]+$`

_Appears in:_
- [DirectResponseHeader](#directresponseheader)



#### HTTPVersion

_Underlying type:_ _string_





_Appears in:_
- [BackendHTTP](#backendhttp)

| Field | Description |
| --- | --- |
| `HTTP1` |  |
| `HTTP2` |  |


#### HeaderModifiers



Modifies request and response headers.



_Appears in:_
- [ModelPolicies](#modelpolicies)
- [Traffic](#traffic)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `request` _[HTTPHeaderFilter](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#httpheaderfilter)_ | Header changes to apply before forwarding a request. |  | Optional: \{\} <br /> |
| `response` _[HTTPHeaderFilter](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#httpheaderfilter)_ | Header changes to apply before returning a response. |  | Optional: \{\} <br /> |


#### HeaderName

_Underlying type:_ _string_

HTTP header name.

_Validation:_
- MaxLength: 256
- MinLength: 1
- Pattern: `^:?[A-Za-z0-9!#$%&'*+\-.^_\x60|~]+$`

_Appears in:_
- [HeaderTransformation](#headertransformation)
- [MCPGuardrailsRemote](#mcpguardrailsremote)
- [Transform](#transform)



#### HeaderSendMode

_Underlying type:_ _string_

Whether HTTP headers are delivered to the external processor.



_Appears in:_
- [ProcessingOptions](#processingoptions)

| Field | Description |
| --- | --- |
| `Send` | HeaderSendModeSend sends headers to the external processor.<br /> |
| `Skip` | HeaderSendModeSkip does not send headers to the external processor.<br /> |


#### HeaderTransformation







_Appears in:_
- [Transform](#transform)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `name` _[HeaderName](#headername)_ | The name of the header to add. |  | MaxLength: 256 <br />MinLength: 1 <br />Pattern: `^:?[A-Za-z0-9!#$%&'*+\-.^_\x60\|~]+$` <br />Required: \{\} <br /> |
| `value` _[CELExpression](#celexpression)_ | CEL expression that generates the output value for<br />the header. |  | MaxLength: 16384 <br />MinLength: 1 <br />Required: \{\} <br /> |


#### Health







_Appears in:_
- [BackendFull](#backendfull)
- [BackendWithAI](#backendwithai)
- [ModelPolicies](#modelpolicies)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `unhealthyCondition` _[CELExpression](#celexpression)_ | CEL expression that determines whether a response indicates an unhealthy backend.<br />When the expression evaluates to true, the backend is considered unhealthy and may be evicted.<br />For example, to evict on 5xx responses: `response.code >= 500`.<br />When unset, any 5xx response, or a connection failure, is treated as unhealthy.<br />This default lowers the backend's health score but does not trigger eviction on its own. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `eviction` _[BackendEviction](#backendeviction)_ | Settings for evicting unhealthy backends. |  | Optional: \{\} <br /> |


#### HostnameRewrite







_Appears in:_
- [Traffic](#traffic)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `mode` _[HostnameRewriteMode](#hostnamerewritemode)_ | Hostname rewrite mode.<br />The following may be specified:<br />* `Auto`: automatically set the `Host` header based on the destination.<br />* `None`: do not rewrite the `Host` header. The original `Host` header<br />  will be passed through.<br />This setting defaults to `Auto` when connecting to hostname-based<br />`Backend` types, and `None` otherwise, for `Service` or IP-based<br />backends. |  | Required: \{\} <br /> |


#### HostnameRewriteMode

_Underlying type:_ _string_





_Appears in:_
- [HostnameRewrite](#hostnamerewrite)

| Field | Description |
| --- | --- |
| `Auto` |  |
| `None` |  |


#### Image



Container image settings. See https://kubernetes.io/docs/concepts/containers/images
for details.



_Appears in:_
- [AgentgatewayParametersConfigs](#agentgatewayparametersconfigs)
- [AgentgatewayParametersSpec](#agentgatewayparametersspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `registry` _string_ | Image registry. |  | Optional: \{\} <br /> |
| `repository` _string_ | Image repository. |  | Optional: \{\} <br /> |
| `tag` _string_ | Image tag. |  | Optional: \{\} <br /> |
| `digest` _string_ | Image digest, such as `sha256:12345...`. |  | Optional: \{\} <br /> |
| `pullPolicy` _[PullPolicy](https://kubernetes.io/docs/concepts/containers/images/#image-pull-policy)_ | Image pull policy for the container. See<br />https://kubernetes.io/docs/concepts/containers/images/#image-pull-policy<br />for details. |  | Optional: \{\} <br /> |


#### InsecureTLSMode

_Underlying type:_ _string_





_Appears in:_
- [BackendTLS](#backendtls)

| Field | Description |
| --- | --- |
| `All` | InsecureTLSModeInsecure disables all TLS verification<br /> |
| `Hostname` | InsecureTLSModeHostname enables verifying the CA certificate, but disables verification of the hostname/SAN.<br />Note this is still, generally, very "insecure" as the name suggests.<br /> |


#### IstioSpec







_Appears in:_
- [AgentgatewayParametersConfigs](#agentgatewayparametersconfigs)
- [AgentgatewayParametersSpec](#agentgatewayparametersspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `enabled` _boolean_ | Explicitly turns Istio integration on or off for this gateway. |  | Optional: \{\} <br /> |
| `caAddress` _string_ | Address of the Istio CA. If unset, defaults to `https://istiod.istio-system.svc:15012`. |  | Optional: \{\} <br /> |
| `trustDomain` _string_ | Istio trust domain. If not set, defaults to `cluster.local`, or the default<br />trust domain for the control plane's istio revision. |  | Optional: \{\} <br /> |
| `additionalTrustDomains` _string array_ | Additional SPIFFE trust domains accepted on inbound HBONE connections.<br />The local trust domain is always implicitly included. |  | Optional: \{\} <br /> |
| `clusterId` _string_ | ID of the cluster this gateway runs in. If unset, defaults to `Kubernetes`. |  | Optional: \{\} <br /> |
| `network` _string_ | Istio network this gateway runs in. If unset, defaults to the empty network. |  | Optional: \{\} <br /> |


#### JWKS





_Validation:_
- ExactlyOneOf: [remote inline]

_Appears in:_
- [JWTProvider](#jwtprovider)
- [OIDCProvider](#oidcprovider)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `remote` _[RemoteJWKS](#remotejwks)_ | How to reach the JSON Web Key Set from a remote<br />address. |  | ExactlyOneOf: [backendRef url] <br />Optional: \{\} <br /> |
| `inline` _string_ | Inline JSON Web Key Set used to validate the<br />signature of the JWT. |  | MaxLength: 65536 <br />MinLength: 2 <br />Optional: \{\} <br /> |


#### JWTAuthentication







_Appears in:_
- [Traffic](#traffic)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `mode` _[JWTAuthenticationMode](#jwtauthenticationmode)_ | Validation mode for JWT authentication. Defaults to `Strict`. |  | Optional: \{\} <br /> |
| `providers` _[JWTProvider](#jwtprovider) array_ |  |  | MaxItems: 64 <br />MinItems: 1 <br />Required: \{\} <br /> |
| `location` _[AuthorizationExtractionLocation](#authorizationextractionlocation)_ | Where JWT credentials are read from.<br />If omitted, credentials are read from the `Authorization` header with the `Bearer ` prefix. |  | ExactlyOneOf: [header queryParameter cookie expression] <br />Optional: \{\} <br /> |
| `preserveToken` _boolean_ | Keeps a successfully validated JWT in its original location. By default, the gateway removes<br />the JWT after validation. When the token only needs to be forwarded to the selected backend,<br />prefer `backendAuth.passthrough` so it is not exposed to other policies in the request path. |  | Optional: \{\} <br /> |
| `mcp` _[JWTMCPConfig](#jwtmcpconfig)_ | Enables MCP OAuth metadata endpoint handling<br />and MCP-specific authentication behavior on top of standard JWT validation.<br />When set, the gateway will serve the MCP OAuth metadata discovery endpoints. |  | Optional: \{\} <br /> |


#### JWTAuthenticationMode

_Underlying type:_ _string_





_Appears in:_
- [JWTAuthentication](#jwtauthentication)
- [MCPAuthentication](#mcpauthentication)

| Field | Description |
| --- | --- |
| `Strict` | A valid token, issued by a configured issuer, must be present.<br />This is the default option.<br /> |
| `Optional` | If a token exists, validate it.<br />Warning: this allows requests without a JWT token!<br /> |
| `Permissive` | Requests are never rejected. This is useful for usage of claims in later steps (authorization, logging, etc).<br />Warning: this allows requests without a JWT token!<br /> |


#### JWTClaim

_Underlying type:_ _string_

JWTClaim is a JWT claim whose presence can be required during validation.



_Appears in:_
- [JWTValidationOptions](#jwtvalidationoptions)

| Field | Description |
| --- | --- |
| `exp` |  |
| `nbf` |  |
| `aud` |  |
| `sub` |  |


#### JWTMCPConfig



MCP-specific extensions for JWT authentication.



_Appears in:_
- [JWTAuthentication](#jwtauthentication)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `resourceMetadata` _object (keys:string, values:[JSON](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#json-v1-apiextensions-k8s-io))_ | Metadata to use for MCP resources,<br />served at the MCP OAuth metadata endpoints. |  | Optional: \{\} <br /> |
| `provider` _[McpIDP](#mcpidp)_ | Identity provider to use for MCP authentication flows. |  | Optional: \{\} <br /> |
| `clientId` _string_ | Client ID to use for short-circuiting Dynamic Client Registration.<br />If set, the gateway will not proxy registration requests to the IDP and instead return this client ID. |  | Optional: \{\} <br /> |
| `clientSecretRef` _[LocalSecretKeyRef](#localsecretkeyref)_ | Reference to a Kubernetes Secret holding the OAuth client secret of the app<br />registration identified by `clientId` (for example Entra ID confidential clients,<br />which require the secret at the token endpoint). The gateway injects it into the<br />token requests it proxies to the provider. Defaults to the `clientSecret` key;<br />override via `clientSecretRef.key`. |  | Optional: \{\} <br /> |


#### JWTProvider







_Appears in:_
- [JWTAuthentication](#jwtauthentication)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `issuer` _[ShortString](#shortstring)_ | IdP that issued the JWT. This corresponds to the<br />`iss` claim ([RFC 7519 §4.1.1](https://tools.ietf.org/html/rfc7519#section-4.1.1)). |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `audiences` _string array_ | Allowed audiences that are allowed<br />access. This corresponds to the `aud` claim<br />([RFC 7519 §4.1.3](https://datatracker.ietf.org/doc/html/rfc7519#section-4.1.3)).<br />If unset, any audience is allowed. |  | MaxItems: 64 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `jwks` _[JWKS](#jwks)_ | JSON Web Key Set used to validate the signature of the<br />JWT. |  | ExactlyOneOf: [remote inline] <br />Required: \{\} <br /> |
| `validation` _[JWTValidationOptions](#jwtvalidationoptions)_ | Additional JWT claim presence requirements. Defaults to requiring `exp`.<br />Issuer validation always requires `iss`; a non-empty audiences list also<br />requires `aud`, regardless of these options. An empty `requiredClaims`<br />list removes only the additional presence requirements. Expiration is<br />still checked whenever `exp` is present. |  | Optional: \{\} <br /> |


#### JWTValidationOptions



JWTValidationOptions controls claim presence requirements in addition to
those imposed by issuer and audience validation.



_Appears in:_
- [JWTProvider](#jwtprovider)
- [MCPAuthentication](#mcpauthentication)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `requiredClaims` _[JWTClaim](#jwtclaim)_ | Additional claims that must be present in the token payload.<br />Recognized values: `exp`, `nbf`, `aud`, `sub`.<br />Defaults to `["exp"]` when omitted. An empty list adds no requirements<br />beyond `iss`, which is always required, and `aud`, which is required<br />when a non-empty audiences list is configured. Expiration is still<br />checked whenever `exp` is present. |  | MaxItems: 4 <br />Optional: \{\} <br /> |


#### JwtSignAuth



JwtSignAuth signs a short-lived JWT with a private key on each request and
sends it to the backend, for upstreams that require per-request keypair
JWTs (e.g. the Snowflake SQL API) rather than a static credential.
The claims map is invisible to CEL; the controller enforces cross-map
overlap and requiredClaims membership at translation time.



_Appears in:_
- [BackendAuth](#backendauth)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `signingKeyRef` _[LocalSecretObjectRef](#localsecretobjectref)_ | Secret providing the `signingKey` key with a PEM-encoded RSA or EC private key. |  | Required: \{\} <br /> |
| `alg` _[JwtSigningAlg](#jwtsigningalg)_ | JWS signing algorithm. Defaults to RS256. |  | Optional: \{\} <br /> |
| `kid` _string_ | Optional JWS key ID header. |  | Optional: \{\} <br /> |
| `claims` _object (keys:string, values:[JSON](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#json-v1-apiextensions-k8s-io))_ | Static claims added to every token (e.g. iss, sub, aud). Values may be<br />any JSON value (e.g. a string, number, bool, or array). iat, exp, and<br />nbf are reserved for the signer and cannot be configured here; the<br />controller rejects them at translation time. |  | Optional: \{\} <br /> |
| `claimExpressions` _object (keys:string, values:[CELExpression](#celexpression))_ | Per-request claims from CEL over the request, keyed by claim name.<br />Names must not appear in claims; iat, exp, and nbf are reserved. |  | MaxProperties: 64 <br />MinProperties: 1 <br />Optional: \{\} <br /> |
| `requiredClaims` _string array_ | Claims that must be present in the token; a required claim whose<br />expression fails or yields null rejects the request. Each entry must<br />name a claim configured in claims or claimExpressions. |  | MaxItems: 64 <br />Optional: \{\} <br /> |
| `ttl` _[Duration](#duration)_ | Token lifetime used for exp. Defaults to 300s. |  | MaxLength: 32 <br />Pattern: `^([0-9]\{1,5\}(h\|m\|s\|ms))\{1,4\}$` <br />Type: string <br />Optional: \{\} <br /> |
| `location` _[AuthorizationLocation](#authorizationlocation)_ | Where the signed token is written on the backend request.<br />Defaults to the Authorization header with a "Bearer " prefix. |  | ExactlyOneOf: [header queryParameter cookie] <br />Optional: \{\} <br /> |


#### JwtSigningAlg

_Underlying type:_ _string_





_Appears in:_
- [JwtSignAuth](#jwtsignauth)
- [OAuthPrivateKeyJWT](#oauthprivatekeyjwt)

| Field | Description |
| --- | --- |
| `RS256` |  |
| `RS384` |  |
| `RS512` |  |
| `PS256` |  |
| `ES256` |  |
| `ES384` |  |


#### Keepalive



TCP keepalive settings.



_Appears in:_
- [BackendTCP](#backendtcp)
- [FrontendTCP](#frontendtcp)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `retries` _integer_ | Unanswered probes before the connection is dropped. Defaults to 9. |  | Maximum: 64 <br />Minimum: 1 <br />Optional: \{\} <br /> |
| `time` _[Duration](#duration)_ | Idle time before keepalive probes start. Defaults to 180s. |  | MaxLength: 32 <br />Pattern: `^([0-9]\{1,5\}(h\|m\|s\|ms))\{1,4\}$` <br />Type: string <br />Optional: \{\} <br /> |
| `interval` _[Duration](#duration)_ | Time between keepalive probes. Defaults to 180s. |  | MaxLength: 32 <br />Pattern: `^([0-9]\{1,5\}(h\|m\|s\|ms))\{1,4\}$` <br />Type: string <br />Optional: \{\} <br /> |


#### KeyExchangeGroup

_Underlying type:_ _string_





_Appears in:_
- [BackendTLS](#backendtls)
- [FrontendTLS](#frontendtls)

| Field | Description |
| --- | --- |
| `X25519` |  |
| `P-256` |  |
| `P-384` |  |
| `X25519_MLKEM768` |  |
| `MLKEM1024` |  |


#### KubernetesResourceOverlay



KubernetesResourceOverlay provides a mechanism to customize generated
Kubernetes resources using [Strategic Merge
Patch](https://github.com/kubernetes/community/blob/main/contributors/devel/sig-api-machinery/strategic-merge-patch.md)
semantics.

# Overlay Application Order

Overlays are applied **after** all typed configuration fields have been processed.
The full merge order is:

 1. `GatewayClass` typed configuration fields, for example replicas or image settings from `parametersRef`
 2. `Gateway` typed configuration fields from `infrastructure.parametersRef`
 3. `GatewayClass` overlays are applied
 4. `Gateway` overlays are applied

This ordering means `Gateway`-level configuration overrides
`GatewayClass`-level configuration
at each stage. For example, if both levels set the same label, the Gateway value wins.



_Appears in:_
- [AgentgatewayParametersOverlays](#agentgatewayparametersoverlays)
- [AgentgatewayParametersSpec](#agentgatewayparametersspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `metadata` _[ObjectMetadata](#objectmetadata)_ | Refer to Kubernetes API documentation for fields of `metadata`. |  | Optional: \{\} <br /> |
| `spec` _[JSON](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#json-v1-apiextensions-k8s-io)_ | Partial resource spec merged using strategic merge patch. For a Deployment, put pod fields<br />under `template.spec`. GatewayClass overlays apply after typed fields, followed by Gateway<br />overlays. Use `$patch: delete` to remove a field or list item and `$patch: replace` to replace<br />a whole map or list. |  | Type: object <br />Optional: \{\} <br /> |


#### LLMProvider



Large language model provider that the backend routes requests to.

_Validation:_
- ExactlyOneOf: [openai azureopenai azure anthropic gemini vertexai bedrock custom copilot databricks]

_Appears in:_
- [AIBackend](#aibackend)
- [NamedLLMProvider](#namedllmprovider)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `openai` _[OpenAIConfig](#openaiconfig)_ | OpenAI provider settings. |  | Optional: \{\} <br /> |
| `copilot` _[CopilotConfig](#copilotconfig)_ | GitHub Copilot provider settings. |  | Optional: \{\} <br /> |
| `azureopenai` _[AzureOpenAIConfig](#azureopenaiconfig)_ | Azure OpenAI provider settings. |  | Optional: \{\} <br /> |
| `azure` _[AzureConfig](#azureconfig)_ | Azure provider with resource-based configuration.<br />Supports both Azure OpenAI and Azure AI Foundry resource types. |  | Optional: \{\} <br /> |
| `databricks` _[DatabricksConfig](#databricksconfig)_ | Databricks provider settings. |  | Optional: \{\} <br /> |
| `anthropic` _[AnthropicConfig](#anthropicconfig)_ | Anthropic provider settings. |  | Optional: \{\} <br /> |
| `gemini` _[GeminiConfig](#geminiconfig)_ | Gemini provider settings. |  | Optional: \{\} <br /> |
| `vertexai` _[VertexAIConfig](#vertexaiconfig)_ | Vertex AI provider settings. |  | Optional: \{\} <br /> |
| `bedrock` _[BedrockConfig](#bedrockconfig)_ | Bedrock provider settings. |  | Optional: \{\} <br /> |
| `custom` _[CustomProvider](#customprovider)_ | Custom provider configures a non-managed or self-hosted LLM provider.<br />Use this when the provider target and API formats should be declared<br />explicitly instead of inferred from a managed provider such as OpenAI or<br />Anthropic. |  | Optional: \{\} <br /> |
| `host` _[ShortString](#shortstring)_ | Hostname to send requests to.<br />For custom providers without backendRef, host and port specify the target.<br />For managed providers, host and port override the provider default. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `port` _integer_ | Port to send requests to. |  | Maximum: 65535 <br />Minimum: 1 <br />Optional: \{\} <br /> |
| `path` _[LongString](#longstring)_ | URL path to use for LLM provider API requests.<br />This is useful when you need to route requests to a different API endpoint while maintaining<br />compatibility with the original provider's API structure.<br />If not specified, the default path for the provider is used. |  | MaxLength: 1024 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `pathPrefix` _[LongString](#longstring)_ | Overrides the default base path prefix, such as `/v1`, for upstream requests.<br />Path translation for cross-format requests still applies using this prefix.<br />Only supported for OpenAI and Anthropic providers. |  | MaxLength: 1024 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### LocalBackendObjectReference



References a namespace-local backend resource.



_Appears in:_
- [CustomProvider](#customprovider)
- [CustomProviderSettings](#customprovidersettings)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `group` _string_ | API group of the referenced resource. For example, `gateway.networking.k8s.io`.<br />Defaults to the empty string, which identifies the core API group. |  | MaxLength: 253 <br />Pattern: `^$\|^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$` <br />Optional: \{\} <br /> |
| `kind` _string_ | Kind of the referenced resource. For example, `Service`.<br />Defaults to "Service" when not specified. |  | MaxLength: 63 <br />MinLength: 1 <br />Pattern: `^[a-zA-Z]([-a-zA-Z0-9]*[a-zA-Z0-9])?$` <br />Optional: \{\} <br /> |
| `name` _string_ | Name of the referenced resource. |  | MaxLength: 253 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `port` _integer_ | Destination port number to use for this resource.<br />Required when the referenced resource is a Kubernetes Service. |  | Maximum: 65535 <br />Minimum: 1 <br />Optional: \{\} <br /> |


#### LocalCACertificateRef



Same-namespace ConfigMap or Secret holding a PEM CA bundle.



_Appears in:_
- [BackendTLS](#backendtls)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `name` _[ObjectName](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#objectname)_ | Name of the referenced CA certificate source. |  | Required: \{\} <br /> |
| `kind` _string_ | Kind of the referenced CA certificate source. Omitted defaults to ConfigMap. |  | Enum: [ConfigMap Secret] <br />Optional: \{\} <br /> |
| `key` _string_ | Key within the referenced source holding the PEM-encoded CA bundle.<br />Omitted defaults to `ca.crt`. |  | MaxLength: 253 <br />MinLength: 1 <br />Pattern: `^[A-Za-z0-9]([A-Za-z0-9._-]*[A-Za-z0-9])?$` <br />Optional: \{\} <br /> |


#### LocalPolicyTargetReference



Selects one same-namespace object by `group`, `kind`, and `name`.
The object must be in the same namespace as the policy.



_Appears in:_
- [LocalPolicyTargetReferenceWithSectionName](#localpolicytargetreferencewithsectionname)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `group` _[Group](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#group)_ | The API group of the target resource.<br />For Kubernetes Gateway API resources, the group is `gateway.networking.k8s.io`. |  | MaxLength: 253 <br />Pattern: `^$\|^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$` <br />Required: \{\} <br /> |
| `kind` _[Kind](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#kind)_ | The API kind of the target resource, such as `Gateway` or `HTTPRoute`. |  | MaxLength: 63 <br />MinLength: 1 <br />Pattern: `^[a-zA-Z]([-a-zA-Z0-9]*[a-zA-Z0-9])?$` <br />Required: \{\} <br /> |
| `name` _[ObjectName](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#objectname)_ | The name of the target resource. |  | Required: \{\} <br /> |


#### LocalPolicyTargetReferenceWithSectionName



Selects one same-namespace object by `group`, `kind`, `name`, and,
optionally, `sectionName` or `port`.
The object must be in the same namespace as the policy.

_Validation:_
- AtMostOneOf: [sectionName port]

_Appears in:_
- [AgentgatewayPolicySpec](#agentgatewaypolicyspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `group` _[Group](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#group)_ | The API group of the target resource.<br />For Kubernetes Gateway API resources, the group is `gateway.networking.k8s.io`. |  | MaxLength: 253 <br />Pattern: `^$\|^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$` <br />Required: \{\} <br /> |
| `kind` _[Kind](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#kind)_ | The API kind of the target resource, such as `Gateway` or `HTTPRoute`. |  | MaxLength: 63 <br />MinLength: 1 <br />Pattern: `^[a-zA-Z]([-a-zA-Z0-9]*[a-zA-Z0-9])?$` <br />Required: \{\} <br /> |
| `name` _[ObjectName](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#objectname)_ | The name of the target resource. |  | Required: \{\} <br /> |
| `sectionName` _[SectionName](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#sectionname)_ | The named section of the target resource. |  | MaxLength: 253 <br />MinLength: 1 <br />Pattern: `^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$` <br />Optional: \{\} <br /> |
| `port` _integer_ | The port of the target resource this policy applies to.<br />At most one of `sectionName` or `port` may be set.<br />Only valid on frontend policies targeting a `Gateway`. |  | Maximum: 65535 <br />Minimum: 1 <br />Optional: \{\} <br /> |


#### LocalPolicyTargetSelector



Selects same-namespace objects by `group`, `kind`, and `matchLabels`.
The object must be in the same namespace as the policy and match the
specified labels.



_Appears in:_
- [LocalPolicyTargetSelectorWithSectionName](#localpolicytargetselectorwithsectionname)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `group` _[Group](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#group)_ | The API group of the target resource.<br />For Kubernetes Gateway API resources, the group is `gateway.networking.k8s.io`. |  | MaxLength: 253 <br />Pattern: `^$\|^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$` <br />Required: \{\} <br /> |
| `kind` _[Kind](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#kind)_ | The API kind of the target resource, such as `Gateway` or `HTTPRoute`. |  | MaxLength: 63 <br />MinLength: 1 <br />Pattern: `^[a-zA-Z]([-a-zA-Z0-9]*[a-zA-Z0-9])?$` <br />Required: \{\} <br /> |
| `matchLabels` _object (keys:string, values:string)_ | Labels that must be present on each selected target resource. |  | Required: \{\} <br /> |


#### LocalPolicyTargetSelectorWithSectionName



Selects same-namespace objects by `group`, `kind`, `matchLabels`, and,
optionally, `sectionName`.
Each selected object must be in the same namespace as the policy and match
the specified labels.
Prefer `targetRefs` when reconciliation latency is important, especially
when many policies target the same resource.

_Validation:_
- AtMostOneOf: [sectionName port]

_Appears in:_
- [AgentgatewayPolicySpec](#agentgatewaypolicyspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `group` _[Group](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#group)_ | The API group of the target resource.<br />For Kubernetes Gateway API resources, the group is `gateway.networking.k8s.io`. |  | MaxLength: 253 <br />Pattern: `^$\|^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$` <br />Required: \{\} <br /> |
| `kind` _[Kind](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#kind)_ | The API kind of the target resource, such as `Gateway` or `HTTPRoute`. |  | MaxLength: 63 <br />MinLength: 1 <br />Pattern: `^[a-zA-Z]([-a-zA-Z0-9]*[a-zA-Z0-9])?$` <br />Required: \{\} <br /> |
| `matchLabels` _object (keys:string, values:string)_ | Labels that must be present on each selected target resource. |  | Required: \{\} <br /> |
| `sectionName` _[SectionName](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#sectionname)_ | The named section of each selected target resource. |  | MaxLength: 253 <br />MinLength: 1 <br />Pattern: `^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$` <br />Optional: \{\} <br /> |
| `port` _integer_ | The port of each selected target resource this policy applies to.<br />At most one of `sectionName` or `port` may be set.<br />Only valid on frontend policies targeting a `Gateway`. |  | Maximum: 65535 <br />Minimum: 1 <br />Optional: \{\} <br /> |


#### LocalRateLimit



Local rate limiting policy. Local rate limits are handled on a per-proxy basis, without coordination
between instances of the proxy.

_Validation:_
- ExactlyOneOf: [requests tokens]

_Appears in:_
- [RateLimits](#ratelimits)
- [RateLimitsOrConditional](#ratelimitsorconditional)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `requests` _integer_ | Number of HTTP requests per unit of time that<br />are allowed. Requests exceeding this limit will fail with a `429`<br />error. |  | Minimum: 1 <br />Optional: \{\} <br /> |
| `tokens` _integer_ | Number of LLM tokens per unit of time that are<br />allowed. Requests exceeding this limit will fail with a `429` error.<br />Both input and output tokens are counted. However, token counts are not known until the request completes. As a<br />result, token-based rate limits will apply to future requests only. |  | Minimum: 1 <br />Optional: \{\} <br /> |
| `unit` _[LocalRateLimitUnit](#localratelimitunit)_ | Unit of time for the limit. |  | Required: \{\} <br /> |
| `burst` _integer_ | Allowance of requests above the request-per-unit<br />that should be allowed within a short period of time. |  | Minimum: 0 <br />Optional: \{\} <br /> |
| `key` _[CELExpression](#celexpression)_ | CEL expression selecting the bucket the request counts against, for example `jwt.sub` for a<br />per-user limit or `jwt.team` for a per-team limit. Each distinct value gets its own bucket with<br />the limit above. Requests without a value, or whose expression cannot be evaluated, share one<br />bucket. When unset, all requests share one bucket. Each proxy instance keeps a bounded number<br />of buckets per rule and drops the least used ones. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### LocalRateLimitUnit

_Underlying type:_ _string_





_Appears in:_
- [LocalRateLimit](#localratelimit)

| Field | Description |
| --- | --- |
| `Seconds` |  |
| `Minutes` |  |
| `Hours` |  |


#### LocalSecretKeyRef



References a same-namespace credential and optional key
Set only `name` for a Kubernetes Secret. When `key` is omitted, a
location-specific default key is used.



_Appears in:_
- [BackendAuth](#backendauth)
- [BackendAuthCredential](#backendauthcredential)
- [BasicAuthentication](#basicauthentication)
- [BedrockGuardrailsAuth](#bedrockguardrailsauth)
- [GcpAuth](#gcpauth)
- [JWTMCPConfig](#jwtmcpconfig)
- [MCPAuthentication](#mcpauthentication)
- [ModelBackendAuth](#modelbackendauth)
- [OAuthClientAuth](#oauthclientauth)
- [OAuthPrivateKeyJWT](#oauthprivatekeyjwt)
- [OIDCClient](#oidcclient)
- [OpenAIModerationAuth](#openaimoderationauth)
- [PromptGuardAuth](#promptguardauth)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `name` _[ObjectName](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#objectname)_ | Name of the referenced credential |  | Required: \{\} <br /> |
| `group` _string_ | API group of the credential; empty is the core group |  | Optional: \{\} <br /> |
| `kind` _string_ | Kind of the credential; defaults to `Secret` |  | Optional: \{\} <br /> |
| `key` _string_ | Key within the credential; the default depends on the field |  | MaxLength: 253 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### LocalSecretObjectRef



References a same-namespace credential
Set only `name` for a Kubernetes Secret



_Appears in:_
- [APIKeyAuthentication](#apikeyauthentication)
- [AwsAuth](#awsauth)
- [AzureAuth](#azureauth)
- [JwtSignAuth](#jwtsignauth)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `name` _[ObjectName](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#objectname)_ | Name of the referenced credential |  | Required: \{\} <br /> |
| `group` _string_ | API group of the credential; empty is the core group |  | Optional: \{\} <br /> |
| `kind` _string_ | Kind of the credential; defaults to `Secret` |  | Optional: \{\} <br /> |


#### LogTracingAttributes







_Appears in:_
- [AccessLog](#accesslog)
- [OtlpAccessLog](#otlpaccesslog)
- [Tracing](#tracing)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `remove` _[TinyString](#tinystring) array_ | Default fields to remove. For example,<br />`http.method`. |  | MaxItems: 32 <br />MaxLength: 64 <br />MinItems: 1 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `add` _[AttributeAdd](#attributeadd) array_ | Additional key-value pairs to add to each entry.<br />The value is a CEL expression. If the CEL expression fails to evaluate,<br />the pair will be excluded. |  | MinItems: 1 <br />Optional: \{\} <br /> |




#### MCPAuthentication







_Appears in:_
- [BackendMCP](#backendmcp)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `resourceMetadata` _object (keys:string, values:[JSON](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#json-v1-apiextensions-k8s-io))_ | Metadata to use for MCP resources. |  | Optional: \{\} <br /> |
| `provider` _[McpIDP](#mcpidp)_ | Identity provider to use for authentication. |  | Optional: \{\} <br /> |
| `issuer` _[ShortString](#shortstring)_ | IdP that issued the JWT. This corresponds to the<br />`iss` claim ([RFC 7519 §4.1.1](https://tools.ietf.org/html/rfc7519#section-4.1.1)). |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `audiences` _string array_ | Allowed audiences that are allowed<br />access. This corresponds to the `aud` claim<br />([RFC 7519 §4.1.3](https://datatracker.ietf.org/doc/html/rfc7519#section-4.1.3)).<br />If unset, any audience is allowed. |  | MaxItems: 64 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `jwks` _[RemoteJWKS](#remotejwks)_ | Remote JSON Web Key used to validate the signature of<br />the JWT. |  | ExactlyOneOf: [backendRef url] <br />Required: \{\} <br /> |
| `mode` _[JWTAuthenticationMode](#jwtauthenticationmode)_ | Validation mode for JWT authentication. Defaults to `Strict`. |  | Optional: \{\} <br /> |
| `validation` _[JWTValidationOptions](#jwtvalidationoptions)_ | Additional JWT claim presence requirements. Defaults to requiring `exp`.<br />Issuer validation always requires `iss`; a non-empty audiences list also<br />requires `aud`, regardless of these options. An empty `requiredClaims`<br />list removes only the additional presence requirements. Expiration is<br />still checked whenever `exp` is present. |  | Optional: \{\} <br /> |
| `clientId` _string_ | Client ID to use for short-circuiting Dynamic Client Registration.<br />If set, the gateway will not proxy registration requests to the IDP and instead return this client ID. |  | Optional: \{\} <br /> |
| `clientSecretRef` _[LocalSecretKeyRef](#localsecretkeyref)_ | Reference to a Kubernetes Secret holding the OAuth client secret of the app<br />registration identified by `clientId` (for example Entra ID confidential clients,<br />which require the secret at the token endpoint). The gateway injects it into the<br />token requests it proxies to the provider. Defaults to the `clientSecret` key;<br />override via `clientSecretRef.key`. |  | Optional: \{\} <br /> |


#### MCPBackend



MCP backend settings.



_Appears in:_
- [AgentgatewayBackendSpec](#agentgatewaybackendspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `targets` _[McpTargetSelector](#mcptargetselector) array_ | MCP targets to use for this backend. Policies<br />targeting MCP targets must use `targetRefs[].sectionName` to select<br />the target by name. |  | ExactlyOneOf: [selector static] <br />MaxItems: 128 <br />MinItems: 1 <br />Required: \{\} <br /> |
| `sessionRouting` _[SessionRouting](#sessionrouting)_ | MCP session routing behavior.<br />Defaults to `Stateful` if not set. |  | Optional: \{\} <br /> |
| `failureMode` _[FailureMode](#failuremode)_ | Behavior when MCP targets fail to initialize or<br />become unavailable at runtime. `FailOpen` skips failed targets and<br />continues serving from healthy ones. `FailClosed` (default) fails the<br />entire session if any target fails. |  | Optional: \{\} <br /> |
| `prefixMode` _[PrefixMode](#prefixmode)_ | How tool and prompt names are prefixed with the target name. Resource URIs<br />always retain target routing information when multiplexing and are unaffected.<br />`Conditional` (default) prefixes only when there are multiple targets.<br />`Always` prefixes even with a single target. `Never` exposes unprefixed<br />names and routes calls by looking up which target serves the name;<br />names must be unique across targets. |  | Optional: \{\} <br /> |


#### MCPGuardrails



MCPGuardrails is the MCP-layer analog of Envoy ext_authz: an ordered chain of
policy processors invoked per JSON-RPC method.



_Appears in:_
- [BackendMCP](#backendmcp)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `processors` _[MCPGuardrailsProcessor](#mcpguardrailsprocessor) array_ | `processors` is the ordered list of policy processors applied to matched<br />methods. Processors run in the order listed; the first to reject a request<br />short-circuits the chain. |  | ExactlyOneOf: [remote expression] <br />MaxItems: 16 <br />MinItems: 1 <br />Required: \{\} <br /> |


#### MCPGuardrailsExpression



In-process guardrail driven by CEL expressions.

_Validation:_
- ExactlyOneOf: [reject transform]

_Appears in:_
- [MCPGuardrailsProcessor](#mcpguardrailsprocessor)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `condition` _[CELExpression](#celexpression)_ | Condition gating the action; absent means always. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `reject` _string_ | Reject with this message. |  | MaxLength: 4096 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `transform` _[CELExpression](#celexpression)_ | Returns a replacement body (`mcp.params` on requests or `mcp.result` on responses).<br />Use `merge` to preserve fields you do not wish to mutate; `null` leaves the body unchanged. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### MCPGuardrailsProcessor



MCPGuardrailsProcessor selects a single policy processor. Exactly one variant must be set.

_Validation:_
- ExactlyOneOf: [remote expression]

_Appears in:_
- [MCPGuardrails](#mcpguardrails)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `remote` _[MCPGuardrailsRemote](#mcpguardrailsremote)_ | `remote` configures a gRPC policy server. |  | ExactlyOneOf: [backendRef url] <br />Optional: \{\} <br /> |
| `expression` _[MCPGuardrailsExpression](#mcpguardrailsexpression)_ | In-process guardrail driven by CEL expressions. |  | ExactlyOneOf: [reject transform] <br />Optional: \{\} <br /> |
| `methods` _object (keys:string, values:[MCPMethodPhase](#mcpmethodphase))_ | `methods` is the allowlist of JSON-RPC methods (e.g. `tools/call`,<br />`tools/list`) routed through this processor, keyed by method name with the<br />phase it runs in. Keys may be exact, a prefix wildcard (`tools/*`), a suffix<br />wildcard (`*/list`), or `*` for all methods; the most specific match wins.<br />Methods matching no key, including unknown ones, bypass this processor. |  | MaxProperties: 64 <br />MinProperties: 1 <br />Required: \{\} <br /> |


#### MCPGuardrailsRemote





_Validation:_
- ExactlyOneOf: [backendRef url]

_Appears in:_
- [MCPGuardrailsProcessor](#mcpguardrailsprocessor)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `backendRef` _[BackendObjectReference](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#backendobjectreference)_ | Backend for this policy; mutually exclusive with `url`. |  | Optional: \{\} <br /> |
| `url` _[LongString](#longstring)_ | HTTP(S) endpoint for this policy; mutually exclusive with `backendRef`. `https` enables<br />backend TLS. The host is used as-is, so a Service hostname gets no Service policies or load<br />balancing. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^https?://[^/?#@]+(/[^?#]*)?$` <br />Optional: \{\} <br /> |
| `failureMode` _[FailureMode](#failuremode)_ | `failureMode` controls behavior when the policy server is unreachable<br />or returns an error. `FailOpen` allows the request; `FailClosed`<br />(default) denies it. |  | Optional: \{\} <br /> |
| `metadata` _object (keys:string, values:[CELExpression](#celexpression))_ | Refer to Kubernetes API documentation for fields of `metadata`. |  | MaxProperties: 64 <br />Optional: \{\} <br /> |
| `allowedRequestHeaders` _[HeaderName](#headername) array_ | `allowedRequestHeaders` lists the incoming request headers forwarded to<br />the policy server in `McpRequest.headers`. If empty, all headers and<br />pseudo-headers (`:authority`, `:method`, ...) are forwarded. Matching is<br />case-insensitive. |  | MaxItems: 64 <br />MaxLength: 256 <br />MinLength: 1 <br />Pattern: `^:?[A-Za-z0-9!#$%&'*+\-.^_\x60\|~]+$` <br />Optional: \{\} <br /> |
| `disallowedRequestHeaders` _[HeaderName](#headername) array_ | `disallowedRequestHeaders` lists header names never forwarded to the<br />policy server, even if listed in `allowedRequestHeaders`. Matching is<br />case-insensitive. |  | MaxItems: 64 <br />MaxLength: 256 <br />MinLength: 1 <br />Pattern: `^:?[A-Za-z0-9!#$%&'*+\-.^_\x60\|~]+$` <br />Optional: \{\} <br /> |


#### MCPMethodPhase

_Underlying type:_ _string_

MCPMethodPhase controls when an MCP method is run through the guardrails pipeline.



_Appears in:_
- [MCPGuardrailsProcessor](#mcpguardrailsprocessor)

| Field | Description |
| --- | --- |
| `Off` |  |
| `Request` |  |
| `Response` |  |
| `Full` |  |


#### MCPProtocol

_Underlying type:_ _string_

Protocol to use for an MCP target.



_Appears in:_
- [McpTarget](#mcptarget)

| Field | Description |
| --- | --- |
| `StreamableHTTP` | MCPProtocolStreamableHTTP specifies that `StreamableHTTP` must be used as<br />the protocol.<br /> |
| `SSE` | MCPProtocolSSE specifies that Server-Sent Events (`SSE`) must be used as<br />the protocol.<br /> |


#### McpIDP

_Underlying type:_ _string_





_Appears in:_
- [JWTMCPConfig](#jwtmcpconfig)
- [MCPAuthentication](#mcpauthentication)

| Field | Description |
| --- | --- |
| `Auth0` |  |
| `Keycloak` |  |
| `Okta` |  |
| `Descope` |  |
| `Authentik` |  |
| `Entra` |  |


#### McpListCache







_Appears in:_
- [McpTargetSelector](#mcptargetselector)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `ttl` _[Duration](#duration)_ | How long to cache a response. Capped by the server's `ttlMs` when it<br />is positive. |  | MaxLength: 32 <br />Pattern: `^([0-9]\{1,5\}(h\|m\|s\|ms))\{1,4\}$` <br />Type: string <br />Required: \{\} <br /> |
| `key` _[CELExpression](#celexpression)_ | CEL expression identifying who may share a cached response. Requests<br />that evaluate to the same string share entries; responses are not<br />cached for requests where it does not evaluate to a string. Use verified<br />identity such as `jwt.sub`: a client-controlled value such as a request<br />header lets any client read another user's cached list. To share entries<br />across all requests, use a constant string such as `"'all'"`. |  | MaxLength: 16384 <br />MinLength: 1 <br />Required: \{\} <br /> |


#### McpSelector







_Appears in:_
- [McpTargetSelector](#mcptargetselector)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `namespaces` _[LabelSelector](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#labelselector-v1-meta)_ | `namespace` is the label selector for namespaces that `Service`<br />resources should be selected from. If unset, only the namespace of the<br />`AgentgatewayBackend` is searched. |  | Optional: \{\} <br /> |
| `services` _[LabelSelector](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#labelselector-v1-meta)_ | `services` is the label selector for which `Service` resources should be<br />selected. |  | Optional: \{\} <br /> |


#### McpTarget



MCP target configuration.

_Validation:_
- ExactlyOneOf: [host backendRef]

_Appears in:_
- [McpTargetSelector](#mcptargetselector)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `host` _[ShortString](#shortstring)_ | Hostname or IP address of the MCP target. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `backendRef` _[LocalObjectReference](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#localobjectreference-v1-core)_ | Namespace-local `Service` resource by name.<br />When set, this replaces `host` only; `port`, `path`, and `protocol`<br />remain configured on this target. |  | Optional: \{\} <br /> |
| `port` _integer_ | Port number of the MCP target. |  | Maximum: 65535 <br />Minimum: 1 <br />Required: \{\} <br /> |
| `path` _[LongString](#longstring)_ | URL path of the MCP target endpoint.<br />Defaults to `"/sse"` for the `SSE` protocol or `"/mcp"` for the<br />`StreamableHTTP` protocol if not specified. |  | MaxLength: 1024 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `protocol` _[MCPProtocol](#mcpprotocol)_ | Protocol to use for the connection to the MCP<br />target. |  | Optional: \{\} <br /> |
| `policies` _[BackendSimple](#backendsimple)_ | Policies for communicating with this backend.<br />Policies may also be set in `AgentgatewayPolicy`, or in the top-level<br />`AgentgatewayBackend`. Policies are merged on a field-level basis, with<br />order: `AgentgatewayPolicy` < `AgentgatewayBackend` < `AgentgatewayBackend` MCP (this field).<br />This field may only be used with host-based static targets, not<br />`backendRef`. |  | Optional: \{\} <br /> |


#### McpTargetSelector



MCP target selection for this backend.

_Validation:_
- ExactlyOneOf: [selector static]

_Appears in:_
- [MCPBackend](#mcpbackend)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `name` _[SectionName](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#sectionname)_ | Name of the MCP target. |  | Required: \{\} <br /> |
| `selector` _[McpSelector](#mcpselector)_ | Label selector used to select `Service` resources.<br />Selected `Service` ports must set `appProtocol: agentgateway.dev/mcp` for<br />streamable HTTP or `appProtocol: agentgateway.dev/mcp-sse` for SSE. Ports<br />without a recognized MCP `appProtocol` value are ignored.<br />If policies are needed on a per-service basis, `AgentgatewayPolicy` can<br />target the desired `Service`. |  | Optional: \{\} <br /> |
| `static` _[McpTarget](#mcptarget)_ | Static MCP destination. When connecting to<br />in-cluster `Service` resources, it is recommended to use `selector`<br />instead. |  | ExactlyOneOf: [host backendRef] <br />Optional: \{\} <br /> |
| `condition` _[CELExpression](#celexpression)_ | CEL expression evaluated per request; when it evaluates to false, the<br />target is excluded from the virtual MCP. `mcp.target.name` is available.<br />With `selector`, the condition applies to each selected target. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `listCache` _[McpListCache](#mcplistcache)_ | Caching for list responses (`tools/list`, `prompts/list`, ...) that the<br />server does not mark as cacheable for everyone: responses with `private`<br />cache scope, `ttlMs: 0`, or no `ttlMs`. `ttlMs: 0` is what most SDKs send<br />by default, so it is treated like a missing hint. Responses the server<br />marks `public` with a positive `ttlMs` are always cached for that TTL.<br />With `selector`, the cache applies to each selected target. |  | Optional: \{\} <br /> |


#### Message



An entry for a message to prepend or append to each prompt.



_Appears in:_
- [AIPromptEnrichment](#aipromptenrichment)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `role` _string_ | Role of the message. The available roles depend on the backend<br />LLM provider model, such as `SYSTEM` or `USER` in the OpenAI API. |  | Required: \{\} <br /> |
| `content` _string_ | String content of the message. |  | Required: \{\} <br /> |


#### MetricAttributes







_Appears in:_
- [MetricLabels](#metriclabels)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `add` _[AttributeAdd](#attributeadd) array_ | Additional key-value pairs to add as custom labels<br />to all Prometheus metrics. The value is a CEL expression evaluated<br />per-request. If the CEL expression fails to evaluate, the label value<br />is set to "unknown".<br />WARNING: High-cardinality labels (e.g., per-user IDs) can significantly<br />increase Prometheus storage and memory usage. Prefer low-cardinality<br />dimensions like team or environment. |  | MaxItems: 16 <br />MinItems: 1 <br />Optional: \{\} <br /> |


#### MetricLabels



Custom labels to add to Prometheus metrics.



_Appears in:_
- [Frontend](#frontend)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `attributes` _[MetricAttributes](#metricattributes)_ | Customizations to the labels that are<br />added to Prometheus metrics. |  | Required: \{\} <br /> |


#### ModelBackendAuth



ModelBackendAuth configures credentials for a model provider.

_Validation:_
- AtMostOneOf: [key secretRef passthrough aws azure gcp oauthTokenExchange oauthClientCredentials]

_Appears in:_
- [ModelPolicies](#modelpolicies)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `key` _string_ | Inline key to use as the value of the `Authorization` header. This option<br />is the least secure; usage of a `Secret` is preferred. |  | MaxLength: 2048 <br />Optional: \{\} <br /> |
| `secretRef` _[LocalSecretKeyRef](#localsecretkeyref)_ | Credential source for the authorization value, defaulting to a Kubernetes<br />`Secret`. By default, the value is read from the `Authorization` key; set<br />`secretRef.key` to override it. A `Bearer ` prefix is stripped only from<br />the default `Authorization` key. |  | Optional: \{\} <br /> |
| `passthrough` _[BackendAuthPassthrough](#backendauthpassthrough)_ | Reuses a client token already validated by another policy. Those policies<br />may strip client credentials; passthrough adds the original token back to<br />the backend request. Without client auth policies, this has no effect. |  | Optional: \{\} <br /> |
| `aws` _[AwsAuth](#awsauth)_ | Explicit AWS authentication method for the model provider. When omitted,<br />default AWS SDK credential discovery is used. |  | Optional: \{\} <br /> |
| `azure` _[AzureAuth](#azureauth)_ | Azure authentication method for the model provider. |  | AtMostOneOf: [secretRef managedIdentity workloadIdentity] <br />Optional: \{\} <br /> |
| `gcp` _[GcpAuth](#gcpauth)_ | Google authentication method for the model provider. When omitted,<br />default Google credential discovery is used. |  | Optional: \{\} <br /> |
| `oauthTokenExchange` _[OAuthTokenExchange](#oauthtokenexchange)_ | OAuth 2.0 token exchange (RFC 8693) / jwt-bearer (RFC 7523)<br />authentication. |  | ExactlyOneOf: [backendRef url] <br />Optional: \{\} <br /> |
| `oauthClientCredentials` _[OAuthClientCredentials](#oauthclientcredentials)_ | OAuth 2.0 client credentials grant (RFC 6749 §4.4) authentication. |  | ExactlyOneOf: [backendRef url] <br />Optional: \{\} <br /> |
| `location` _[AuthorizationLocation](#authorizationlocation)_ | Where backend credentials are inserted. If omitted, credentials are<br />written to the `Authorization` header with the `Bearer ` prefix. This<br />applies to `key`, `secretRef`, and `passthrough`. Entries in<br />`credentials` carry their own location. |  | ExactlyOneOf: [header queryParameter cookie] <br />Optional: \{\} <br /> |
| `credentials` _[BackendAuthCredential](#backendauthcredential) array_ | Credentials is a list of additional credentials to inject on the backend<br />request. Each entry writes its value to the entry's location.<br />`credentials` is independent of the primary `key`/`secretRef`/`passthrough`<br />mechanism and may be set on its own or alongside it. |  | ExactlyOneOf: [secretRef gcp] <br />MaxItems: 8 <br />MinItems: 1 <br />Optional: \{\} <br /> |


#### ModelCatalogConfigMapRef



ModelCatalogConfigMapRef identifies a ConfigMap holding model cost catalog JSON.
The ConfigMap must be in the same namespace as the Gateway that references it.



_Appears in:_
- [ModelCatalogSource](#modelcatalogsource)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `name` _string_ |  |  | MinLength: 1 <br />Required: \{\} <br /> |
| `key` _string_ | Data key whose value is the catalog JSON. Defaults to "catalog.json". |  | Optional: \{\} <br /> |


#### ModelCatalogSource



ModelCatalogSource is a single source of model cost catalog data.



_Appears in:_
- [ModelCatalogSpec](#modelcatalogspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `configMap` _[ModelCatalogConfigMapRef](#modelcatalogconfigmapref)_ |  |  | Optional: \{\} <br /> |


#### ModelCatalogSpec



ModelCatalogSpec configures model cost catalog sources for the agentgateway proxy.



_Appears in:_
- [AgentgatewayParametersConfigs](#agentgatewayparametersconfigs)
- [AgentgatewayParametersSpec](#agentgatewayparametersspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `sources` _[ModelCatalogSource](#modelcatalogsource) array_ |  |  | Optional: \{\} <br /> |


#### ModelMatch



ModelMatch contains conditions for selecting a model.



_Appears in:_
- [AgentgatewayModelSpec](#agentgatewaymodelspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `model` _[LongString](#longstring)_ | Model name matched against client requests. It may be exact, a suffix<br />wildcard such as `gpt-*`, a prefix wildcard such as `*-latest`, or `*`.<br />When omitted, the model matches metadata.name exactly. |  | MaxLength: 1024 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### ModelObjectReference



References a same-namespace model resource. When group and kind are omitted,
the reference selects a model of the referring model's own kind.



_Appears in:_
- [ConditionalModelTarget](#conditionalmodeltarget)
- [FailoverModelTarget](#failovermodeltarget)
- [ModelTargetReference](#modeltargetreference)
- [WeightedModelTarget](#weightedmodeltarget)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `group` _[Group](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#group)_ | API group of the referenced model, such as `agentgateway.dev`. |  | MaxLength: 253 <br />Pattern: `^$\|^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$` <br />Optional: \{\} <br /> |
| `kind` _[Kind](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#kind)_ | Kind of the referenced model, such as `AgentgatewayModel`. |  | MaxLength: 63 <br />MinLength: 1 <br />Pattern: `^[a-zA-Z]([-a-zA-Z0-9]*[a-zA-Z0-9])?$` <br />Optional: \{\} <br /> |
| `name` _[ObjectName](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#objectname)_ | Name of the referenced model. |  | Required: \{\} <br /> |


#### ModelPolicies



ModelPolicies configures a concrete model.



_Appears in:_
- [AgentgatewayModelSpec](#agentgatewaymodelspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `transformations` _[FieldTransformation](#fieldtransformation) array_ | CEL transformations applied to fields in the provider request body. |  | MaxItems: 64 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `finalTransformations` _[FieldTransformation](#fieldtransformation) array_ | CEL transformations applied to fields in the provider request body.<br />After conversion from one provider format to another, these transformations are applied to the converted request body. |  | MaxItems: 64 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `authorization` _[Authorization](#authorization)_ | Authorization rules that clients must satisfy to use this model. |  | Optional: \{\} <br /> |
| `auth` _[ModelBackendAuth](#modelbackendauth)_ | Credentials used to authenticate requests to this model provider. |  | AtMostOneOf: [key secretRef passthrough aws azure gcp oauthTokenExchange oauthClientCredentials] <br />Optional: \{\} <br /> |
| `extAuth` _[ExtAuth](#extauth)_ | External authentication configuration for requests sent to this model provider.<br />Takes precedence over backend-level `extAuth` policies attached at broader<br />scopes (for example, on the parent Gateway or HTTPRoute); at most one<br />backend-level `extAuth` executes per upstream call. |  | Optional: \{\} <br /> |
| `health` _[Health](#health)_ | Health checking and eviction behavior for this model provider. |  | Optional: \{\} <br /> |
| `tls` _[BackendTLS](#backendtls)_ | TLS settings for connections to this model provider. |  | AtMostOneOf: [verifySubjectAltNames insecureSkipVerify] <br />Optional: \{\} <br /> |
| `tunnel` _[BackendTunnel](#backendtunnel)_ | Proxy tunnel used to reach this model provider. |  | ExactlyOneOf: [backendRef url] <br />Optional: \{\} <br /> |
| `headers` _[HeaderModifiers](#headermodifiers)_ | Request and response header changes applied to provider traffic. |  | Optional: \{\} <br /> |
| `promptGuard` _[AIPromptGuard](#aipromptguard)_ | Guardrails for requests and responses sent to this model provider. |  | Optional: \{\} <br /> |


#### ModelProvider

_Underlying type:_ _string_

ModelProvider identifies the LLM provider serving a concrete model.



_Appears in:_
- [AgentgatewayModelSpec](#agentgatewaymodelspec)

| Field | Description |
| --- | --- |
| `OpenAI` |  |
| `Copilot` |  |
| `Azure` |  |
| `Databricks` |  |
| `Anthropic` |  |
| `Gemini` |  |
| `VertexAI` |  |
| `Bedrock` |  |
| `Cohere` |  |
| `Ollama` |  |
| `Baseten` |  |
| `Cerebras` |  |
| `Deepinfra` |  |
| `Deepseek` |  |
| `Groq` |  |
| `Huggingface` |  |
| `Mistral` |  |
| `Openrouter` |  |
| `TogetherAI` |  |
| `XAI` |  |
| `Fireworks` |  |
| `Meta` |  |
| `Perplexity` |  |
| `Typesafe` |  |
| `Nebius` |  |
| `CoreWeave` |  |
| `WorkersAI` |  |
| `Custom` |  |


#### ModelTargetReference







_Appears in:_
- [CalloutModelRouting](#calloutmodelrouting)
- [ConditionalModelTarget](#conditionalmodeltarget)
- [FailoverModelTarget](#failovermodeltarget)
- [WeightedModelTarget](#weightedmodeltarget)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `modelRef` _[ModelObjectReference](#modelobjectreference)_ | Same-namespace model resource selected by this target. |  | Required: \{\} <br /> |
| `model` _[LongString](#longstring)_ | Concrete model name selected through the referenced model. It is required<br />when modelRef points to a wildcard match.model. When omitted, the referenced<br />model's exact effective match.model is used. |  | MaxLength: 1024 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### ModelVisibility

_Underlying type:_ _string_

Visibility of a model to direct client requests.



_Appears in:_
- [AgentgatewayModelSpec](#agentgatewaymodelspec)

| Field | Description |
| --- | --- |
| `Public` | ModelVisibilityPublic allows direct client requests and includes the model<br />in model discovery responses.<br /> |
| `Internal` | ModelVisibilityInternal allows selection only by virtual models.<br /> |


#### NamedLLMProvider







_Appears in:_
- [PriorityGroup](#prioritygroup)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `name` _[SectionName](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#sectionname)_ | Name of the provider. Policies can target this provider by name. |  | Required: \{\} <br /> |
| `policies` _[BackendWithAI](#backendwithai)_ | Policies for communicating with this backend.<br />Policies may also be set in `AgentgatewayPolicy`, or in the top-level<br />`AgentgatewayBackend`. Policies are merged on a field-level basis, with<br />order: `AgentgatewayPolicy` < `AgentgatewayBackend` < `AgentgatewayBackend`<br />LLM provider (this field). |  | Optional: \{\} <br /> |
| `openai` _[OpenAIConfig](#openaiconfig)_ | OpenAI provider settings. |  | Optional: \{\} <br /> |
| `copilot` _[CopilotConfig](#copilotconfig)_ | GitHub Copilot provider settings. |  | Optional: \{\} <br /> |
| `azureopenai` _[AzureOpenAIConfig](#azureopenaiconfig)_ | Azure OpenAI provider settings. |  | Optional: \{\} <br /> |
| `azure` _[AzureConfig](#azureconfig)_ | Azure provider with resource-based configuration.<br />Supports both Azure OpenAI and Azure AI Foundry resource types. |  | Optional: \{\} <br /> |
| `databricks` _[DatabricksConfig](#databricksconfig)_ | Databricks provider settings. |  | Optional: \{\} <br /> |
| `anthropic` _[AnthropicConfig](#anthropicconfig)_ | Anthropic provider settings. |  | Optional: \{\} <br /> |
| `gemini` _[GeminiConfig](#geminiconfig)_ | Gemini provider settings. |  | Optional: \{\} <br /> |
| `vertexai` _[VertexAIConfig](#vertexaiconfig)_ | Vertex AI provider settings. |  | Optional: \{\} <br /> |
| `bedrock` _[BedrockConfig](#bedrockconfig)_ | Bedrock provider settings. |  | Optional: \{\} <br /> |
| `custom` _[CustomProvider](#customprovider)_ | Custom provider configures a non-managed or self-hosted LLM provider.<br />Use this when the provider target and API formats should be declared<br />explicitly instead of inferred from a managed provider such as OpenAI or<br />Anthropic. |  | Optional: \{\} <br /> |
| `host` _[ShortString](#shortstring)_ | Hostname to send requests to.<br />For custom providers without backendRef, host and port specify the target.<br />For managed providers, host and port override the provider default. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `port` _integer_ | Port to send requests to. |  | Maximum: 65535 <br />Minimum: 1 <br />Optional: \{\} <br /> |
| `path` _[LongString](#longstring)_ | URL path to use for LLM provider API requests.<br />This is useful when you need to route requests to a different API endpoint while maintaining<br />compatibility with the original provider's API structure.<br />If not specified, the default path for the provider is used. |  | MaxLength: 1024 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `pathPrefix` _[LongString](#longstring)_ | Overrides the default base path prefix, such as `/v1`, for upstream requests.<br />Path translation for cross-format requests still applies using this prefix.<br />Only supported for OpenAI and Anthropic providers. |  | MaxLength: 1024 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### NamespacedMetadataContext

_Underlying type:_ _map[string]CELExpression_

NamespacedMetadataContext holds the CEL expressions for a single metadata
namespace, keyed by the metadata key within that namespace.



_Appears in:_
- [ExtProc](#extproc)
- [ExtProcOrConditional](#extprocorconditional)





#### OAuthActorToken







_Appears in:_
- [OAuthTokenExchange](#oauthtokenexchange)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `source` _[AuthorizationExtractionLocation](#authorizationextractionlocation)_ | Where to read the actor token. Actor tokens have no default source. |  | ExactlyOneOf: [header queryParameter cookie expression] <br />Required: \{\} <br /> |
| `tokenType` _[OAuthTokenType](#oauthtokentype)_ | OAuth token type. Empty defaults to AccessToken. Custom absolute URI values<br />are supported for actor tokens. |  | Optional: \{\} <br /> |
| `mayAct` _[OAuthMayActValidationMode](#oauthmayactvalidationmode)_ | may_act claim validation mode. When omitted, may_act is not enforced. |  | Optional: \{\} <br /> |


#### OAuthClientAuth



OAuthClientAuth configures token endpoint client authentication.



_Appears in:_
- [CrossAppAccessEndpoint](#crossappaccessendpoint)
- [OAuthClientCredentials](#oauthclientcredentials)
- [OAuthTokenExchange](#oauthtokenexchange)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `clientId` _string_ | Client ID sent to the token endpoint. |  | MinLength: 1 <br />Required: \{\} <br /> |
| `secretRef` _[LocalSecretKeyRef](#localsecretkeyref)_ | Secret providing the `clientSecret` key by default; override via<br />`secretRef.key`. When omitted, client_id is sent without a secret, which<br />is only valid with ClientSecretPost. |  | Optional: \{\} <br /> |
| `privateKeyJwt` _[OAuthPrivateKeyJWT](#oauthprivatekeyjwt)_ | Client assertion settings. Required when method is PrivateKeyJwt. |  | Optional: \{\} <br /> |
| `method` _[OAuthClientAuthMethod](#oauthclientauthmethod)_ | Client authentication method. Defaults to ClientSecretBasic. |  | Optional: \{\} <br /> |


#### OAuthClientAuthMethod

_Underlying type:_ _string_





_Appears in:_
- [OAuthClientAuth](#oauthclientauth)

| Field | Description |
| --- | --- |
| `ClientSecretBasic` |  |
| `ClientSecretPost` |  |
| `PrivateKeyJwt` |  |


#### OAuthClientCredentials



OAuth 2.0 client credentials grant (RFC 6749 §4.4) settings for backend authentication.

_Validation:_
- ExactlyOneOf: [backendRef url]

_Appears in:_
- [BackendAuth](#backendauth)
- [ModelBackendAuth](#modelbackendauth)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `backendRef` _[BackendObjectReference](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#backendobjectreference)_ | Backend for this policy; mutually exclusive with `url`. |  | Optional: \{\} <br /> |
| `url` _[LongString](#longstring)_ | HTTP(S) endpoint for this policy; mutually exclusive with `backendRef`. `https` enables<br />backend TLS. The host is used as-is, so a Service hostname gets no Service policies or load<br />balancing. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^https?://[^/?#@]+(/[^?#]*)?$` <br />Optional: \{\} <br /> |
| `path` _string_ | Token endpoint path; defaults to "/". Must start with "/". |  | Pattern: `^/` <br />Optional: \{\} <br /> |
| `clientAuth` _[OAuthClientAuth](#oauthclientauth)_ | Client authentication for the token endpoint. |  | Required: \{\} <br /> |
| `audiences` _[ShortString](#shortstring) array_ | Audiences sent to the token endpoint. |  | MaxItems: 64 <br />MaxLength: 256 <br />MinItems: 1 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `scopes` _string array_ | Scopes sent to the token endpoint. |  | MaxItems: 64 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `resources` _string array_ | Resources sent to the token endpoint. |  | MaxItems: 64 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `additionalParams` _object (keys:string, values:[CELExpression](#celexpression))_ | Extra form params; values are CEL expressions over the incoming request.<br />Parameters set by the gateway itself (for example `scope`, `audience`, or `client_id`) may not be overridden. |  | MaxProperties: 64 <br />Optional: \{\} <br /> |
| `location` _[AuthorizationLocation](#authorizationlocation)_ | Where the issued token is written to the backend request.<br />Defaults to Authorization: Bearer. |  | ExactlyOneOf: [header queryParameter cookie] <br />Optional: \{\} <br /> |
| `cache` _[OAuthTokenCache](#oauthtokencache)_ | Response cache configuration. |  | Optional: \{\} <br /> |


#### OAuthGrantType

_Underlying type:_ _string_





_Appears in:_
- [OAuthTokenExchange](#oauthtokenexchange)

| Field | Description |
| --- | --- |
| `TokenExchange` |  |
| `JwtBearer` |  |


#### OAuthInMemoryTokenCache







_Appears in:_
- [OAuthTokenCache](#oauthtokencache)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `maxEntries` _integer_ | Default 8192; 0 disables the cache. |  | Optional: \{\} <br /> |
| `defaultTtl` _[Duration](#duration)_ | TTL used when the token endpoint omits expires_in. Default 300s. |  | MaxLength: 32 <br />Pattern: `^([0-9]\{1,5\}(h\|m\|s\|ms))\{1,4\}$` <br />Type: string <br />Optional: \{\} <br /> |


#### OAuthMayActValidationMode

_Underlying type:_ _string_





_Appears in:_
- [OAuthActorToken](#oauthactortoken)

| Field | Description |
| --- | --- |
| `Required` | Require the subject's may_act claim to authorize the actor.<br /> |


#### OAuthPrivateKeyJWT



OAuthPrivateKeyJWT configures RFC 7523 private_key_jwt client authentication.



_Appears in:_
- [OAuthClientAuth](#oauthclientauth)
- [OIDCClient](#oidcclient)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `signingKeyRef` _[LocalSecretKeyRef](#localsecretkeyref)_ | PEM-encoded RSA or EC private key; key defaults to `signingKey`. |  | Required: \{\} <br /> |
| `certificateRef` _[LocalSecretKeyRef](#localsecretkeyref)_ | PEM-encoded X.509 certificate chain, leaf first, for certificateHeader. The<br />leaf public key should match signingKeyRef; a mismatch only logs a warning<br />but the token endpoint will reject the assertions. Required when<br />certificateHeader is set. The key defaults to `certificate`. |  | Optional: \{\} <br /> |
| `certificateHeader` _[OAuthPrivateKeyJWTCertificateHeader](#oauthprivatekeyjwtcertificateheader)_ | JWS certificate header. Required when certificateRef is set. |  | Optional: \{\} <br /> |
| `alg` _[JwtSigningAlg](#jwtsigningalg)_ | JWS signing algorithm. Defaults to RS256. |  | Optional: \{\} <br /> |
| `kid` _string_ | Optional JWS key ID header. |  | Optional: \{\} <br /> |
| `assertionAudience` _string_ | Audience for the client assertion, typically the token endpoint URL.<br />For OIDC, defaults to the provider's token endpoint URL when omitted. |  | MinLength: 1 <br />Optional: \{\} <br /> |


#### OAuthPrivateKeyJWTCertificateHeader

_Underlying type:_ _string_





_Appears in:_
- [OAuthPrivateKeyJWT](#oauthprivatekeyjwt)

| Field | Description |
| --- | --- |
| `x5c` |  |
| `x5t#S256` |  |


#### OAuthTokenCache







_Appears in:_
- [CrossAppAccessAuth](#crossappaccessauth)
- [OAuthClientCredentials](#oauthclientcredentials)
- [OAuthTokenExchange](#oauthtokenexchange)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `inMemory` _[OAuthInMemoryTokenCache](#oauthinmemorytokencache)_ |  |  | Optional: \{\} <br /> |


#### OAuthTokenExchange



OAuth token exchange settings for backend authentication.

_Validation:_
- ExactlyOneOf: [backendRef url]

_Appears in:_
- [BackendAuth](#backendauth)
- [ModelBackendAuth](#modelbackendauth)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `backendRef` _[BackendObjectReference](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#backendobjectreference)_ | Backend for this policy; mutually exclusive with `url`. |  | Optional: \{\} <br /> |
| `url` _[LongString](#longstring)_ | HTTP(S) endpoint for this policy; mutually exclusive with `backendRef`. `https` enables<br />backend TLS. The host is used as-is, so a Service hostname gets no Service policies or load<br />balancing. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^https?://[^/?#@]+(/[^?#]*)?$` <br />Optional: \{\} <br /> |
| `path` _string_ | Token endpoint path; defaults to "/". Must start with "/". |  | Pattern: `^/` <br />Optional: \{\} <br /> |
| `grantType` _[OAuthGrantType](#oauthgranttype)_ | RFC followed by the request. Defaults to TokenExchange (RFC 8693). |  | Optional: \{\} <br /> |
| `subjectToken` _[OAuthTokenSpec](#oauthtokenspec)_ | Subject token / assertion source and type. Defaults to Authorization Bearer, AccessToken.<br />The token type may be a built-in value or a custom absolute URI for providers<br />that support custom token exchange profiles. |  | Optional: \{\} <br /> |
| `actorToken` _[OAuthActorToken](#oauthactortoken)_ | RFC 8693 delegation actor token. TokenExchange grant only. |  | Optional: \{\} <br /> |
| `audiences` _[ShortString](#shortstring) array_ | Audiences sent to the token endpoint. |  | MaxItems: 64 <br />MaxLength: 256 <br />MinItems: 1 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `scopes` _string array_ | Scopes sent to the token endpoint. |  | MaxItems: 64 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `resources` _string array_ | Resources sent to the token endpoint. |  | MaxItems: 64 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `requestedTokenType` _[OAuthTokenType](#oauthtokentype)_ | RFC 8693 requested_token_type. Unlike subject/actor token types, only the<br />built-in values may be requested; custom URIs are not supported here. |  | Enum: [AccessToken Jwt IdToken IdJag] <br />Optional: \{\} <br /> |
| `additionalParams` _object (keys:string, values:[CELExpression](#celexpression))_ | Extra form params; values are CEL expressions over the incoming request.<br />Parameters set by the gateway itself (for example `scope`, `audience`, or `client_id`) may not be overridden. |  | MaxProperties: 64 <br />Optional: \{\} <br /> |
| `clientAuth` _[OAuthClientAuth](#oauthclientauth)_ | Client authentication for the token endpoint. When unset, none is sent. |  | Optional: \{\} <br /> |
| `location` _[AuthorizationLocation](#authorizationlocation)_ | Where the exchanged token is written to the backend request.<br />Defaults to Authorization: Bearer. |  | ExactlyOneOf: [header queryParameter cookie] <br />Optional: \{\} <br /> |
| `cache` _[OAuthTokenCache](#oauthtokencache)_ | Response cache configuration. |  | Optional: \{\} <br /> |


#### OAuthTokenSpec







_Appears in:_
- [OAuthTokenExchange](#oauthtokenexchange)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `source` _[AuthorizationExtractionLocation](#authorizationextractionlocation)_ | Where to read the token. CEL `expression` variant is permitted. |  | ExactlyOneOf: [header queryParameter cookie expression] <br />Optional: \{\} <br /> |
| `tokenType` _[OAuthTokenType](#oauthtokentype)_ | OAuth token type. Empty defaults to AccessToken. Custom absolute URI values<br />are supported for subject tokens. |  | Optional: \{\} <br /> |


#### OAuthTokenType

_Underlying type:_ _string_

OAuthTokenType is an RFC 8693 token type. The built-in values below are
translated to their URN form; any other value must be a custom absolute URI
and is passed through unchanged. It is intentionally not a closed enum so
subject/actor tokens can use provider-specific token type URIs.



_Appears in:_
- [CrossAppAccessSubjectToken](#crossappaccesssubjecttoken)
- [OAuthActorToken](#oauthactortoken)
- [OAuthTokenExchange](#oauthtokenexchange)
- [OAuthTokenSpec](#oauthtokenspec)

| Field | Description |
| --- | --- |
| `AccessToken` |  |
| `Jwt` |  |
| `IdToken` |  |
| `IdJag` |  |


#### OIDC



OIDC authenticates browser requests with the OpenID Connect authorization code flow.

Unauthenticated document navigations are redirected to the provider's login page. Browser
requests identified as non-navigation requests receive a 401 so the caller can start a
navigation. Sessions are stored in encrypted cookies, so they are shared by all replicas of a
Gateway.

Session refresh requires the provider to return a new `id_token` in each refresh response.
Concurrent refreshes are coalesced per replica; with multiple replicas, configure the provider's
refresh token reuse grace period to tolerate concurrent refreshes.



_Appears in:_
- [Traffic](#traffic)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `provider` _[OIDCProvider](#oidcprovider)_ | Identity provider that issues ID tokens. |  | Required: \{\} <br /> |
| `client` _[OIDCClient](#oidcclient)_ | OAuth2 client registered with the provider. |  | Required: \{\} <br /> |
| `redirectURI` _[LongString](#longstring)_ | Absolute callback URI handled by the gateway, for example<br />`https://app.example.com/oauth/callback`. It must be registered with the provider, and<br />requests for it must be routed to a target this policy applies to. The path must not be `/`. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^https?://[^/?#@]+/[^?#]+$` <br />Required: \{\} <br /> |
| `scopes` _[ShortString](#shortstring) array_ | Additional OAuth2 scopes to request. `openid` is always included. Add `offline_access` when<br />the provider requires it to issue a refresh token; returned refresh tokens are used<br />automatically. |  | MaxItems: 64 <br />MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `authorizationParams` _object (keys:string, values:string)_ | Additional query parameters for the authorization request, for example<br />`\{access_type: offline, prompt: consent\}` to get a refresh token from Google. Parameters the<br />gateway sets itself, such as `scope`, `state`, or `redirect_uri`, cannot be overridden. |  | MaxProperties: 16 <br />Optional: \{\} <br /> |
| `sessionTTL` _[Duration](#duration)_ | Lifetime of the browser session cookie. Defaults to 7 days.<br />The effective expiry is capped at the ID token's `exp`. |  | MaxLength: 32 <br />Pattern: `^([0-9]\{1,5\}(h\|m\|s\|ms))\{1,4\}$` <br />Type: string <br />Optional: \{\} <br /> |
| `login` _[OIDCLogin](#oidclogin)_ | Explicit login endpoint and pre-login redirect. If omitted, unauthenticated navigations<br />start the login flow directly. |  | Optional: \{\} <br /> |
| `logout` _[OIDCLogout](#oidclogout)_ | Local logout endpoint. If omitted, no logout endpoint is served. |  | Optional: \{\} <br /> |
| `credentials` _[OIDCCredentials](#oidccredentials)_ | Credentials accepted for authentication. Defaults to `Session`. |  | Optional: \{\} <br /> |


#### OIDCClient



OIDCClient is the OAuth2 client the gateway authenticates as. Set exactly one of `secretRef`
or `privateKeyJwt`.



_Appears in:_
- [OIDC](#oidc)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `id` _string_ | Client identifier. |  | MinLength: 1 <br />Required: \{\} <br /> |
| `secretRef` _[LocalSecretKeyRef](#localsecretkeyref)_ | Credential (a `Secret` by default) holding the client secret under the `clientSecret` key,<br />or `secretRef.key`. |  | Optional: \{\} <br /> |
| `privateKeyJwt` _[OAuthPrivateKeyJWT](#oauthprivatekeyjwt)_ | Authenticates to the token endpoint with an RFC 7523 `private_key_jwt` client assertion<br />instead of a client secret. With discovery, the provider must list `private_key_jwt` in<br />`token_endpoint_auth_methods_supported` when it advertises supported methods. |  | Optional: \{\} <br /> |
| `method` _[OIDCClientAuthMethod](#oidcclientauthmethod)_ | Token endpoint client authentication method when using `secretRef`. Defaults to<br />`ClientSecretBasic`. |  | Optional: \{\} <br /> |


#### OIDCClientAuthMethod

_Underlying type:_ _string_





_Appears in:_
- [OIDCClient](#oidcclient)

| Field | Description |
| --- | --- |
| `ClientSecretBasic` |  |
| `ClientSecretPost` |  |


#### OIDCCredentials

_Underlying type:_ _string_





_Appears in:_
- [OIDC](#oidc)

| Field | Description |
| --- | --- |
| `Session` | Only browser sessions established through the login flow.<br />This is the default option.<br /> |
| `SessionOrBearer` | Browser sessions, or a JWT sent as `Authorization: Bearer <token>`, letting non-browser<br />clients authenticate with a token obtained from the provider directly. Any token signed by<br />the issuer whose `aud` includes `clientId` is accepted, including access tokens. To accept<br />fewer tokens, check claims in `authorization` rules, for example<br />`!has(jwt.azp) \|\| jwt.azp == "<client-id>"`.<br /> |
| `Permissive` | Like `SessionOrBearer`, but unauthenticated non-navigation requests continue to later<br />policies with their credentials intact. Browser navigations keep the normal login behavior.<br />Warning: pair this mode with `authorization` or another enforcement point.<br /> |


#### OIDCLogin



OIDCLogin configures a browser login entry point and unauthenticated redirect destination.



_Appears in:_
- [OIDC](#oidc)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `path` _[LongString](#longstring)_ | Local endpoint that starts the login flow, for example `/auth/login`. Point your sign-in link<br />here, optionally with `?returnTo=/app` to choose the destination after login. `returnTo` must<br />be a local path and defaults to `/`. This endpoint is handled by the policy and is not<br />forwarded to the backend. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^/[^?#]*$` <br />Required: \{\} <br /> |
| `redirect` _[LongString](#longstring)_ | Local page to redirect unauthenticated browser navigations to, for example `/login`. The<br />gateway appends `returnTo` so the page can preserve it in its sign-in link to `path`.<br />Serve this page and its assets on routes this policy does not apply to.<br />Fetch requests receive a 401 with this destination in the `Location` header.<br />If omitted, unauthenticated navigations start the login flow directly. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^/[^#]*$` <br />Optional: \{\} <br /> |


#### OIDCLogout



OIDCLogout configures a local session logout endpoint.



_Appears in:_
- [OIDC](#oidc)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `path` _[LongString](#longstring)_ | Local endpoint that clears this policy's session cookies, for example `/auth/logout`.<br />Submit a POST from the redirect URI's origin; requests without a matching `Origin` header<br />are rejected. This does not log out of the provider or revoke tokens. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^/[^?#]*$` <br />Required: \{\} <br /> |
| `redirect` _[LongString](#longstring)_ | Local destination for the 303 redirect after logout, for example `/signed-out`.<br />Defaults to `login.redirect` if set, otherwise `/`. Serve the destination on a route this<br />policy does not apply to; a protected destination can immediately start another login using<br />the provider's existing session. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^/[^#]*$` <br />Optional: \{\} <br /> |


#### OIDCProvider



OIDCProvider identifies the OpenID provider. Set `authorizationEndpoint`, `tokenEndpoint`, and
`jwks` together, or omit all three to discover them from the provider's discovery document at
`<issuer>/.well-known/openid-configuration`, which is fetched and refreshed by the controller.



_Appears in:_
- [OIDC](#oidc)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `issuer` _[ShortString](#shortstring)_ | Issuer identifier. ID tokens must carry it in the `iss` claim, and a discovery document must<br />name exactly this issuer. |  | MaxLength: 256 <br />MinLength: 1 <br />Pattern: `^https?://[^?#]+$` <br />Required: \{\} <br /> |
| `authorizationEndpoint` _[LongString](#longstring)_ | Authorization endpoint used to start the browser login flow. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^https?://[^/?#@]+(/[^#]*)?$` <br />Optional: \{\} <br /> |
| `tokenEndpoint` _[LongString](#longstring)_ | Token endpoint used to exchange the authorization code and refresh sessions. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^https?://[^/?#@]+(/[^#]*)?$` <br />Optional: \{\} <br /> |
| `jwks` _[JWKS](#jwks)_ | JSON Web Key Set used to validate ID tokens. |  | ExactlyOneOf: [remote inline] <br />Optional: \{\} <br /> |


#### OTLPProtocol

_Underlying type:_ _string_





_Appears in:_
- [OtlpAccessLog](#otlpaccesslog)
- [Tracing](#tracing)

| Field | Description |
| --- | --- |
| `HTTP` |  |
| `GRPC` |  |


#### ObjectMetadata



ObjectMetadata contains labels and annotations for metadata overlays.



_Appears in:_
- [KubernetesResourceOverlay](#kubernetesresourceoverlay)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `labels` _object (keys:string, values:string)_ | Labels to add to the generated resource. |  | Optional: \{\} <br /> |
| `annotations` _object (keys:string, values:string)_ | Annotations to add to the generated resource. |  | Optional: \{\} <br /> |


#### OpenAIConfig



Settings for the [OpenAI](https://developers.openai.com/api/docs/guides/streaming-responses) LLM provider.



_Appears in:_
- [LLMProvider](#llmprovider)
- [NamedLLMProvider](#namedllmprovider)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `model` _[ShortString](#shortstring)_ | Model name override, such as `gpt-4o-mini`.<br />If unset, the model name is taken from the request. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `moderation` _[OpenAIInlineModeration](#openaiinlinemoderation)_ | Inline moderation configuration to inject into OpenAI chat completions<br />and responses requests.<br />If unset, the OpenAI inline moderation parameter is not injected. |  | Optional: \{\} <br /> |


#### OpenAIInlineModeration







_Appears in:_
- [OpenAIConfig](#openaiconfig)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `model` _[ShortString](#shortstring)_ | The moderation model to use, such as `omni-moderation-latest`.<br />Defaults to `omni-moderation-latest` if not specified. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `policy` _[OpenAIInlineModerationPolicy](#openaiinlinemoderationpolicy)_ | Policies to apply to request input and generated output. |  | Optional: \{\} <br /> |


#### OpenAIInlineModerationConfig







_Appears in:_
- [OpenAIInlineModerationPolicy](#openaiinlinemoderationpolicy)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `mode` _[OpenAIInlineModerationMode](#openaiinlinemoderationmode)_ | Mode controls whether moderation only returns scores or blocks flagged content. |  | Required: \{\} <br /> |


#### OpenAIInlineModerationMode

_Underlying type:_ _string_





_Appears in:_
- [OpenAIInlineModerationConfig](#openaiinlinemoderationconfig)

| Field | Description |
| --- | --- |
| `Score` | OpenAIInlineModerationModeScore returns moderation scores without blocking.<br /> |
| `Block` | OpenAIInlineModerationModeBlock blocks flagged content.<br /> |


#### OpenAIInlineModerationPolicy







_Appears in:_
- [OpenAIInlineModeration](#openaiinlinemoderation)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `input` _[OpenAIInlineModerationConfig](#openaiinlinemoderationconfig)_ | Policy for request input moderation. |  | Optional: \{\} <br /> |
| `output` _[OpenAIInlineModerationConfig](#openaiinlinemoderationconfig)_ | Policy for generated output moderation. |  | Optional: \{\} <br /> |


#### OpenAIModeration







_Appears in:_
- [PromptguardRequest](#promptguardrequest)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `failureMode` _[FailureMode](#failuremode)_ | On provider error: `FailClosed` (default) rejects, `FailOpen` continues. |  | Optional: \{\} <br /> |
| `model` _string_ | Moderation model to use. For example,<br />`omni-moderation`. |  | Optional: \{\} <br /> |
| `action` _[RejectAuditAction](#rejectauditaction)_ | `Reject` (default) blocks flagged content; `Audit` only records it. |  | Optional: \{\} <br /> |
| `policies` _[OpenAIModerationPolicy](#openaimoderationpolicy)_ | Policies for communicating with the provider.<br />This field is deprecated; prefer `policies` on the prompt guard entry.<br />It may not be set together with the guard-level `policies`. |  | Optional: \{\} <br /> |


#### OpenAIModerationAuth



OpenAIModerationAuth configures credentials for OpenAI Moderation requests.

_Validation:_
- ExactlyOneOf: [key secretRef]

_Appears in:_
- [OpenAIModerationPolicy](#openaimoderationpolicy)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `key` _string_ | Inline key to use as the value of the<br />`Authorization` header. This option is the least secure; usage of a<br />`Secret` is preferred. |  | MaxLength: 2048 <br />Optional: \{\} <br /> |
| `secretRef` _[LocalSecretKeyRef](#localsecretkeyref)_ | Credential source for the authorization value, defaulting to a Kubernetes<br />`Secret`. By default, the value is read from the `Authorization` key; set<br />`secretRef.key` to override it. A `Bearer ` prefix is stripped only from<br />the default `Authorization` key. |  | Optional: \{\} <br /> |
| `location` _[AuthorizationLocation](#authorizationlocation)_ | Where backend credentials are inserted. Defaults to the `Authorization`<br />header with the `Bearer ` prefix. Applies to `key` and `secretRef`. |  | ExactlyOneOf: [header queryParameter cookie] <br />Optional: \{\} <br /> |


#### OpenAIModerationPolicy



OpenAIModerationPolicy configures calls to the OpenAI Moderation API.



_Appears in:_
- [OpenAIModeration](#openaimoderation)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `tcp` _[BackendTCP](#backendtcp)_ | Settings for managing TCP connections to the backend |  | Optional: \{\} <br /> |
| `tls` _[BackendTLS](#backendtls)_ | Originates TLS to the backend. An empty object uses system trust roots and the destination<br />as SNI. |  | AtMostOneOf: [verifySubjectAltNames insecureSkipVerify] <br />Optional: \{\} <br /> |
| `http` _[BackendHTTP](#backendhttp)_ | Settings for managing HTTP requests to the backend |  | Optional: \{\} <br /> |
| `tunnel` _[BackendTunnel](#backendtunnel)_ | Settings for managing tunnel connections to the backend, like `HTTPS_PROXY` |  | ExactlyOneOf: [backendRef url] <br />Optional: \{\} <br /> |
| `auth` _[OpenAIModerationAuth](#openaimoderationauth)_ | Settings for authenticating to OpenAI. |  | ExactlyOneOf: [key secretRef] <br />Optional: \{\} <br /> |


#### OtlpAccessLog



Ships access logs to an
OpenTelemetry-compatible backend via OTLP.

_Validation:_
- ExactlyOneOf: [backendRef url]

_Appears in:_
- [AccessLog](#accesslog)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `backendRef` _[BackendObjectReference](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#backendobjectreference)_ | Backend for this policy; mutually exclusive with `url`. |  | Optional: \{\} <br /> |
| `url` _[LongString](#longstring)_ | HTTP(S) endpoint for this policy; mutually exclusive with `backendRef`. `https` enables<br />backend TLS. The host is used as-is, so a Service hostname gets no Service policies or load<br />balancing. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^https?://[^/?#@]+(/[^?#]*)?$` <br />Optional: \{\} <br /> |
| `filter` _[CELExpression](#celexpression)_ | CEL expression used to filter OTLP logs. A log<br />will only be exported if the expression evaluates to `true`.<br />If unset, the parent access log filter is used. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `attributes` _[LogTracingAttributes](#logtracingattributes)_ | Customizations to the key-value pairs exported over OTLP.<br />If unset, the parent access log attributes are used. |  | Optional: \{\} <br /> |
| `protocol` _[OTLPProtocol](#otlpprotocol)_ | OTLP protocol variant to use. Defaults to `GRPC`. |  | Optional: \{\} <br /> |
| `path` _[LongString](#longstring)_ | OTLP/HTTP path to use. This is only applicable<br />when `protocol` is `HTTP`. If unset, this defaults to `/v1/logs`. |  | MaxLength: 1024 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `retry` _[Retry](#retry)_ | Retries failed exports. Connection errors, timeouts and retryable OTLP responses are<br />retried. `codes` replaces the default retryable HTTP status codes (408, 429, 502, 503,<br />504). Each attempt gets the full request timeout. When unset, exports are retried 3 times. |  | Optional: \{\} <br /> |
| `export` _[OtlpExport](#otlpexport)_ | Batching and queueing of exports. |  | Optional: \{\} <br /> |


#### OtlpExport



Batching and queueing of OTLP exports.



_Appears in:_
- [OtlpAccessLog](#otlpaccesslog)
- [Tracing](#tracing)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `batch` _[OtlpExportBatch](#otlpexportbatch)_ | Limits that close a batch. A batch is sent when any limit is reached. |  | Optional: \{\} <br /> |
| `queue` _[OtlpExportQueue](#otlpexportqueue)_ | Limits on records buffered while waiting to be exported. Records over<br />these limits are dropped and counted in metrics. |  | Optional: \{\} <br /> |
| `concurrency` _integer_ | Maximum number of export requests in flight. Defaults to 1. |  | Maximum: 64 <br />Minimum: 1 <br />Optional: \{\} <br /> |


#### OtlpExportBatch







_Appears in:_
- [OtlpExport](#otlpexport)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `maxRecords` _integer_ | Maximum records in a batch. Defaults to 512. |  | Minimum: 1 <br />Optional: \{\} <br /> |
| `maxBytes` _[ByteSize](#bytesize)_ | Maximum encoded size of a batch. Defaults to 4Mi. A single record larger<br />than this is sent alone. |  | MaxLength: 32 <br />MinLength: 1 <br />Pattern: `^[+-]?([0-9]+(\.[0-9]*)?\|\.[0-9]+)(([KMGTPE]i)\|[numkMGTPE]\|[eE](\+?0*([0-9]\|1[0-8])\|-0*[0-9]))?$` <br />XIntOrString: \{\} <br />Optional: \{\} <br /> |
| `interval` _[Duration](#duration)_ | Maximum time a record waits before its batch is sent. Defaults to 1s for<br />access logs and 5s for traces. |  | MaxLength: 32 <br />Pattern: `^([0-9]\{1,5\}(h\|m\|s\|ms))\{1,4\}$` <br />Type: string <br />Optional: \{\} <br /> |


#### OtlpExportQueue







_Appears in:_
- [OtlpExport](#otlpexport)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `maxRecords` _integer_ | Maximum records in the queue. Defaults to 65536. |  | Minimum: 1 <br />Optional: \{\} <br /> |
| `maxBytes` _[ByteSize](#bytesize)_ | Maximum encoded size of the queue. Defaults to 64Mi. |  | MaxLength: 32 <br />MinLength: 1 <br />Pattern: `^[+-]?([0-9]+(\.[0-9]*)?\|\.[0-9]+)(([KMGTPE]i)\|[numkMGTPE]\|[eE](\+?0*([0-9]\|1[0-8])\|-0*[0-9]))?$` <br />XIntOrString: \{\} <br />Optional: \{\} <br /> |


#### PolicyAncestorStatus







_Appears in:_
- [PolicyStatus](#policystatus)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `ancestorRef` _[ParentReference](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#parentreference)_ | The ancestor resource that this status entry describes. |  | Required: \{\} <br /> |
| `controllerName` _string_ | The controller that wrote this status entry.<br />Example: `example.net/gateway-controller`. |  | Required: \{\} <br /> |
| `conditions` _[Condition](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.31/#condition-v1-meta) array_ | Conditions for this policy's effect on the specified ancestor. |  | MaxItems: 8 <br />MinItems: 1 <br />Optional: \{\} <br /> |


#### PolicyBackendEndpoint



PolicyBackendEndpoint identifies a backend used by policy features.



_Appears in:_
- [BackendTunnel](#backendtunnel)
- [CalloutModelRouting](#calloutmodelrouting)
- [CrossAppAccessEndpoint](#crossappaccessendpoint)
- [ExtAuth](#extauth)
- [ExtAuthOrConditional](#extauthorconditional)
- [ExtProc](#extproc)
- [ExtProcOrConditional](#extprocorconditional)
- [GlobalRateLimit](#globalratelimit)
- [MCPGuardrailsRemote](#mcpguardrailsremote)
- [OAuthClientCredentials](#oauthclientcredentials)
- [OAuthTokenExchange](#oauthtokenexchange)
- [OtlpAccessLog](#otlpaccesslog)
- [RemoteJWKS](#remotejwks)
- [Tracing](#tracing)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `backendRef` _[BackendObjectReference](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#backendobjectreference)_ | Backend for this policy; mutually exclusive with `url`. |  | Optional: \{\} <br /> |
| `url` _[LongString](#longstring)_ | HTTP(S) endpoint for this policy; mutually exclusive with `backendRef`. `https` enables<br />backend TLS. The host is used as-is, so a Service hostname gets no Service policies or load<br />balancing. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^https?://[^/?#@]+(/[^?#]*)?$` <br />Optional: \{\} <br /> |






#### PolicyInheritance

_Underlying type:_ _string_

How a traffic policy affects policy inheritance across attachment
specificity levels.



_Appears in:_
- [PolicyStrategy](#policystrategy)

| Field | Description |
| --- | --- |
| `Default` | PolicyInheritanceDefault allows the normal traffic policy merge order, where more-specific<br />policies may override fields from less-specific policies.<br /> |
| `Override` | PolicyInheritanceOverride locks the traffic policy types configured at this attachment.<br /> |


#### PolicyPhase

_Underlying type:_ _string_





_Appears in:_
- [Traffic](#traffic)

| Field | Description |
| --- | --- |
| `PreRouting` |  |
| `PostRouting` |  |




#### PolicyStrategy







_Appears in:_
- [AgentgatewayPolicySpec](#agentgatewaypolicyspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `inheritance` _[PolicyInheritance](#policyinheritance)_ | Traffic policies only. With `Default` (or unset), more-specific attachments can override<br />these settings. With `Override`, they cannot override the policy types set here, but can<br />still add other types. |  | Optional: \{\} <br /> |


#### PrefixMode

_Underlying type:_ _string_





_Appears in:_
- [MCPBackend](#mcpbackend)

| Field | Description |
| --- | --- |
| `Conditional` | Conditional prefixes tool and prompt names only when there are multiple targets.<br /> |
| `Always` | Always prefixes tool and prompt names, even with a single target.<br /> |
| `Never` | Never prefixes tool and prompt names; calls are routed by target lookup.<br />Names must be unique across targets.<br /> |


#### PriorityGroup







_Appears in:_
- [AIBackend](#aibackend)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `providers` _[NamedLLMProvider](#namedllmprovider) array_ | LLM providers within this group. Each provider is treated equally in terms of priority,<br />with automatic weighting based on health. |  | MaxItems: 16 <br />MinItems: 1 <br />Required: \{\} <br /> |


#### ProcessingOptions



External processor request and response phase settings.



_Appears in:_
- [ExtProc](#extproc)
- [ExtProcOrConditional](#extprocorconditional)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `requestBodyMode` _[BodySendMode](#bodysendmode)_ | How request bodies are sent to the external processor.<br />Defaults to `FullDuplexStreamed`. |  | Optional: \{\} <br /> |
| `responseBodyMode` _[BodySendMode](#bodysendmode)_ | How response bodies are sent to the external processor.<br />Defaults to `FullDuplexStreamed`. |  | Optional: \{\} <br /> |
| `requestHeaderMode` _[HeaderSendMode](#headersendmode)_ | Whether request headers are sent to the external processor.<br />Defaults to `Send`. |  | Optional: \{\} <br /> |
| `responseHeaderMode` _[HeaderSendMode](#headersendmode)_ | Whether response headers are sent to the external processor.<br />Defaults to `Send`. |  | Optional: \{\} <br /> |
| `requestTrailerMode` _[TrailerSendMode](#trailersendmode)_ | Whether request trailers are sent to the external processor.<br />Defaults to `Send`. |  | Optional: \{\} <br /> |
| `responseTrailerMode` _[TrailerSendMode](#trailersendmode)_ | Whether response trailers are sent to the external processor.<br />Defaults to `Send`. |  | Optional: \{\} <br /> |
| `allowModeOverride` _boolean_ | Allows ext_proc `mode_override` values from matching header responses to update<br />subsequent request/response processing phases for this exchange. Defaults to `false`. |  | Optional: \{\} <br /> |


#### PromptCachingConfig



Automatic prompt caching for supported LLM providers.
Currently only AWS Bedrock supports this feature (Claude 3+ and Nova models).

When enabled, the gateway automatically inserts cache points at strategic locations
to reduce API costs. Bedrock charges lower rates for cached tokens (90% discount).

Example:

	promptCaching:
	  cacheSystem: true
	  cacheMessages: true
	  cacheTools: false

Cost savings example:
- Without caching: 10,000 tokens × $3/MTok = $0.03
- With caching (90% cached): 1,000 × $3/MTok + 9,000 × $0.30/MTok = $0.0057 (81% savings)



_Appears in:_
- [BackendAI](#backendai)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `cacheSystem` _boolean_ | Enables caching for system prompts. Defaults to true.<br />Inserts a cache point after all system messages. |  | Optional: \{\} <br /> |
| `cacheMessages` _boolean_ | Enables caching for conversation messages. Defaults to true.<br />Caches all messages in the conversation for cost savings. |  | Optional: \{\} <br /> |
| `cacheTools` _boolean_ | Enables caching for tool definitions. Defaults to false.<br />Inserts a cache point after all tool specifications.<br />Ignored for Bedrock Nova models, which do not support caching tools. |  | Optional: \{\} <br /> |
| `minTokens` _integer_ | Minimum estimated token count<br />before caching is enabled. Uses rough heuristic (word count × 1.3) to estimate tokens.<br />Applies to system prompt caching. Defaults to 1024; most models require at least<br />1,024 tokens for caching to be effective. |  | Minimum: 0 <br />Optional: \{\} <br /> |
| `cacheMessageOffset` _integer_ | Shifts the message cache point further back in the<br />conversation. 0 (default) places it at the second-to-last message.<br />Higher values move it N additional messages towards the start, clamped<br />to bounds. |  | Minimum: 0 <br />Optional: \{\} <br /> |


#### PromptGuardAuth



PromptGuardAuth configures credentials for prompt guard provider requests.
Which methods are supported depends on the guard:
  - `openAIModeration`: `key` or `secretRef`.
  - `bedrockGuardrails`: `key`, `secretRef`, or `aws`.
  - `googleModelArmor`: `gcp`.
  - `azureContentSafety`: `key`, `secretRef`, or `azure`. When unset, implicit
    Azure authentication is used.

_Validation:_
- ExactlyOneOf: [key secretRef aws gcp azure]

_Appears in:_
- [PromptGuardPolicy](#promptguardpolicy)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `key` _string_ | Inline key. This option is the least secure; usage of a `Secret` is<br />preferred. |  | MaxLength: 2048 <br />Optional: \{\} <br /> |
| `secretRef` _[LocalSecretKeyRef](#localsecretkeyref)_ | Credential source for the key, defaulting to a Kubernetes `Secret`. By<br />default, the value is read from the `Authorization` key; set<br />`secretRef.key` to override it. A `Bearer ` prefix is stripped only from<br />the default `Authorization` key. |  | Optional: \{\} <br /> |
| `location` _[AuthorizationLocation](#authorizationlocation)_ | Where keys are inserted. Defaults to the `Authorization` header with the<br />`Bearer ` prefix, or the `Ocp-Apim-Subscription-Key` header for<br />`azureContentSafety`. Applies to `key` and `secretRef`. |  | ExactlyOneOf: [header queryParameter cookie] <br />Optional: \{\} <br /> |
| `aws` _[AwsAuth](#awsauth)_ | AWS authentication method. Use `aws: \{\}` for default AWS SDK credential<br />discovery. |  | Optional: \{\} <br /> |
| `gcp` _[GcpAuth](#gcpauth)_ | Google authentication method. Use `gcp: \{\}` for default Google<br />credential discovery. |  | Optional: \{\} <br /> |
| `azure` _[AzureAuth](#azureauth)_ | Azure authentication method. Use `azure: \{\}` for implicit Azure<br />credential discovery. |  | AtMostOneOf: [secretRef managedIdentity workloadIdentity] <br />Optional: \{\} <br /> |


#### PromptGuardPolicy



PromptGuardPolicy configures calls to a prompt guard provider.



_Appears in:_
- [PromptguardRequest](#promptguardrequest)
- [PromptguardResponse](#promptguardresponse)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `tcp` _[BackendTCP](#backendtcp)_ | Settings for managing TCP connections to the backend |  | Optional: \{\} <br /> |
| `tls` _[BackendTLS](#backendtls)_ | Originates TLS to the backend. An empty object uses system trust roots and the destination<br />as SNI. |  | AtMostOneOf: [verifySubjectAltNames insecureSkipVerify] <br />Optional: \{\} <br /> |
| `http` _[BackendHTTP](#backendhttp)_ | Settings for managing HTTP requests to the backend |  | Optional: \{\} <br /> |
| `tunnel` _[BackendTunnel](#backendtunnel)_ | Settings for managing tunnel connections to the backend, like `HTTPS_PROXY` |  | ExactlyOneOf: [backendRef url] <br />Optional: \{\} <br /> |
| `auth` _[PromptGuardAuth](#promptguardauth)_ | Settings for authenticating to the prompt guard provider. |  | ExactlyOneOf: [key secretRef aws gcp azure] <br />Optional: \{\} <br /> |
| `retry` _[Retry](#retry)_ | Retry calls to the prompt guard provider. Each attempt has its own request<br />timeout (`http.requestTimeout`), so a provider that keeps timing out can take<br />`(attempts + 1) × timeout` plus backoffs. Retries multiply with route retries. |  | Optional: \{\} <br /> |


#### PromptGuardStreamingMode

_Underlying type:_ _string_

Streaming prompt guard mode.



_Appears in:_
- [AIPromptGuard](#aipromptguard)

| Field | Description |
| --- | --- |
| `Enabled` | Enable prompt guards for streaming responses and realtime websocket messages.<br />A guard can reject a streamed response, but `Mask` actions are not applied to<br />streamed content.<br /> |


#### PromptguardRequest



Prompt guards to apply to requests sent by the client.

_Validation:_
- ExactlyOneOf: [regex webhook openAIModeration bedrockGuardrails googleModelArmor azureContentSafety]

_Appears in:_
- [AIPromptGuard](#aipromptguard)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `response` _[CustomResponse](#customresponse)_ | Custom response message to return to the client. If not specified, defaults to<br />`The request was rejected due to inappropriate content`. |  | Optional: \{\} <br /> |
| `scope` _[ContentScope](#contentscope) array_ | Which parts of the request this guard inspects. When unset, defaults to<br />`SystemPrompt`, `Messages`, and `ToolOutput`. Tool call inputs are not<br />inspected unless `ToolInput` is listed explicitly. Webhook guards do not<br />support scope and always inspect `SystemPrompt` and `Messages`.<br />In APIs that send tool arguments as opaque JSON, such as Completions, the<br />arguments are masked as a single string, meaning a prompt guard has the<br />potential to rewrite the arguments into invalid JSON. |  | MaxItems: 4 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `regex` _[Regex](#regex)_ | Regular expression (regex) matching for prompt guards and data masking. |  | Optional: \{\} <br /> |
| `webhook` _[Webhook](#webhook)_ | Webhook that receives requests for prompt guarding. |  | Optional: \{\} <br /> |
| `openAIModeration` _[OpenAIModeration](#openaimoderation)_ | Passes prompt data through the OpenAI Moderations<br />endpoint.<br />See https://developers.openai.com/api/reference/resources/moderations for more information. |  | Optional: \{\} <br /> |
| `bedrockGuardrails` _[BedrockGuardrails](#bedrockguardrails)_ | AWS Bedrock Guardrails settings for prompt<br />guarding. |  | Optional: \{\} <br /> |
| `googleModelArmor` _[GoogleModelArmor](#googlemodelarmor)_ | Google Model Armor settings for prompt guarding. |  | Optional: \{\} <br /> |
| `azureContentSafety` _[AzureContentSafety](#azurecontentsafety)_ | Azure AI Content Safety settings for prompt guarding. |  | Optional: \{\} <br /> |
| `policies` _[PromptGuardPolicy](#promptguardpolicy)_ | Policies for communicating with the prompt guard provider. Not supported<br />for `regex` guards. |  | Optional: \{\} <br /> |


#### PromptguardResponse



Prompt guards to apply to responses returned by the LLM provider.

_Validation:_
- ExactlyOneOf: [regex webhook bedrockGuardrails googleModelArmor azureContentSafety]

_Appears in:_
- [AIPromptGuard](#aipromptguard)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `response` _[CustomResponse](#customresponse)_ | Custom response message to return to the client. If not specified, defaults to<br />`The response was rejected due to inappropriate content`. |  | Optional: \{\} <br /> |
| `scope` _[ContentScope](#contentscope) array_ | Which parts of the response this guard inspects. When unset, defaults to<br />`Messages`. Tool calls generated by the model are not inspected unless<br />`ToolInput` is listed explicitly; `ToolOutput` covers results of<br />serverside tools.<br />In APIs that send tool arguments as opaque JSON, such as Completions, the<br />arguments are masked as a single string, meaning a prompt guard has the<br />potential to rewrite the arguments into invalid JSON. |  | MaxItems: 4 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `regex` _[Regex](#regex)_ | Regular expression (regex) matching for prompt guards and data masking. |  | Optional: \{\} <br /> |
| `webhook` _[Webhook](#webhook)_ | Webhook that receives responses for prompt guarding. |  | Optional: \{\} <br /> |
| `bedrockGuardrails` _[BedrockGuardrails](#bedrockguardrails)_ | AWS Bedrock Guardrails settings for prompt<br />guarding. |  | Optional: \{\} <br /> |
| `googleModelArmor` _[GoogleModelArmor](#googlemodelarmor)_ | Google Model Armor settings for prompt guarding. |  | Optional: \{\} <br /> |
| `azureContentSafety` _[AzureContentSafety](#azurecontentsafety)_ | Azure AI Content Safety settings for response guarding. Only<br />`analyzeText` is supported for responses. |  | Optional: \{\} <br /> |
| `policies` _[PromptGuardPolicy](#promptguardpolicy)_ | Policies for communicating with the prompt guard provider. Not supported<br />for `regex` guards. |  | Optional: \{\} <br /> |


#### ProviderFormat

_Underlying type:_ _string_

Provider-native LLM API format.



_Appears in:_
- [ProviderFormatConfig](#providerformatconfig)

| Field | Description |
| --- | --- |
| `Completions` | ProviderFormatCompletions is the OpenAI-compatible chat completions API.<br /> |
| `Messages` | ProviderFormatMessages is the Anthropic-compatible messages API.<br /> |
| `Responses` | ProviderFormatResponses is the OpenAI responses API.<br /> |
| `Embeddings` | ProviderFormatEmbeddings is the OpenAI-compatible embeddings API.<br /> |
| `AnthropicTokenCount` | ProviderFormatAnthropicTokenCount is the Anthropic token-count API.<br /> |
| `Realtime` | ProviderFormatRealtime is the OpenAI-compatible realtime API.<br /> |
| `Rerank` | ProviderFormatRerank is the Cohere-compatible rerank API.<br /> |
| `Decisions` | ProviderFormatDecisions is the OpenAI decisions API.<br /> |
| `SystemOne` | ProviderFormatSystemOne is the TypeSafe SystemOne API.<br /> |
| `Transcription` | ProviderFormatTranscription is the OpenAI-compatible audio transcriptions API.<br /> |
| `Speech` | ProviderFormatSpeech is the Speech API.<br /> |
| `AudioTranslation` | ProviderFormatAudioTranslation is the Audio translation API.<br /> |
| `ImageGeneration` | ProviderFormatImageGeneration is the Image generation API.<br /> |
| `ImageEdit` | ProviderFormatImageEdit is the Image edit API.<br /> |
| `ImageVariation` | ProviderFormatImageVariation is the Image variation API.<br /> |
| `OCR` | ProviderFormatOCR is the OCR API.<br /> |


#### ProviderFormatConfig



Provider-native LLM API format settings.



_Appears in:_
- [CustomProvider](#customprovider)
- [CustomProviderSettings](#customprovidersettings)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `type` _[ProviderFormat](#providerformat)_ | Provider-native API format. |  | Required: \{\} <br /> |
| `path` _[LongString](#longstring)_ | Default upstream path override for this format.<br />If unset, agentgateway uses the default path for the format. |  | MaxLength: 1024 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### ProxyProtocolMode

_Underlying type:_ _string_





_Appears in:_
- [FrontendProxyProtocol](#frontendproxyprotocol)

| Field | Description |
| --- | --- |
| `Strict` | A valid PROXY header must be present. This is the default option.<br /> |
| `Optional` | Accept either a PROXY header or plain downstream traffic.<br /> |


#### ProxyProtocolVersion

_Underlying type:_ _string_





_Appears in:_
- [FrontendProxyProtocol](#frontendproxyprotocol)

| Field | Description |
| --- | --- |
| `V1` |  |
| `V2` |  |
| `All` |  |


#### RateLimitDescriptor







_Appears in:_
- [GlobalRateLimit](#globalratelimit)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `entries` _[RateLimitDescriptorEntry](#ratelimitdescriptorentry) array_ | Individual components that make up this descriptor. |  | MaxItems: 16 <br />MinItems: 1 <br />Required: \{\} <br /> |
| `unit` _[RateLimitUnit](#ratelimitunit)_ | Cost unit. If unspecified,<br />`Requests` is used. |  | Optional: \{\} <br /> |
| `cost` _[CELExpression](#celexpression)_ | CEL expression for the request's cost. Defaults to 1 for `Requests` and the total token count<br />for `Tokens`. `Tokens` costs are evaluated after the request completes; `response` is<br />unavailable for streaming requests. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `limitOverride` _[CELExpression](#celexpression)_ | Common Expression Language (`CEL`) expression that returns a dynamic<br />limit override for this descriptor. The expression must evaluate to an<br />object containing `unit` and `requestsPerUnit`, for example<br />`\{"unit":"minute","requestsPerUnit":5\}`.<br />See https://agentgateway.dev/docs/standalone/main/reference/cel/ for more info. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### RateLimitDescriptorEntry



Entry in a rate limit descriptor.



_Appears in:_
- [RateLimitDescriptor](#ratelimitdescriptor)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `name` _[TinyString](#tinystring)_ | Name of the descriptor. |  | MaxLength: 64 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `expression` _[CELExpression](#celexpression)_ | Common Expression Language (`CEL`) expression that<br />defines the value for the descriptor.<br />For example, to rate limit based on the Client IP: `source.address`.<br />See https://agentgateway.dev/docs/standalone/main/reference/cel/ for more info. |  | MaxLength: 16384 <br />MinLength: 1 <br />Required: \{\} <br /> |


#### RateLimitUnit

_Underlying type:_ _string_





_Appears in:_
- [RateLimitDescriptor](#ratelimitdescriptor)

| Field | Description |
| --- | --- |
| `Tokens` |  |
| `Requests` |  |


#### RateLimits







_Appears in:_
- [RateLimitsConditional](#ratelimitsconditional)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `local` _[LocalRateLimit](#localratelimit) array_ | Local rate limiting policy. |  | ExactlyOneOf: [requests tokens] <br />MaxItems: 16 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `global` _[GlobalRateLimit](#globalratelimit)_ | Global rate limiting policy using an external service. |  | ExactlyOneOf: [backendRef url] <br />Optional: \{\} <br /> |
| `concurrency` _[ConcurrencyLimit](#concurrencylimit) array_ | Limits on in-flight requests, counted per key on each proxy instance.<br />Every rule must admit the request. |  | MaxItems: 16 <br />MinItems: 1 <br />Optional: \{\} <br /> |


#### RateLimitsConditional







_Appears in:_
- [RateLimitsOrConditional](#ratelimitsorconditional)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `condition` _[CELExpression](#celexpression)_ | CEL expression that must evaluate to true for this policy to execute. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `policy` _[RateLimits](#ratelimits)_ | Policy to apply when the condition matches. |  | Required: \{\} <br /> |


#### RateLimitsOrConditional







_Appears in:_
- [Traffic](#traffic)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `local` _[LocalRateLimit](#localratelimit) array_ | Local rate limiting policy. |  | ExactlyOneOf: [requests tokens] <br />MaxItems: 16 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `global` _[GlobalRateLimit](#globalratelimit)_ | Global rate limiting policy using an external service. |  | ExactlyOneOf: [backendRef url] <br />Optional: \{\} <br /> |
| `concurrency` _[ConcurrencyLimit](#concurrencylimit) array_ | Limits on in-flight requests, counted per key on each proxy instance.<br />Every rule must admit the request. |  | MaxItems: 16 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `conditional` _[RateLimitsConditional](#ratelimitsconditional) array_ | Conditional policy execution. Set this or the top-level rateLimit fields.<br />The first matching policy will be executed.<br />A single policy may be provided without a condition set; if so, it must be the last policy and will be the fallback<br />in case no conditions are met. |  | MaxItems: 16 <br />MinItems: 1 <br />Optional: \{\} <br /> |


#### Regex



Regular expression matching for prompt guards and data masking.



_Appears in:_
- [PromptguardRequest](#promptguardrequest)
- [PromptguardResponse](#promptguardresponse)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `matches` _[LongString](#longstring) array_ | Regex patterns to match against the request or response.<br />Matches and built-ins are additive. |  | MaxLength: 1024 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `builtins` _[BuiltIn](#builtin) array_ | Built-in regex patterns to match against the request or response.<br />Matches and built-ins are additive. |  | Optional: \{\} <br /> |
| `action` _[Action](#action)_ | On a match, `Mask` (default) redacts, `Reject` blocks, and `Audit` records the match and<br />passes the content through. Masking is skipped for streamed responses. |  | Optional: \{\} <br /> |


#### RejectAuditAction

_Underlying type:_ _string_

Action for guards that cannot mask (only reject or observe). `Reject` (the
default) enforces the guard's native verdict; `Audit` invokes the guard and
records what it would have done without enforcing.



_Appears in:_
- [AzureContentSafety](#azurecontentsafety)
- [BedrockGuardrails](#bedrockguardrails)
- [GoogleModelArmor](#googlemodelarmor)
- [OpenAIModeration](#openaimoderation)
- [Webhook](#webhook)

| Field | Description |
| --- | --- |
| `Reject` | RejectAuditReject enforces the guard's verdict (the default).<br /> |
| `Audit` | RejectAuditAudit records the would-be action without blocking or masking.<br /> |


#### RemoteJWKS





_Validation:_
- ExactlyOneOf: [backendRef url]

_Appears in:_
- [JWKS](#jwks)
- [MCPAuthentication](#mcpauthentication)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `jwksPath` _[LongString](#longstring)_ | Path to the IdP `jwks` endpoint, relative to the root, commonly<br />`".well-known/jwks.json"`. |  | MaxLength: 1024 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `cacheDuration` _[Duration](#duration)_ | How long a fetched `jwks` document is used before it is re-fetched from the IdP.<br />Defaults to `5m`. |  | MaxLength: 32 <br />Pattern: `^([0-9]\{1,5\}(h\|m\|s\|ms))\{1,4\}$` <br />Type: string <br />Optional: \{\} <br /> |
| `backendRef` _[BackendObjectReference](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#backendobjectreference)_ | Backend for this policy; mutually exclusive with `url`. |  | Optional: \{\} <br /> |
| `url` _[LongString](#longstring)_ | HTTP(S) endpoint for this policy; mutually exclusive with `backendRef`. `https` enables<br />backend TLS. The host is used as-is, so a Service hostname gets no Service policies or load<br />balancing. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^https?://[^/?#@]+(/[^?#]*)?$` <br />Optional: \{\} <br /> |


#### RequestDecompression







_Appears in:_
- [CompressionRequest](#compressionrequest)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `algorithms` _[CompressionAlgorithm](#compressionalgorithm) array_ | Algorithms decoded from request bodies. Bodies using any other (or more than one) encoding<br />are forwarded untouched.<br />If unset, defaults to Gzip. |  | MaxItems: 4 <br />MinItems: 1 <br />Optional: \{\} <br /> |


#### ResourceAdd







_Appears in:_
- [Tracing](#tracing)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `name` _[ShortString](#shortstring)_ |  |  | MaxLength: 256 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `expression` _[CELExpression](#celexpression)_ |  |  | MaxLength: 16384 <br />MinLength: 1 <br />Required: \{\} <br /> |


#### ResponseCompression







_Appears in:_
- [CompressionResponse](#compressionresponse)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `algorithms` _[CompressionAlgorithm](#compressionalgorithm) array_ | Algorithms that may be negotiated with the client's Accept-Encoding header.<br />When the client accepts several equally, the first listed wins.<br />If unset, defaults to Gzip. |  | MaxItems: 4 <br />MinItems: 1 <br />Optional: \{\} <br /> |


#### Retry



Retry policy.



_Appears in:_
- [OtlpAccessLog](#otlpaccesslog)
- [PromptGuardPolicy](#promptguardpolicy)
- [Tracing](#tracing)
- [Traffic](#traffic)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `precondition` _[CELExpression](#celexpression)_ | CEL expression evaluated before the first attempt; `false` disables retries, for example<br />`request.method == "GET"`. Use it to skip buffering the request body for non-retriable<br />requests. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `condition` _[CELExpression](#celexpression)_ | `condition` is a CEL expression evaluated against each response to decide<br />whether to retry. A response is retried when its status code is in `codes` or<br />this expression evaluates to `true`. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### RouteType

_Underlying type:_ _string_

How the AI gateway should process incoming requests
based on the URL path and the API format expected.



_Appears in:_
- [BackendAI](#backendai)

| Field | Description |
| --- | --- |
| `Completions` | RouteTypeCompletions processes OpenAI `/v1/chat/completions` format requests.<br /> |
| `Messages` | RouteTypeMessages processes Anthropic `/v1/messages` format requests.<br /> |
| `Models` | RouteTypeModels handles the `/v1/models` endpoint.<br /> |
| `Passthrough` | RouteTypePassthrough sends requests upstream as-is without LLM processing.<br /> |
| `Detect` | RouteTypeDetect sends requests as-is but attempts to extract<br />request/response metadata for telemetry and rate limiting.<br /> |
| `Responses` | RouteTypeResponses processes OpenAI `/v1/responses` format requests.<br /> |
| `AnthropicTokenCount` | RouteTypeAnthropicTokenCount processes Anthropic<br />`/v1/messages/count_tokens` format requests.<br /> |
| `Embeddings` | RouteTypeEmbeddings processes OpenAI `/v1/embeddings` format requests.<br /> |
| `Realtime` | RouteTypeRealtime processes OpenAI `/v1/realtime` requests.<br /> |
| `Rerank` | RouteTypeRerank processes Cohere `/v2/rerank` format requests.<br /> |
| `GenerateContent` | RouteTypeGenerateContent processes Gemini `models/\{model\}:generateContent`<br />and `models/\{model\}:streamGenerateContent` format requests.<br /> |
| `GeminiCountTokens` | RouteTypeGeminiCountTokens processes Gemini `models/\{model\}:countTokens`<br />format requests.<br /> |
| `Decisions` | RouteTypeDecisions processes OpenAI `/v1/decisions` format requests.<br /> |
| `SystemOne` | RouteTypeSystemOne processes TypeSafe `/v1/systemone` format requests.<br /> |




#### SecretSelector







_Appears in:_
- [APIKeyAuthentication](#apikeyauthentication)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `matchLabels` _object (keys:string, values:string)_ | Labels that must be present on each selected Secret. |  | Required: \{\} <br /> |


#### SessionAffinity



Configures best-effort session affinity using an existing request attribute.



_Appears in:_
- [BackendFull](#backendfull)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `source` _[CELExpression](#celexpression)_ | CEL expression evaluated against request state. It must return a string or bytes value.<br />For example, `request.headers["x-session-id"]` or `string(source.address)`. |  | MaxLength: 16384 <br />MinLength: 1 <br />Required: \{\} <br /> |


#### SessionRouting

_Underlying type:_ _string_





_Appears in:_
- [MCPBackend](#mcpbackend)

| Field | Description |
| --- | --- |
| `Stateful` | `Stateful` mode creates an MCP session (via `mcp-session-id`) and<br />internally<br />ensures requests for that session are routed to a consistent backend replica.<br /> |
| `Stateless` |  |




#### ShutdownSpec







_Appears in:_
- [AgentgatewayParametersConfigs](#agentgatewayparametersconfigs)
- [AgentgatewayParametersSpec](#agentgatewayparametersspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `min` _integer_ | Minimum time (in seconds) to wait before allowing Agentgateway to<br />terminate. Refer to the `CONNECTION_MIN_TERMINATION_DEADLINE`<br />environment variable for details. |  | Maximum: 3.1536e+07 <br />Minimum: 0 <br />Required: \{\} <br /> |
| `max` _integer_ | Maximum time (in seconds) to wait before allowing Agentgateway to<br />terminate. Refer to the `TERMINATION_GRACE_PERIOD_SECONDS`<br />environment variable for details. |  | Maximum: 3.1536e+07 <br />Minimum: 0 <br />Required: \{\} <br /> |


#### SpiffeCSISource



SpiffeCSISource sources the SPIFFE Workload API socket from a CSI driver (the SPIFFE CSI driver).



_Appears in:_
- [SpiffeWorkloadAPISource](#spiffeworkloadapisource)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `driver` _string_ | CSI driver name. Defaults to `csi.spiffe.io`. |  | Optional: \{\} <br /> |


#### SpiffeHostPathSource



SpiffeHostPathSource sources the SPIFFE Workload API socket from a directory on the host node.

Note: this mounts an arbitrary host directory (read-only) into the gateway pod, so anyone
who can set it can read that directory's contents. Prefer the CSI source, and consider
restricting hostPath to GatewayClass-level AgentgatewayParameters managed by cluster admins.



_Appears in:_
- [SpiffeWorkloadAPISource](#spiffeworkloadapisource)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `path` _string_ | Host directory containing the SPIFFE Workload API socket, e.g. `/run/spire/agent-sockets`. |  | MinLength: 1 <br />Required: \{\} <br /> |


#### SpiffeSpec



SpiffeSpec configures gateway-wide SPIFFE Workload API integration: where the Workload API
socket comes from (mounted into the pod by the controller) and how long to wait for
the initial connection.



_Appears in:_
- [AgentgatewayParametersConfigs](#agentgatewayparametersconfigs)
- [AgentgatewayParametersSpec](#agentgatewayparametersspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `enabled` _boolean_ | Explicitly turns SPIFFE integration on or off for this gateway. When unset, the presence<br />of the spiffe block opts in. Set to false on a Gateway-level AgentgatewayParameters to opt<br />a gateway out of SPIFFE enabled at the GatewayClass level. |  | Optional: \{\} <br /> |
| `source` _[SpiffeWorkloadAPISource](#spiffeworkloadapisource)_ | Volume source for the SPIFFE Workload API socket. When omitted (i.e. `spiffe: \{\}`),<br />the socket is sourced from the SPIFFE CSI driver with default settings. |  | AtMostOneOf: [csi hostPath] <br />Optional: \{\} <br /> |


#### SpiffeWorkloadAPISource



SpiffeWorkloadAPISource describes how the SPIFFE Workload API socket is mounted into the
gateway pod. At most one of `csi` or `hostPath` may be set; when neither is set, the SPIFFE
CSI driver is used. `mountPath` and `socketName` describe the container-side location of the
socket and apply regardless of the source kind.

_Validation:_
- AtMostOneOf: [csi hostPath]

_Appears in:_
- [SpiffeSpec](#spiffespec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `csi` _[SpiffeCSISource](#spiffecsisource)_ | Source the Workload API socket from the SPIFFE CSI driver (the default). |  | Optional: \{\} <br /> |
| `hostPath` _[SpiffeHostPathSource](#spiffehostpathsource)_ | Source the Workload API socket from a host directory. |  | Optional: \{\} <br /> |
| `mountPath` _string_ | Mount path inside the container for the Workload API socket directory.<br />Must be an absolute path. Defaults to `/spiffe-workload-api`. |  | Pattern: `^/` <br />Optional: \{\} <br /> |
| `socketName` _string_ | Socket filename within the mount directory. Defaults to `spire-agent.sock`. |  | Optional: \{\} <br /> |


#### StaticBackend



Static backend endpoint, either TCP (`host` and `port`) or Unix Domain Socket.



_Appears in:_
- [AgentgatewayBackendSpec](#agentgatewaybackendspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `host` _[ShortString](#shortstring)_ | Host to connect to for TCP backends. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `port` _integer_ | Port to connect to for TCP backends. |  | Maximum: 65535 <br />Minimum: 1 <br />Optional: \{\} <br /> |
| `unixPath` _string_ | Filesystem path to a Unix Domain Socket. The gateway pod<br />must share a volume with the target (e.g., via emptyDir sidecar pattern).<br />Mutually exclusive with host/port. |  | MinLength: 1 <br />Optional: \{\} <br /> |


#### TLSVersion

_Underlying type:_ _string_





_Appears in:_
- [FrontendTLS](#frontendtls)

| Field | Description |
| --- | --- |
| `1.2` | agentgateway currently only supports `TLS 1.2` and `TLS 1.3`.<br /> |
| `1.3` |  |


#### Timeouts







_Appears in:_
- [Traffic](#traffic)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `request` _[Duration](#duration)_ | Maximum time allowed from the start of downstream request processing until response headers<br />are received. The response body is not included; use `responseIdle` to bound gaps between body frames. |  | MaxLength: 32 <br />Pattern: `^([0-9]\{1,5\}(h\|m\|s\|ms))\{1,4\}$` <br />Type: string <br />Optional: \{\} <br /> |
| `responseIdle` _[Duration](#duration)_ | Maximum wait for the next frame of the upstream response body. Complements `request`, which<br />stops at response headers. Does not apply to protocol upgrades such as WebSocket or CONNECT. |  | MaxLength: 32 <br />Pattern: `^([0-9]\{1,5\}(h\|m\|s\|ms))\{1,4\}$` <br />Type: string <br />Optional: \{\} <br /> |




#### Tracing





_Validation:_
- ExactlyOneOf: [backendRef url]

_Appears in:_
- [Frontend](#frontend)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `backendRef` _[BackendObjectReference](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#backendobjectreference)_ | Backend for this policy; mutually exclusive with `url`. |  | Optional: \{\} <br /> |
| `url` _[LongString](#longstring)_ | HTTP(S) endpoint for this policy; mutually exclusive with `backendRef`. `https` enables<br />backend TLS. The host is used as-is, so a Service hostname gets no Service policies or load<br />balancing. |  | MaxLength: 1024 <br />MinLength: 1 <br />Pattern: `^https?://[^/?#@]+(/[^?#]*)?$` <br />Optional: \{\} <br /> |
| `protocol` _[OTLPProtocol](#otlpprotocol)_ | OTLP protocol variant to use. Defaults to `GRPC`. |  | Optional: \{\} <br /> |
| `path` _[LongString](#longstring)_ | OTLP path to use. This is only applicable when<br />`protocol` is `HTTP`. If unset, this defaults to `/v1/traces`. |  | MaxLength: 1024 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `attributes` _[LogTracingAttributes](#logtracingattributes)_ | Customizations to the key-value pairs that are<br />included in the trace. |  | Optional: \{\} <br /> |
| `resources` _[ResourceAdd](#resourceadd) array_ | Entity producing telemetry and resources<br />resources to be included in the trace. |  | Optional: \{\} <br /> |
| `randomSampling` _[CELExpression](#celexpression)_ | Expression that determines the amount of random<br />sampling. Random sampling will initiate a new trace span if the incoming<br />request does not have a trace initiated already. This should evaluate to<br />a float between `0.0` and `1.0`, or a boolean (`true` or `false`). If<br />unspecified, random sampling is disabled. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `clientSampling` _[CELExpression](#celexpression)_ | Expression that determines the amount of client<br />sampling. Client sampling determines whether to initiate a new trace<br />span if the incoming request does have a trace already. This only<br />applies when that trace is sampled (`-01`); use `parentNotSampled` for<br />requests whose trace is not. This should<br />evaluate to a float between `0.0` and `1.0`, or a boolean (`true` or<br />`false`). If unspecified, client sampling is `100%` enabled. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `parentNotSampled` _[CELExpression](#celexpression)_ | Expression that determines whether to trace a request that arrives with<br />a `traceparent` whose sampled flag is unset (`-00`), meaning the client<br />asked for it not to be traced. When this is `true` the request is traced<br />anyway, and `-01` is sent upstream so downstream services trace it too.<br />This should evaluate to a float between `0.0` and `1.0`, or a boolean<br />(`true` or `false`). If unspecified, the client's choice is honored and<br />the request is not traced.<br />Only one of `randomSampling`, `clientSampling` and `parentNotSampled`<br />applies to any given request; the incoming `traceparent` decides which. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `filter` _[CELExpression](#celexpression)_ | Expression that determines whether a sampled span is exported.<br />This uses keep semantics: spans are exported only when the expression<br />evaluates to `true`. If unspecified, all sampled spans are exported. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `retry` _[Retry](#retry)_ | Retries failed exports. Connection errors, timeouts and retryable OTLP responses are<br />retried. `codes` replaces the default retryable HTTP status codes (408, 429, 502, 503,<br />504). Each attempt gets the full request timeout. When unset, exports are retried 3 times. |  | Optional: \{\} <br /> |
| `export` _[OtlpExport](#otlpexport)_ | Batching and queueing of exports. |  | Optional: \{\} <br /> |


#### Traffic







_Appears in:_
- [AgentgatewayPolicySpec](#agentgatewaypolicyspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `phase` _[PolicyPhase](#policyphase)_ | When to apply traffic policies. `PostRouting` is the default. `PreRouting` runs before route<br />selection and requires a Gateway or ListenerSet target. Use `sectionName` for one listener.<br />Rules merge independently within each phase. |  | Optional: \{\} <br /> |
| `transformation` _[TransformationOrConditional](#transformationorconditional)_ | Mutates and transforms requests and responses<br />before forwarding them to the destination. |  | Optional: \{\} <br /> |
| `extProc` _[ExtProcOrConditional](#extprocorconditional)_ | External processing configuration for the policy. |  | Optional: \{\} <br /> |
| `extAuth` _[ExtAuthOrConditional](#extauthorconditional)_ | External authentication configuration for the policy.<br />This selects the external server to send requests to for authentication.<br />An extAuth policy can be conditionally set by nesting configuration under the `conditional` field. |  | Optional: \{\} <br /> |
| `rateLimit` _[RateLimitsOrConditional](#ratelimitsorconditional)_ | Rate limiting configuration for the policy.<br />This limits the rate at which requests are processed. |  | Optional: \{\} <br /> |
| `cors` _[CORS](#cors)_ | CORS configuration for the policy. |  | Optional: \{\} <br /> |
| `csrf` _[CSRF](#csrf)_ | Cross-Site Request Forgery (CSRF) policy for this traffic policy.<br />The CSRF policy has the following behavior:<br />* Safe methods (`GET`, `HEAD`, `OPTIONS`) are automatically allowed.<br />* Requests without `Sec-Fetch-Site` or `Origin` headers are assumed to<br />  be same-origin or non-browser requests and are allowed.<br />* Otherwise, the `Sec-Fetch-Site` header is checked, with a fallback to<br />  comparing the `Origin` header to the `Host` header. |  | Optional: \{\} <br /> |
| `headerModifiers` _[HeaderModifiers](#headermodifiers)_ | Request and response header modification policy. |  | Optional: \{\} <br /> |
| `hostRewrite` _[HostnameRewrite](#hostnamerewrite)_ | How to rewrite the `Host` header for requests.<br />If the `HTTPRoute` `urlRewrite` filter already specifies a host rewrite,<br />this setting is ignored. |  | Optional: \{\} <br /> |
| `timeouts` _[Timeouts](#timeouts)_ | Request timeouts.<br />It is applicable to `HTTPRoute` resources and ignored for other targeted<br />kinds. |  | Optional: \{\} <br /> |
| `retry` _[Retry](#retry)_ | Retry policy. |  | Optional: \{\} <br /> |
| `authorization` _[Authorization](#authorization)_ | Access rules based on roles and<br />permissions.<br />If multiple authorization rules are applied across different policies, at the same or different attachment points,<br />all rules are merged. |  | Optional: \{\} <br /> |
| `jwtAuthentication` _[JWTAuthentication](#jwtauthentication)_ | Authenticates users based on JWT tokens. |  | Optional: \{\} <br /> |
| `oidc` _[OIDC](#oidc)_ | Authenticates browser users with the OpenID Connect authorization code flow. |  | Optional: \{\} <br /> |
| `basicAuthentication` _[BasicAuthentication](#basicauthentication)_ | Authenticates users based on the `Basic`<br />authentication scheme (RFC 7617), where a username and password are<br />encoded in the request. |  | ExactlyOneOf: [users secretRef] <br />Optional: \{\} <br /> |
| `apiKeyAuthentication` _[APIKeyAuthentication](#apikeyauthentication)_ | Authenticates users based on a configured API<br />key. |  | ExactlyOneOf: [secretRef secretSelector configMapSelector] <br />Optional: \{\} <br /> |
| `directResponse` _[DirectResponseOrConditional](#directresponseorconditional)_ | Sends a direct response to the<br />client. |  | Optional: \{\} <br /> |
| `buffer` _[Buffer](#buffer)_ | Buffers request and response bodies. Buffered bodies are accumulated in memory<br />by the proxy until completion before being forwarded. This changes the proxies default behavior, which streams bodies.<br />Warning: large bodies can lead to excessive memory usage in the proxy. Utilize with care, or with strict limits. |  | Optional: \{\} <br /> |
| `compression` _[Compression](#compression)_ | Compresses responses sent to the client and decompresses request bodies before forwarding. |  | Optional: \{\} <br /> |
| `delay` _[Delay](#delay)_ | Injects artificial latency before forwarding requests, for<br />fault-injection testing. |  | Optional: \{\} <br /> |


#### TrailerSendMode

_Underlying type:_ _string_

Whether HTTP trailers are delivered to the external processor.



_Appears in:_
- [ProcessingOptions](#processingoptions)

| Field | Description |
| --- | --- |
| `Skip` | TrailerSendModeSkip does not send trailers to the external processor.<br /> |
| `Send` | TrailerSendModeSend sends trailers to the external processor.<br /> |


#### Transform







_Appears in:_
- [Transformation](#transformation)
- [TransformationOrConditional](#transformationorconditional)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `set` _[HeaderTransformation](#headertransformation) array_ | Headers to set and the values to use. |  | MaxItems: 16 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `add` _[HeaderTransformation](#headertransformation) array_ | Headers to add to the request and what each value<br />should be set to. If there is already a header with these values then<br />append the value as an extra entry. |  | MaxItems: 16 <br />MinItems: 1 <br />Optional: \{\} <br /> |
| `remove` _[HeaderName](#headername) array_ | Header names to remove from the request or<br />response. |  | MaxItems: 16 <br />MaxLength: 256 <br />MinItems: 1 <br />MinLength: 1 <br />Pattern: `^:?[A-Za-z0-9!#$%&'*+\-.^_\x60\|~]+$` <br />Optional: \{\} <br /> |
| `body` _[CELExpression](#celexpression)_ | HTTP body transformation. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `metadata` _object (keys:string, values:[CELExpression](#celexpression))_ | Refer to Kubernetes API documentation for fields of `metadata`. |  | MaxProperties: 16 <br />MinProperties: 1 <br />Optional: \{\} <br /> |


#### Transformation







_Appears in:_
- [BackendFull](#backendfull)
- [BackendWithAI](#backendwithai)
- [TransformationConditional](#transformationconditional)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `request` _[Transform](#transform)_ | Request transformation settings. |  | Optional: \{\} <br /> |
| `response` _[Transform](#transform)_ | Response transformation settings. |  | Optional: \{\} <br /> |


#### TransformationConditional







_Appears in:_
- [TransformationOrConditional](#transformationorconditional)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `condition` _[CELExpression](#celexpression)_ | CEL expression that must evaluate to true for this policy to execute. |  | MaxLength: 16384 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `policy` _[Transformation](#transformation)_ | Policy to apply when the condition matches. |  | Required: \{\} <br /> |


#### TransformationOrConditional







_Appears in:_
- [Traffic](#traffic)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `request` _[Transform](#transform)_ | Request transformation settings. |  | Optional: \{\} <br /> |
| `response` _[Transform](#transform)_ | Response transformation settings. |  | Optional: \{\} <br /> |
| `conditional` _[TransformationConditional](#transformationconditional) array_ | Conditional policy execution. Set this or the top-level transformation fields.<br />The first matching policy will be executed.<br />A single policy may be provided without a condition set; if so, it must be the last policy and will be the fallback<br />in case no conditions are met. |  | MaxItems: 16 <br />MinItems: 1 <br />Optional: \{\} <br /> |


#### VertexAIConfig







_Appears in:_
- [LLMProvider](#llmprovider)
- [NamedLLMProvider](#namedllmprovider)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `projectId` _[TinyString](#tinystring)_ | The ID of the Google Cloud Project that you use for the Vertex AI. |  | MaxLength: 64 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `region` _[TinyString](#tinystring)_ | The location of the Google Cloud Project that you use for the Vertex AI.<br />Special values: `global` uses the global endpoint, while `us` and `eu` use restricted<br />multi-region endpoints. Other values are treated as regional locations.<br />Defaults to `global` if not specified. |  | MaxLength: 64 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `model` _[ShortString](#shortstring)_ | Model name override, such as `gpt-4o-mini`.<br />If unset, the model name is taken from the request. |  | MaxLength: 256 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### VertexAISettings



Settings for the [Vertex AI](https://docs.cloud.google.com/gemini/platform) LLM provider.



_Appears in:_
- [AgentgatewayModelSpec](#agentgatewaymodelspec)
- [VertexAIConfig](#vertexaiconfig)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `projectId` _[TinyString](#tinystring)_ | The ID of the Google Cloud Project that you use for the Vertex AI. |  | MaxLength: 64 <br />MinLength: 1 <br />Required: \{\} <br /> |
| `region` _[TinyString](#tinystring)_ | The location of the Google Cloud Project that you use for the Vertex AI.<br />Special values: `global` uses the global endpoint, while `us` and `eu` use restricted<br />multi-region endpoints. Other values are treated as regional locations.<br />Defaults to `global` if not specified. |  | MaxLength: 64 <br />MinLength: 1 <br />Optional: \{\} <br /> |


#### VirtualModel





_Validation:_
- ExactlyOneOf: [weighted failover conditional callout]

_Appears in:_
- [AgentgatewayModelSpec](#agentgatewaymodelspec)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `weighted` _[WeightedModelRouting](#weightedmodelrouting)_ | Weight-based model selection. |  | Optional: \{\} <br /> |
| `failover` _[FailoverModelRouting](#failovermodelrouting)_ | Priority-based model selection with failover between priority groups. |  | Optional: \{\} <br /> |
| `conditional` _[ConditionalModelRouting](#conditionalmodelrouting)_ | Ordered condition-based model selection. |  | Optional: \{\} <br /> |
| `callout` _[CalloutModelRouting](#calloutmodelrouting)_ | Model selection by calling an external HTTP service. |  | ExactlyOneOf: [backendRef url] <br />Optional: \{\} <br /> |


#### Webhook



Webhook for prompt guard request or response checks.



_Appears in:_
- [PromptguardRequest](#promptguardrequest)
- [PromptguardResponse](#promptguardresponse)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `backendRef` _[BackendObjectReference](https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/#backendobjectreference)_ | Webhook server to reach.<br />Supported types: Service and Backend. |  | Required: \{\} <br /> |
| `headers` _object (keys:string, values:[CELExpression](#celexpression))_ | CEL-computed headers to include in webhook requests. |  | MaxProperties: 64 <br />Optional: \{\} <br /> |
| `forwardHeaderMatches` _HTTPHeaderMatch array_ | HTTP header matches used to select the headers to forward to the webhook.<br />Request headers are used when forwarding requests and response headers<br />are used when forwarding responses.<br />By default, no headers are forwarded. |  | Optional: \{\} <br /> |
| `failureMode` _[FailureMode](#failuremode)_ | Behavior when the webhook guardrail is unavailable<br />or returns an error. `FailOpen` allows the request to continue.<br />`FailClosed` (default) rejects the request. |  | Optional: \{\} <br /> |
| `action` _[RejectAuditAction](#rejectauditaction)_ | Action controls whether the webhook's verdict is enforced or only observed.<br />`Reject` (the default) enforces it; `Audit` records the would-be action<br />without blocking or masking. |  | Optional: \{\} <br /> |


#### WeightedModelRouting







_Appears in:_
- [VirtualModel](#virtualmodel)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `targets` _[WeightedModelTarget](#weightedmodeltarget) array_ | Model targets and their relative weights. Targets may be concrete or<br />virtual models. |  | MaxItems: 64 <br />MinItems: 1 <br />Required: \{\} <br /> |


#### WeightedModelTarget







_Appears in:_
- [WeightedModelRouting](#weightedmodelrouting)

| Field | Description | Default | Validation |
| --- | --- | --- | --- |
| `modelRef` _[ModelObjectReference](#modelobjectreference)_ | Same-namespace model resource selected by this target. |  | Required: \{\} <br /> |
| `model` _[LongString](#longstring)_ | Concrete model name selected through the referenced model. It is required<br />when modelRef points to a wildcard match.model. When omitted, the referenced<br />model's exact effective match.model is used. |  | MaxLength: 1024 <br />MinLength: 1 <br />Optional: \{\} <br /> |
| `weight` _integer_ | Relative traffic weight. Defaults to 1. |  | Maximum: 1e+06 <br />Minimum: 1 <br />Optional: \{\} <br /> |



## Shared Types

The following types are defined in the shared package and used across multiple APIs.

#### LongString

_Underlying type:_ _string_

**Validation:**
- `MinLength=1`
- `MaxLength=1024`

#### PolicyAncestorStatus

| Field | Type | Description |
|-------|------|-------------|
| `ancestorRef` | gwv1.ParentReference | The ancestor resource that this status entry describes. **Required.** |
| `controllerName` | string | The controller that wrote this status entry.  Example: `example.net/gateway-controller`. **Required.** |
| `conditions` | []metav1.Condition | Conditions for this policy's effect on the specified ancestor.  |

#### PolicyStatus

| Field | Type | Description |
|-------|------|-------------|
| `conditions` | []metav1.Condition | The current condition state for the policy. |
| `ancestors` | [][PolicyAncestorStatus](#policyancestorstatus) | Status for each ancestor that is affected by this policy. **Required.** |

#### SNI

_Underlying type:_ _string_

**Validation:**
- `MinLength=1`
- `MaxLength=253`
- `` Pattern=`^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$` ``

#### ShortString

_Underlying type:_ _string_

**Validation:**
- `MinLength=1`
- `MaxLength=256`

#### TinyString

_Underlying type:_ _string_

**Validation:**
- `MinLength=1`
- `MaxLength=64`
