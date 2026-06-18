# Aegis ETL — Commercial SaaS Readiness Master Tracker

> **Purpose:** Single source of truth for everything needed to sell Aegis ETL as a commercial SaaS product.
> Every item is marked: ✅ Complete | 🔧 In Progress | ⬜ Pending
>
> **Last Updated:** 2026-06-18

---

## Quick Status Overview

| Category | Complete | Pending | Total | Ready? |
|----------|----------|---------|-------|--------|
| Product Features (Phase 1–11) | 242 | 20 | 262 | ✅ Yes |
| Security Hardening | 8 | 0 | 8 | ✅ Yes |
| Legal & Compliance | 0 | 8 | 8 | ❌ Blocking |
| Billing & Monetization | 0 | 7 | 7 | ❌ Blocking |
| Self-Serve & Onboarding | 0 | 5 | 5 | ❌ Blocking |
| Infrastructure & DevOps | 3 | 10 | 13 | ❌ Blocking |
| Marketing & Go-to-Market | 0 | 8 | 8 | ⬜ Not started |
| Support & Operations | 0 | 6 | 6 | ⬜ Not started |
| **TOTAL** | **253** | **64** | **317** | **~80% ready** |

---

## 1. 🛡️ Security Hardening

> All security hardening items have been completed as part of Phase 0.1.

| # | Item | Status | Details |
|---|------|--------|---------|
| S1 | Remove dev credentials from production builds | ✅ Complete | Seed data gated behind `SEED_DEV_DATA` env flag (default: true in dev, must be false in prod) |
| S2 | Production-safe secret key enforcement | ✅ Complete | App crashes on startup if `SECRET_KEY` matches known insecure defaults when `ENVIRONMENT=production` |
| S3 | Remove hardcoded API keys from source | ✅ Complete | Gemini API key removed from `.env.example`; `.env` is in `.gitignore` |
| S4 | HTTPS / HSTS enforcement | ✅ Complete | `SecurityHeadersMiddleware` adds `Strict-Transport-Security` header in production/staging |
| S5 | CORS lockdown | ✅ Complete | Wildcard regex `https?://.*` removed; production uses explicit `ALLOWED_ORIGINS` only |
| S6 | Security response headers (CSP, X-Frame, etc.) | ✅ Complete | `SecurityHeadersMiddleware` injects CSP, X-Frame-Options=DENY, X-Content-Type-Options=nosniff, Referrer-Policy, Permissions-Policy |
| S7 | Dependency vulnerability scan | ✅ Complete | **npm:** 3 vulns (esbuild, @babel/core, vite) — fixable with `npm audit fix`. **pip:** clean |
| S8 | Open-source license audit | ✅ Complete | No copyleft blockers. psycopg2=LGPL (safe), text-unidecode=Artistic (safe), all others MIT/BSD/Apache |

### Security Items Still Needed Before Enterprise Sales

| # | Item | Status | Priority | Details |
|---|------|--------|----------|---------|
| S9 | Penetration testing (third-party) | ⬜ Pending | High | Hire a security firm. Budget: $5K–$15K. Must fix all critical/high findings before launch |
| S10 | SQL injection audit on custom assertions | ⬜ Pending | High | Custom SQL rules (`custom_sql` assertion type) need parameterization review |
| S11 | CSRF protection on state-changing endpoints | ⬜ Pending | Medium | FastAPI uses token-based auth (not cookies), so CSRF risk is low — but verify all endpoints |
| S12 | Log sanitization — no PII in application logs | ⬜ Pending | Medium | Audit log output to ensure no passwords, API keys, or PII appear |
| S13 | Vulnerability scanning on Docker images | ⬜ Pending | Medium | Add Trivy or Snyk to CI/CD pipeline for container image scanning |

---

## 2. ⚖️ Legal & Compliance

> **Status:** ❌ BLOCKING — No legal documents exist. Cannot sell without these.

