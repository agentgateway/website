Run the commands in PowerShell. The install script does not need administrator rights. It installs `agentgateway.exe` into `%LOCALAPPDATA%\Programs\agentgateway` and adds that directory to your user `PATH`.

{{< tabs >}}
{{% tab name="Latest" %}}

To install the latest release:

```powershell
irm https://agentgateway.dev/install.ps1 | iex
```

Example output:

```console
Downloading https://github.com/agentgateway/agentgateway/releases/download/v{{< reuse "agw-docs/versions/release-tag.md" >}}/agentgateway-windows-amd64.exe
Verifying checksum... Done.
agentgateway.exe v{{< reuse "agw-docs/versions/release-tag.md" >}} installed into C:\Users\example\AppData\Local\Programs\agentgateway\agentgateway.exe
Added C:\Users\example\AppData\Local\Programs\agentgateway to your user PATH. Open a new terminal for other sessions to pick it up.
```

The current PowerShell session can run `agentgateway` right away. Other terminals that were already open pick up the updated `PATH` after you restart them.

{{% /tab %}}
{{% tab name="Specific version" %}}

To install a specific version, set the `AGENTGATEWAY_VERSION` environment variable before you run the script. Use any release tag from the [agentgateway releases page](https://github.com/agentgateway/agentgateway/releases), such as `v{{< reuse "agw-docs/versions/release-tag.md" >}}`. The version must start with `v` (the script adds the `v` if you omit it).

```powershell
$env:AGENTGATEWAY_VERSION = 'v{{< reuse "agw-docs/versions/release-tag.md" >}}'; irm https://agentgateway.dev/install.ps1 | iex
```

The script reads its other options from environment variables too:

* `AGENTGATEWAY_INSTALL_DIR`: Install into a different directory instead of `%LOCALAPPDATA%\Programs\agentgateway`.
* `AGENTGATEWAY_NO_MODIFY_PATH`: Set to `true` to leave your user `PATH` unchanged.

{{% /tab %}}
{{% tab name="Nightly build" %}}
A nightly build has no release tag and is not listed on the releases page. Instead, each nightly build is a run of the nightly GitHub Actions workflow, and you download the binary from that run's artifacts.

1. Go to the [nightly builds in GitHub Actions](https://github.com/agentgateway/agentgateway/actions/workflows/nightly.yml) and click the run that you want to install from.
2. Copy the run ID from the end of that run's URL, such as `24873456345` in `https://github.com/agentgateway/agentgateway/actions/runs/24873456345`.
3. Using the `gh` CLI, download the Windows binary artifact. The artifact contains `agentgateway.exe`.

   ```powershell
   gh run download 24873456345 -R agentgateway/agentgateway -n release-binary-windows
   ```

4. Move the binary into a directory on your `PATH`, such as the directory that the install script uses.

   ```powershell
   New-Item -ItemType Directory -Force "$env:LOCALAPPDATA\Programs\agentgateway" | Out-Null
   Move-Item -Force agentgateway.exe "$env:LOCALAPPDATA\Programs\agentgateway\agentgateway.exe"
   ```

   If that directory is not on your `PATH` yet, run the install script once, or add the directory to your user `PATH` in **System Properties > Environment Variables**.

5. Verify that you have the nightly build. The version string of a nightly build is `0.0.0-alpha.<commit>`, not a release tag.

   ```powershell
   agentgateway --version
   ```

{{% /tab %}}
{{< /tabs >}}
