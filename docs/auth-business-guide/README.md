# Aegis ETL Platform — Authentication Guide for Business Stakeholders

This directory contains a suite of business-oriented documentation detailing the authentication strategies, options, and security considerations for the Aegis ETL Platform. It is designed to help business decision-makers, product managers, and security officers evaluate the platform's security controls and choose the right authentication model for their deployment.

1. **[Interactive Presentation Slideshow](file:///D:/AI-Agent/etl_agent_saas/docs/auth-business-guide/presentation.html)**
   * A clean, interactive slide deck that runs fully offline. Best for presenting to business stakeholders and security officers.

2. **[Executive Overview](file:///D:/AI-Agent/etl_agent_saas/docs/auth-business-guide/executive_overview.md)**
   * Summary of the login experience update (transitioning to a clean corporate login interface).
   * Key business benefits of standardizing credentials.
   * Overview of core user security controls (e.g., Two-Factor Authentication).

3. **[Architecture and Security Models](file:///D:/AI-Agent/etl_agent_saas/docs/auth-business-guide/architecture_and_security.md)**
   * Comparison matrix of the three supported models: Local Credentials, Social OAuth 2.0 (Google/Microsoft), and Enterprise OIDC SSO (Single Sign-On).
   * Security, network requirements, and user provisioning details for each model.
   * Air-gapped and isolated local network deployment compatibility.

4. **[Deployment & Configuration Checklist](file:///D:/AI-Agent/etl_agent_saas/docs/auth-business-guide/deployment_checklist.md)**
   * Action items for system administrators and security engineers to configure authentication.
   * Simplified guide to setting up Google, Microsoft, and Enterprise OIDC SSO profiles.

5. **[Client Installation Guide](file:///D:/AI-Agent/etl_agent_saas/docs/auth-business-guide/installation_guide.md)**
   * Comprehensive guide to deploying the entire platform at a client site.
   * Includes specs, hardware needs, Docker Compose single-host, and Kubernetes cluster steps.

---

## Accessing Files & References

* **Current Login UI Mockup:** View the updated login screen showing the simplified corporate design at [00-login.png](file:///D:/AI-Agent/etl_agent_saas/design-exports/00-login.png).
* **Vite Frontend Entrypoint:** [Login.tsx](file:///D:/AI-Agent/etl_agent_saas/frontend/src/components/Login.tsx) manages the credentials-first interface.
* **FastAPI Backend Entrypoint:** [auth.py](file:///D:/AI-Agent/etl_agent_saas/backend/app/api/v1/endpoints/auth.py) implements the security, JWT, and OAuth controllers.
