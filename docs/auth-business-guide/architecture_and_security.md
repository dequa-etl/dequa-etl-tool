# Architecture and Security Models

Aegis ETL supports three primary authentication options. Depending on your organization's infrastructure and network model, you can configure these options inside the main environment file ([.env](file:///D:/AI-Agent/etl_agent_saas/.env)).

---

## Comparison Matrix

| Feature | Local Credentials | Public OAuth 2.0 (Google / MS) | Enterprise SSO (OIDC) |
| :--- | :--- | :--- | :--- |
| **User Identity Source** | Local Database | Google Workspace / Outlook | Keycloak, Okta, Active Directory |
| **Internet Requirement** | **No** (Full offline / air-gapped) | **Yes** (Requires outbound APIs) | **No** (Can run entirely on intranet) |
| **Setup Complexity** | **None** (Default option) | **Low** (Configure client IDs/secrets) | **Medium** (Configure OIDC metadata) |
| **On-Premise Rating** | **Excellent** | **Fair** (Requires public internet) | **Best** (For enterprise compliance) |
| **MFA Support** | Native TOTP (Google Authenticator) | Handled by Google/Microsoft accounts | Handled by corporate identity provider |
| **New User Provisioning** | Manual (Administrators add users) | Auto-creates on first successful login | Auto-creates on first successful login |

---

## Detailed Model Breakdown

### 1. Local Credentials
In this model, user accounts are created by administrators within the platform. Passwords are securely hashed using `bcrypt` and stored inside the platform's SQL database ([models.py](file:///D:/AI-Agent/etl_agent_saas/backend/app/database/models.py)).
* **Security Strengths:** Complete control over login credentials; offline operation makes it immune to internet routing outages.
* **Best For:** Small teams, isolated private clouds, and highly secured network zones.

### 2. Social OAuth 2.0 (Google / Microsoft)
When configured, users can log in using their public Google or Microsoft accounts.
* **Integration Details:** The application redirects users to Google's or Microsoft's official login page. On successful login, the provider sends a validation code to our backend ([auth.py](file:///D:/AI-Agent/etl_agent_saas/backend/app/api/v1/endpoints/auth.py)), which retrieves the user's email and signs them in.
* **Auto-Provisioning:** If a new corporate user logs in, the platform auto-provisions a new local account with the `DATA_ENGINEER` role under the default tenant.
* **Best For:** Small-to-medium SaaS deployments where users are already hosted on Google Workspace or Microsoft 365, and the server has outbound internet access.

### 3. Enterprise SSO (OpenID Connect / OIDC)
For true enterprise grade deployments, Aegis ETL integrates with open protocols like OpenID Connect (OIDC).
* **Integration Details:** By setting the `SSO_OIDC_ISSUER_URL`, the application integrates with identity gateways such as Okta, Keycloak, Ping Identity, or Azure AD.
* **Security Strengths:** Centralized credential management. If an employee leaves the company, revoking their account in the central directory instantly blocks access to Aegis ETL.
* **Best For:** Mid-to-large enterprises deploying on-premises or in a private cloud who mandate single sign-on compliance.