| # | Item | Status | Priority | Who | Est. Cost |
|---|------|--------|----------|-----|-----------|
| L1 | **Terms of Service (ToS)** | ⬜ Pending | 🔴 Critical | SaaS Attorney | $500–$1,500 |
| L2 | **Privacy Policy** (GDPR, CCPA, India DPDP Act) | ⬜ Pending | 🔴 Critical | SaaS Attorney | $500–$1,000 |
| L3 | **Service Level Agreement (SLA)** — Uptime guarantee, response times, credit policy | ⬜ Pending | 🔴 Critical | SaaS Attorney | $300–$800 |
| L4 | **Data Processing Agreement (DPA)** — Required for EU/GDPR clients | ⬜ Pending | 🟡 High | SaaS Attorney | $500–$1,000 |
| L5 | **Trademark search for "Aegis"** — Very common name, check for conflicts | ⬜ Pending | 🟡 High | Trademark Attorney | $300–$500 |
| L6 | **Cyber liability insurance** — Required by many Enterprise procurement teams | ⬜ Pending | 🟡 High | Insurance Broker | $100–$200/mo |
| L7 | **Cookie consent banner** — Required by GDPR/ePrivacy Directive | ⬜ Pending | 🟡 Medium | Engineering | Free (open-source) |
| L8 | **SOC 2 Type I audit** — Enterprise clients will ask for this | ⬜ Pending | 🟠 For Enterprise | Auditor + Vanta/Drata | $5K–$15K + $300/mo |

---

## 3. 💰 Billing & Monetization

> **Status:** ❌ BLOCKING — No way to charge clients or enforce tier limits.

| # | Item | Status | Priority | Details |
|---|------|--------|----------|---------|
| B1 | **Stripe integration** — Products, subscriptions, webhooks | ⬜ Pending | 🔴 Critical | Create Starter ($299/mo), Pro ($999/mo), Enterprise (custom) products |
| B2 | **Billing UI** — Current plan, usage, payment method, invoices | ⬜ Pending | 🔴 Critical | New "Billing" sub-tab in Settings hub |
| B3 | **Usage metering** — AI tokens, rows validated, pipeline runs | ⬜ Pending | 🔴 Critical | Track per-tenant consumption for overage billing and tier enforcement |
| B4 | **Tier enforcement** — Block actions when limits exceeded | ⬜ Pending | 🔴 Critical | Wire existing `TieredTenantQuotas` (Phase 6 — E12) to actually reject API calls |
| B5 | **Free trial system** — 14-day Pro trial → auto-downgrade | ⬜ Pending | 🟡 High | Trial expiry logic + grace period handling |
| B6 | **Invoice generation** — Stripe handles this, but surface in UI | ⬜ Pending | 🟡 Medium | PDF invoice download in Billing UI |
| B7 | **Annual pricing toggle** — 20% discount for annual commitment | ⬜ Pending | 🟡 Medium | Monthly/annual toggle on pricing page |

### Proposed Pricing Structure

| Tier | Price | Connections | Pipelines | Runs/day | AI Features | Users | Support |
|------|-------|-------------|-----------|----------|-------------|-------|---------|
| **Starter** | $299/mo | 5 | 10 | 50 | Basic (Ollama only) | 3 | Email (48h) |
| **Professional** | $999–$1,999/mo | 25 | Unlimited | 500 | Full (Gemini/OpenAI) | 10 | Email+Slack (8h) |
| **Enterprise** | Custom ($5K–$15K+/mo) | Unlimited | Unlimited | Unlimited | Full + Spark engine | Unlimited | Dedicated (1h critical) |

> [!WARNING]
> **LLM API costs are your #1 risk.** A heavy Enterprise client can burn $500–$2,000/mo in Gemini/OpenAI API calls through AI triage, NL rules, chat, root cause analysis. You MUST meter AI token usage per tenant.

---

## 4. 🚪 Self-Serve Signup & Onboarding

> **Status:** ❌ BLOCKING — New clients can't sign up without manual admin intervention.

