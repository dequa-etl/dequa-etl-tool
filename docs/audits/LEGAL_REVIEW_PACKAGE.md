# Legal Review Package

**Repository:** dequa-etl/dequa-etl-tool  
**Branch:** docs/fix-public-docs  
**HEAD:** c9c466fecde9f9d2beb4a312fde5eabd317e345e  
**Review Date:** 2026-12-27  
**Reviewer:** Automated documentation auditor (not legal counsel)

---

## 1. Legal Document Inventory

All 6 files under `docs/legal/` exist and were inspected:

| File | Size (lines) | Status |
| --- | --- | --- |
| `docs/legal/DATA_PROCESSING_AGREEMENT.md` | 42 | Draft Template |
| `docs/legal/PRIVACY_POLICY.md` | 63 | Draft Template |
| `docs/legal/SERVICE_LEVEL_AGREEMENT.md` | 53 | Commercial Draft Template |
| `docs/legal/SOC2_COMPLIANCE_POLICIES.md` | 67 | Security Policy Reference Template |
| `docs/legal/SOFTWARE_LICENSE_AGREEMENT.md` | 105 | Draft Template |
| `docs/legal/TERMS_OF_SERVICE.md` | 71 | Draft Template |

All 6 files carry explicit "Draft Template" banners stating they require legal counsel review before commercial use.

## 2. Claim Audit

### Unsupported / Potentially Ambiguous Claims

| # | File:Line | Claim | Classification | Evidence |
|---|-----------|-------|----------------|----------|
| L-1 | `SOC2_COMPLIANCE_POLICIES.md:1-61` | SOC 2-aligned policies, MFA mandatory, cross-tenant queries blocked at ORM layer, Trivy vulnerability scans | Contractual promise / template language | Code review shows: no automatic ORM tenant filter (`TenantAwareBase` requires explicit `.filter(tenant_id=...)`), no RDS/ElastiCache provisioned by repo, Trivy scans run with `exit-code: '0'` (non-blocking), flake8 runs with `--exit-zero`. Document now carries disclaimer: "not SOC 2 certified" and "security policy reference template". |
| L-2 | `SERVICE_LEVEL_AGREEMENT.md:13-51` | 99.9% uptime commitment, service credits, support response SLAs | Contractual promise | Document carries banner: "draft commercial template for a future hosted SaaS offering. No hosted SaaS control plane or active 99.9% SLA/service-credit guarantee is provided for open-source, self-hosted deployments." No hosted SaaS exists yet. |
| L-3 | `TERMS_OF_SERVICE.md:28-33` | Starter, Professional, Enterprise subscription plans; 14-day free trial; auto-renewal | Contractual promise | Code uses tier names `free/starter/pro/enterprise`; self-hosted license tiers are `trial/team/enterprise`; Stripe billing is mocked; trial defaults to 30 days (not 14). Document now carries code-accuracy note. |
| L-4 | `TERMS_OF_SERVICE.md:40` | "machine-specific node-locked license key" for on-premise | Contractual promise | License keys are not machine-bound per code review. Document now carries code-accuracy note. |
| L-5 | `DATA_PROCESSING_AGREEMENT.md:37-40` | AWS, Stripe, SendGrid, Vercel subprocessors | Contractual promise | Document carries code-accuracy note: "Stripe billing in this codebase is mocked; and the React frontend is served from FastAPI (not Vercel)." `Twillio` typo corrected to `Twilio`. |
| L-6 | `DATA_PROCESSING_AGREEMENT.md:23-28` | Industry-standard security safeguards, AES-256 encryption, row-level multi-tenancy, vulnerability scans | Contractual promise | `EncryptedJSON` encrypts only `"password"` key (not all keys). No RDS/ElastiCache in repo. Trivy scans non-blocking. Document carries code-accuracy notes. |
| L-7 | `PRIVACY_POLICY.md:35` | "We do not download or cache entire databases to our central SaaS infrastructure" | Implemented functionality claim | No central SaaS infrastructure exists; self-hosted only. This is aspirational/architectural. |
| L-8 | `PRIVACY_POLICY.md:45` | "data sent via API is processed only to generate verification outputs and is not used to train underlying models" | Contractual promise regarding third-party LLM providers | Depends entirely on customer's own API key agreement with LLM provider. Document notes this dependency. |
| L-9 | `SOFTWARE_LICENSE_AGREEMENT.md:23-29,44-49` | License grant, restrictions (reverse engineering, resale), seat/expiry enforcement | Contractual promise | Repository is Apache-2.0 open source. Document carries Apache-2.0 carve-out banner. Commercial terms apply only to separately distributed Enterprise artifacts. |

### Documents Requiring Legal Counsel Approval

