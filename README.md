# Space Exploration PWA

A space exploration progressive web app.

## Secret scanning

Secrets are scanned by [gitleaks](https://github.com/gitleaks/gitleaks) in two places:

- **Pre-commit (local):** `.husky/pre-commit` runs `gitleaks git --pre-commit --staged`. It needs the `gitleaks` binary on your PATH.
- **CI:** the `secret-scan` job in `.github/workflows/ci.yml` scans every commit in a PR. It is a required check.

Config lives in `.gitleaks.toml`.

Install the binary once:

```bash
# Windows
winget install --id Gitleaks.Gitleaks -e

# macOS
brew install gitleaks
```

Restart your terminal after installing so the PATH change takes effect. If the binary is missing, the hook prints a warning and skips the scan; CI still enforces it.

If a finding is a false positive, add a narrow allowlist entry to `.gitleaks.toml`. Do not use `git commit --no-verify` to skip a real leak.