| # | Item | Status | Priority | Details |
|---|------|--------|----------|---------|
| O1 | **Public signup page** — Email + password + company name | ⬜ Pending | 🔴 Critical | Separate from authenticated app shell |
| O2 | **Email verification** — Verify email before granting access | ⬜ Pending | 🔴 Critical | SendGrid/SES integration; block login until verified |
| O3 | **Automatic tenant provisioning** — Create workspace on signup | ⬜ Pending | 🔴 Critical | Auto-create Tenant, default environment, assign tenant_admin role |
| O4 | **Extend onboarding wizard** — Include plan selection step | ⬜ Pending | 🟡 High | Existing `OnboardingWizard.tsx` needs: choose plan → connect → build → run flow |
| O5 | **Upgrade SMTP to transactional email service** | ⬜ Pending | 🟡 High | Gmail SMTP won't scale. Use SendGrid, Amazon SES, or Postmark |

---

## 5. 🏗️ Infrastructure & DevOps

> **Status:** Partially ready. Docker Compose and Helm charts exist, but no production cloud deployment.

### What Already Exists (✅)

| # | Item | Status | Details |
|---|------|--------|---------|
| I1 | Docker Compose stack (5 services) | ✅ Complete | PostgreSQL, Ollama, FastAPI, React/Nginx, Redis |
| I2 | Kubernetes Helm charts | ✅ Complete | Under `k8s/helm/aegis` — frontend, backend, Redis, DB templates |
| I3 | Alembic database migrations | ✅ Complete | 6+ migration scripts, `alembic upgrade head` at startup |

### What's Needed (⬜)

| # | Item | Status | Priority | Details |
|---|------|--------|----------|---------|
| I4 | **Managed Kubernetes cluster** (EKS/GKE/AKS) | ⬜ Pending | 🔴 Critical | Auto-scaling, load balancing, health checks |
| I5 | **Managed PostgreSQL** (RDS/Cloud SQL) | ⬜ Pending | 🔴 Critical | Multi-AZ, automated backups, PITR |
| I6 | **Managed Redis** (ElastiCache/Memorystore) | ⬜ Pending | 🔴 Critical | For session cache and schema metadata |
| I7 | **CDN for frontend** (CloudFront/Cloudflare) | ⬜ Pending | 🟡 High | Static asset caching, SSL termination, DDoS protection |
| I8 | **Domain + DNS + SSL** | ⬜ Pending | 🔴 Critical | Register domain, configure DNS, managed SSL certificates |
| I9 | **CI/CD pipeline** — Lint → test → build → deploy | ⬜ Pending | 🔴 Critical | GitHub Actions exists partially; needs staging + prod deployment |
| I10 | **Staging environment** | ⬜ Pending | 🟡 High | Mirror of production for pre-release testing |
| I11 | **Application monitoring** (Datadog/Grafana) | ⬜ Pending | 🟡 High | APM traces, error tracking, log aggregation |
| I12 | **External uptime monitoring** (UptimeRobot/Pingdom) | ⬜ Pending | 🟡 High | `/health` endpoint checks every 60 seconds |
| I13 | **Public status page** (statuspage.io or self-hosted) | ⬜ Pending | 🟡 Medium | Already have `/status` route — need external hosted page |

### Estimated Monthly Cloud Costs

| Component | Starter (5 clients) | Scale (50+ clients) |
|-----------|---------------------|---------------------|
| Kubernetes (3-node) | $300–$500 | $2,000–$5,000 |
| Managed PostgreSQL | $100–$200 | $500–$1,500 |
| Redis | $50–$100 | $200–$500 |
| LLM API (Gemini/OpenAI) | $200–$500 | $2,000–$10,000 |
| CDN + DNS + SSL | $20–$50 | $100–$300 |
| Monitoring | $100–$200 | $500–$1,500 |
| **Total** | **$770–$1,550/mo** | **$5,300–$18,800/mo** |

---

## 6. 📦 Product Feature Readiness

> **Status:** ✅ READY — 242 of 262 features are complete. Only Phase 12 (20 items) is pending.

### Completed Phases