All 6 files under `docs/legal/` require legal counsel review before public commercial use:
1. `SOFTWARE_LICENSE_AGREEMENT.md`
2. `TERMS_OF_SERVICE.md`
3. `SERVICE_LEVEL_AGREEMENT.md`
4. `DATA_PROCESSING_AGREEMENT.md`
5. `PRIVACY_POLICY.md`
6. `SOC2_COMPLIANCE_POLICIES.md`

## 3. M-12 DPDP Review

### Finding M-12

**Finding:** India Digital Personal Data Protection Act (DPDP) compliance claims in `docs/legal/PRIVACY_POLICY.md` reference Grievance Officer details that are not provided.

### Current Documentation State

`PRIVACY_POLICY.md:3` banner states:
> "requiring legal counsel review, real legal entity/Grievance Officer details, and a verified effective date before commercial use"

`PRIVACY_POLICY.md:58-63` contains a DPDP Act section:
- Processes personal data based on explicit, revocable consent
- Indian resident personal records processed under standard data principal protection bounds
- Requests for consent withdrawal via Support Ticketing channel

**No Grievance Officer is named.** No legal entity name, registered address, or verified effective date is provided.

### Determination

| Question | Answer |
| --- | --- |
| What documentation currently states | DPDP compliance claimed but Grievance Officer not named; document marked as draft template |
| Officer/contact named | **No** |
| Legally approved | **No** — document explicitly requires legal counsel review |
| Required organizational details present | **No** — no legal entity, address, or effective date |
| Presented as binding | **No** — draft template banner present |

### Classification

**BLOCKED_EXTERNAL_LEGAL_REVIEW** — Resolving M-12 requires qualified Indian legal counsel to:
1. Name a Grievance Officer (or determine if section should be withheld)
2. Provide legal entity name and registered address
3. Verify effective date
4. Approve DPDP compliance language

### Questions for Qualified Indian Legal Counsel

1. Should the DPDP Act section (PRIVACY_POLICY.md:58-63) be retained in public documentation before legal counsel review?
2. Who should be designated as the Grievance Officer under the DPDP Act?
3. What is the correct legal entity name and registered address for DPDP compliance purposes?
4. What is the verified effective date for the Privacy Policy?
5. Does the DPDP section require any additional clauses (e.g., data principal rights, consent manager details, breach notification timelines)?

### Recommendation

**Withhold the DPDP section from public publication** until legal counsel review is complete. Do not invent a Grievance Officer identity or any legal details.

## 4. Required Legal Entity Information

The following information is missing from all `docs/legal/*.md` files and must be provided by legal counsel:

- Legal entity name
- Registered address
- Jurisdiction of incorporation
- Verified effective date
- Authorized contact emails (currently uses placeholders: `licensing@`, `license@`, `support@`, `security@`, `privacy@`)
- Grievance Officer name and contact (India DPDP)

## 5. Suggested Non-Binding Corrections

None made — all legal files already carry appropriate draft template banners. No additional text changes recommended without legal counsel authorization.

## 6. Publication Risks

| Risk | Severity | Mitigation |
| --- | --- | --- |
| Publishing commercial terms as binding without legal review | High | Keep draft banners; do not promote as binding |
| SOC 2 compliance implication without certification | High | Document already disclaimed; keep disclaimer prominent |
| 99.9% SLA promise without hosted infrastructure | High | Document already disclaimed; keep disclaimer prominent |
| DPDP Grievance Officer not named | Medium | Withhold DPDP section pending counsel review |
| Mismatched tier names vs code | Low | Code-accuracy note already added |

## 7. Documents Requiring Approval

| Document | Approval Required | Approver |
| --- | --- | --- |
| `docs/legal/SOFTWARE_LICENSE_AGREEMENT.md` | Legal counsel | Qualified counsel |
| `docs/legal/TERMS_OF_SERVICE.md` | Legal counsel | Qualified counsel |
| `docs/legal/SERVICE_LEVEL_AGREEMENT.md` | Legal counsel | Qualified counsel |
| `docs/legal/DATA_PROCESSING_AGREEMENT.md` | Legal counsel + privacy counsel | Qualified counsel |
| `docs/legal/PRIVACY_POLICY.md` | Legal counsel + privacy counsel (DPDP) | Qualified counsel |
| `docs/legal/SOC2_COMPLIANCE_POLICIES.md` | Legal counsel + security counsel | Qualified counsel |

## 8. Final Assessment

All legal documents are appropriately marked as draft templates. No unsupported claims have been silently replaced. M-12 is BLOCKED_EXTERNAL_LEGAL_REVIEW pending qualified Indian legal counsel. **No legal approval has been obtained.**
