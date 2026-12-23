# Security policy

## Supported versions

Security reports should identify the affected PanelForge commit, release or file path. The project is actively developed; no formal long-term support schedule is currently promised.

## Reporting a vulnerability

Please do not publish credentials, private files, exploit payloads or sensitive personal data in a public issue. Use GitHub's private vulnerability reporting feature if it is enabled for this repository. Otherwise contact the repository owner through a private channel available on the GitHub profile and include:
- affected version/commit and component;
- concise reproduction steps and impact;
- any relevant logs with secrets and personal data removed;
- a safe way to follow up.

## Security design expectations

- Keep local control endpoints loopback-restricted and validate paths, process IDs and user-controlled input.
- Never expose API keys or secrets to browser bundles, logs or support exports.
- Validate uploaded files and restrict file-serving routes to approved storage roots.
- Treat model files, prompts, imported media and remote responses as untrusted input.
- Require explicit user action before external uploads, downloads, voice cloning or destructive operations.
- Keep third-party dependencies and model sources traceable and review security advisories before releases.

Do not assume a report is fixed until the specific change has been validated.