| Phase | Items | Status | Highlights |
|-------|-------|--------|------------|
| Authentication & Security | 10/10 | ✅ All done | JWT, 2FA/TOTP, account lockout, remember me, API keys, AES-256 encryption, tenant isolation |
| Dashboard | 9/9 | ✅ All done | KPI tiles, sparkline charts, heatmap, quality score, bulk run, SLA breach indicator |
| Data Connections | 11/11 | ✅ All done | 10+ DB types (SQLite, PostgreSQL, Oracle, Snowflake, BigQuery, MySQL, Databricks, Azure, dbt, SFTP), SSH tunnels, PII masking |
| Validation Pipelines | 14/14 | ✅ All done | Multi-step wizard, column-level rules, format normalization, scheduling, dependency chains, audit log |
| AI Agent Playground | 11/11 | ✅ All done | Multi-LLM chat (Ollama/OpenAI/Gemini), WebSocket streaming, prompt templates, code editor, token cost tracking |
| Alerts & Webhooks | 14/14 | ✅ All done | Email, Slack, PagerDuty, Teams, OpsGenie; retry logic, digest mode, rate limiting, custom templates |
| System Health | 7/7 | ✅ All done | Real-time service checks, CPU/memory charts, log viewer, DB table stats, downtime notifications |
| Data Lineage | 7/7 | ✅ All done | Interactive graph, column-level lineage, impact analysis, SVG export |
| User Management | 8/8 | ✅ All done | RBAC (4 roles), invite flow, session management, activity audit, password strength |
| Backend / API | 12/12 | ✅ All done | Alembic migrations, pagination, soft delete, task queue, Redis caching, rate limiting, structured logging |
| New Features | 12/12 | ✅ All done | Scheduled reports, data profiling, diff viewer, GE/dbt import, multi-env, Slack bot, global search, onboarding, i18n |
| Next Gen Roadmap | 57/57 | ✅ All done | Quick wins, analytics, validation engine, integrations, AI enhancements, infrastructure, UX, security, mobile |
| Phase 6 — Enterprise Scale | 12/12 | ✅ All done | Auto-remediation, RAG chat, stream validation, dbt runner, data contracts, custom dashboard, multiplayer, i18n, GraphQL, IaC, tiered quotas |
| Phase 7 — Observability & Governance | 10/10 | ✅ All done | Incident Kanban, Jira/ServiceNow sync, status page, CLI + YAML contracts, auto-docs, ML monitors, RCA, field-level lineage, data catalog, PII tagging |
| Phase 8 — Format Normalization | 14/14 | ✅ All done | Date/timezone normalization, decimal/currency handling, string normalization, null equivalence, regex transforms, type coercion, format profiles |
| Phase 9 — Navigation Redesign | 13/13 | ✅ All done | 7-hub sidebar, sub-tabs, action-first home, task cards, deep links, guided tour rewrite |
| Phase 10 — AI Data Testing | 14/14 | ✅ All done | Column profiler, NL rule builder, drift detection, dbt test gen, mismatch advisor, synthetic data, freshness forecast |
| Phase 11 — AI Platform Gaps | 7/7 | ✅ All done | Incident auto-triage, docs copilot (RAG), alert dedup, AI executive summaries, coverage scorer, SQL optimizer, validation marketplace |
| UI Work Tracker | 13/13 | ✅ All done | Shadow system, dashboard redesign, chart upgrades, dark mode, skeleton loaders, SVG column mapper |

### Pending Phase

| Phase | Items | Status | Notes |
|-------|-------|--------|-------|
| Phase 12 — Metrics & Observability Intelligence | 0/20 | ⬜ Pending | Data Quality Score, MTTD/MTTR, rule effectiveness, business impact metrics, AI analytics, predictive forecasting |

> [!NOTE]
> Phase 12 is **not blocking** commercial launch. It's a nice-to-have that can be shipped post-launch as product updates to drive upgrade revenue and reduce churn.

---

## 7. 🎯 Marketing & Go-to-Market

> **Status:** ⬜ Not started — Needed before or at launch.

