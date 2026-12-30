Clients then request a model with the provider prefix, and agentgateway removes the prefix before it forwards the request.
* To expose a single model under its own name, select **One model**, and enter the model name.
* To choose the name that clients request, select **Custom**, and enter the **Incoming model match**. To set the model that the provider receives, select **Explicit** for the **Outgoing model**, and enter the model name. This option sets `params.model`.
