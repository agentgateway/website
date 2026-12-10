Download and install the agentgateway binary. Alternatively, you can manually download the binary from the [agentgateway releases page](https://github.com/agentgateway/agentgateway/releases/latest).

{{< version include-if="1.5.x,1.6.x,1.7.x" >}}
{{< reuse "agw-docs/standalone/binary-install-unix.md" >}}
{{< /version >}}
{{< version exclude-if="1.5.x,1.6.x,1.7.x" >}}
{{< tabs >}}
{{% tab name="macOS / Linux" %}}
{{< reuse "agw-docs/standalone/binary-install-unix.md" >}}
{{% /tab %}}
{{% tab name="Windows" %}}
{{< reuse "agw-docs/standalone/binary-install-windows.md" >}}
{{% /tab %}}
{{< /tabs >}}
{{< /version >}}