| # | Item | Status | Priority | Details |
|---|------|--------|----------|---------|
| M1 | **Landing page / marketing website** | ⬜ Pending | 🔴 Critical | Hero, features, pricing, social proof, CTA — separate from the app |
| M2 | **Pricing page** — Interactive tier comparison | ⬜ Pending | 🔴 Critical | Feature matrix, monthly/annual toggle |
| M3 | **Product demo video** (3 min) | ⬜ Pending | 🟡 High | Screen recording: connect → validate → AI diagnose → alert |
| M4 | **Blog content** (5 articles) | ⬜ Pending | 🟡 High | "Why we built Aegis", comparison posts, how-to guides |
| M5 | **Product Hunt launch** | ⬜ Pending | 🟡 Medium | Tagline, screenshots, demo GIF, maker comment |
| M6 | **Open-source the CLI** (`aegis-cli.py`) | ⬜ Pending | 🟡 Medium | Drives developer awareness and community adoption |
| M7 | **SEO foundation** | ⬜ Pending | 🟡 Medium | Meta tags, sitemap, target keywords: "data validation tool", "ETL testing" |
| M8 | **Sales deck** (10-slide pitch) | ⬜ Pending | 🟡 Medium | Problem → solution → demo → pricing → ROI → next steps |

### Competitive Positioning

| Competitor | Their Strength | Aegis Differentiator |
|-----------|---------------|---------------------|
| **Monte Carlo** | Market leader in data observability | Aegis has built-in AI triage, NL rule builder, format normalization — Monte Carlo doesn't auto-fix |
| **Great Expectations** | Open-source data validation standard | Aegis imports GE suites + adds AI testing, scheduling, incident management on top |
| **Soda** | Simple YAML data quality checks | Aegis has visual UI, AI chat, lineage, marketplace — far richer UX |
| **Informatica DQ** | Enterprise incumbent | Aegis is modern, AI-native, faster to deploy, 10x cheaper |
| **dbt Tests** | Native to dbt workflows | Aegis supports dbt AND adds cross-system reconciliation, real-time monitoring, AI diagnostics |

---

## 8. 🧑‍💼 Support & Operations

> **Status:** ⬜ Not started — Needed by first paying client.

| # | Item | Status | Priority | Details |
|---|------|--------|----------|---------|
| P1 | **Help center / knowledge base** | ⬜ Pending | 🟡 High | Docusaurus/Mintlify docs site with guides, API reference |
| P2 | **Support ticketing system** | ⬜ Pending | 🟡 High | Intercom, Zendesk, or Linear — with SLA tracking per tier |
| P3 | **On-call rotation** | ⬜ Pending | 🟡 High | PagerDuty/OpsGenie schedule + escalation policy |
| P4 | **Operational runbooks** | ⬜ Pending | 🟡 Medium | How to restart, restore from backup, debug common issues |
| P5 | **Product usage analytics** | ⬜ Pending | 🟡 Medium | Mixpanel/Amplitude for feature adoption, drop-off, time-to-value |
| P6 | **Customer feedback system** | ⬜ Pending | 🟡 Medium | Canny or ProductBoard for feature requests and roadmap voting |

### Proposed Support SLA by Tier

| Tier | Response Time | Channels | Named CSM |
|------|--------------|----------|-----------|
| Starter | 48h best-effort | Email, community forum | No |
| Professional | 8h (business hours) | Email, shared Slack channel | No |
| Enterprise | 1h critical / 4h high / 8h normal | Dedicated Slack, phone, video | Yes |

---

## 9. 📈 Financial Projections

### Year 1 Revenue Scenarios

| Metric | Conservative | Moderate | Aggressive |
|--------|-------------|----------|------------|
| Starter clients (end of Y1) | 15 | 40 | 80 |
| Pro clients (end of Y1) | 5 | 15 | 30 |
| Enterprise clients (end of Y1) | 1 | 3 | 8 |
| **MRR (end of Y1)** | **$14K** | **$47K** | **$130K** |
| **ARR (end of Y1)** | **$168K** | **$564K** | **$1.56M** |
| Infrastructure cost (monthly) | $2K | $6K | $15K |
| Gross Margin | ~86% | ~87% | ~88% |

### Key Metrics to Track

