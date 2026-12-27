# Project Governance

Dequa ETL is an Apache-2.0 licensed open-source project hosted under the [`dequa-etl`](https://github.com/dequa-etl) GitHub organization.

## Roles

- **Contributors** submit issues, discussions, documentation updates, and pull requests.
- **Maintainers** review pull requests, triage issues, uphold code quality and security gates, and merge approved changes via squash merge. Current maintainers are listed in [`.github/CODEOWNERS`](.github/CODEOWNERS).
- **Project Lead** manages organization settings, PyPI/GHCR release credentials, security advisories, and final tie-breaking decisions.

## Decision Making

We prefer **lazy consensus** for routine bug fixes, docs, and dependency updates:
1. Open a PR with a Conventional Commits title and passing CI checks.
2. Address review feedback and resolve all conversations.
3. Maintainers squash-merge once required checks and approvals pass.

For breaking API changes, database migration strategy changes, security architecture changes, or licensing updates, open a GitHub Discussion or Proposal Issue first and wait at least 72 hours for feedback.

## Becoming a Maintainer

Contributors with a sustained record of high-quality pull requests, thoughtful code reviews, and adherence to the [Code of Conduct](CODE_OF_CONDUCT.md) may be invited by existing maintainers to join `.github/CODEOWNERS`.

## Security & Releases

- Security vulnerabilities must be reported privately per [SECURITY.md](SECURITY.md).
- Production releases require green CI, clean security scans, and explicit approval from a maintainer.
- Database migrations follow the tested backup-and-restore policy documented in `docs/OPERATIONAL_RUNBOOKS.md`.
