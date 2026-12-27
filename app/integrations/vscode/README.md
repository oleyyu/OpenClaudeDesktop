# OpenClaude Editor Context

In a trusted local project, run **OpenClaude: Toggle Editor Context Sharing**. In OpenClaude Desktop, select the same folder in Code with Codex and enter `/ide-context`. The composer previews what will go into the next message.

The extension shares the workspace root with the local client, along with the active file’s relative path and line numbers. It never reads editor text or sends network requests. OpenClaude adds the relative path and line numbers to the prompt, visible to the selected model provider. The agent can use its normal workspace permissions to open files. The status bar button stops sharing. Switching documents refreshes the preview. Sharing is off on launch and ends when the window closes. A private temporary snapshot expires after 15 seconds if the editor stops responding.