| Metric | What It Measures | Target |
|--------|-----------------|--------|
| MRR / ARR | Revenue | Growing month-over-month |
| CAC | Cost to acquire one client | Varies by channel |
| LTV | Lifetime revenue per client | > 3× CAC |
| Churn Rate | Monthly % who cancel | < 3% SMB, < 1% Enterprise |
| NRR | Expansion from existing clients | > 110% |
| Gross Margin | Revenue minus infrastructure | > 75% |
| Time-to-Value | Signup → first successful validation | < 30 minutes |

---

## 10. ⚠️ Top Risks

| # | Risk | Impact | Likelihood | Mitigation |
|---|------|--------|------------|------------|
| 1 | **LLM cost blowout** — Heavy client burns $2K/mo in API calls | High | Medium | Token quotas per tier, usage metering, offer Ollama self-hosted for Enterprise |
| 2 | **Security breach** — Client data exposed | Critical | Low | Pen test, secrets rotation, SOC 2, cyber insurance |
| 3 | **Trademark conflict** — "Aegis" is widely used | Medium | High | Legal search ASAP. Rebrand early if needed |
| 4 | **Client data loss** — No backup/restore | Critical | Low | Managed DB with automated backups, PITR, DR drills |
| 5 | **Single founder risk** — Bus factor = 1 | High | High | Document everything, hire engineer #2 early |
| 6 | **Feature creep** — Building Phase 12 instead of shipping | Medium | Medium | Ship MVP (Phase 1–11), iterate based on paying client feedback |
| 7 | **Pricing wrong** — Too cheap (bleeding money) or too expensive (no takers) | High | Medium | Validate with 3–5 beta clients before fixing pricing |

---

## 11. 🗓️ Launch Timeline

```
Week  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16
      ├──────┤                                              Phase 0: Security ✅ + Legal ⬜
            ├──────────┤                                    Phase 1: Billing + Signup + Landing Page
                  ├──────────┤                              Phase 2: Cloud Infra + CI/CD + Monitoring
                        ├──────────────┤                    Phase 3: Beta Program (3-5 clients)
                              ├──────────────┤              Phase 4: Enterprise Hardening
                                       ├──────────┤        Phase 5: Commercial Launch
                                                  ├──────► Phase 6: Scale (ongoing)
```

### Estimated Budget to Launch

| Category | One-Time Cost | Monthly Ongoing |
|----------|---------------|-----------------|
| Legal (attorney, trademark, insurance) | $2,000–$5,000 | $100–$200 |
| Cloud infrastructure | — | $800–$1,500 |
| Penetration test | $5,000–$10,000 | — |
| SOC 2 automation (Vanta/Drata) | — | $300–$500 |
| Domain + DNS + SSL | $50–$100 | $10 |
| Transactional email (SendGrid) | — | $20–$50 |
| Monitoring (Grafana Cloud free tier) | — | $0–$100 |
| Marketing (domain, hosting, tools) | $200–$500 | $50–$100 |
| **TOTAL** | **~$7K–$16K** | **~$1,300–$2,500/mo** |

---

## 12. 🎬 Recommended First Actions

| # | Action | Timeline | Why |
|---|--------|----------|-----|
| 1 | **Hire a SaaS attorney** — Draft ToS, Privacy Policy, SLA, DPA | This week | Legal docs are blocking — nothing can be sold without them |
| 2 | **Trademark search for "Aegis"** | This week | If there's a conflict, better to know now than after you've built branding |
| 3 | **Identify 3–5 beta clients** from your network | Week 1–2 | Free 90-day access in exchange for feedback + case study rights |
| 4 | **Start Stripe integration** | Week 2–3 | The engineering work for billing is the longest single task |
| 5 | **Choose cloud provider** and deploy staging environment | Week 2–3 | GCP if staying with Gemini; AWS for broadest Enterprise appeal |
| 6 | **Run `npm audit fix`** on frontend dependencies | Today | Quick win — fixes 2 of 3 npm vulnerabilities immediately |

---

> [!TIP]
> **The product is 92% complete (242/262 features).** What's missing isn't more features — it's the commercialization wrapper: billing, legal, infrastructure, and go-to-market. Focus 100% of effort on these gaps, NOT on building Phase 12. Ship what you have, iterate based on paying client feedback.
