# Architecture and Security Models

Dequa ETL supports three primary authentication options. Depending on your organization's infrastructure and network model, you can configure these options inside the main environment file ([.env.example](../../.env.example)).

> **Important Status Note:** Only **Local Credentials** (with native TOTP 2FA) is production-ready today. Social OAuth buttons are currently removed from `frontend/src/components/Login.tsx`, and the Enterprise OIDC `/sso/callback` endpoint in [`auth.py`](../../backend/app/api/v1/endpoints/auth.py) is a **placeholder mock stub** (not for production use).

---

## Comparison Matrix

| Feature | Local Credentials | Public OAuth 2.0 (Google / MS) | Enterprise SSO (OIDC) |
| :--- | :--- | :--- | :--- |
| **User Identity Source** | Local Database | Google Workspace / Outlook | Keycloak, Okta, Active Directory |
| **Internet Requirement** | **No** (Full offline / air-gapped) | **Yes** (Requires outbound APIs) | **No** (Can run entirely on intranet) |
| **Setup Complexity** | **None** (Default option) | **Low** (Configure client IDs/secrets) | **Medium** (Configure OIDC metadata) |
| **On-Premise Rating** | **Excellent** | **Fair** (Requires public internet) | **Best** (For enterprise compliance) |
| **MFA Support** | Native TOTP (Google Authenticator) | Handled by Google/Microsoft accounts | Handled by corporate identity provider |
| **New User Provisioning** | Manual (Administrators add users) | Creates inactive `VIEWER` request (admin approval required) | Placeholder stub — not for production |

---

## Detailed Model Breakdown

### 1. Local Credentials
In this model, user accounts are created by administrators within the platform. Passwords are securely hashed using `bcrypt` and stored inside the platform's SQL database ([models.py](../../backend/app/database/models.py)).
* **Security Strengths:** Complete control over login credentials; offline operation makes it immune to internet routing outages.
* **Best For:** Small teams, isolated private clouds, and highly secured network zones.

### 2. Social OAuth 2.0 (Google / Microsoft)
When configured, users can log in using their public Google or Microsoft accounts.
* **Integration Details:** The application redirects users to Google's or Microsoft's official login page. On successful login, the provider sends a validation code to our backend ([auth.py](../../backend/app/api/v1/endpoints/auth.py)), which retrieves the user's email and signs them in.
* **Auto-Provisioning:** If a new user logs in, the platform creates an **inactive** local account (`is_active=False`) with the `VIEWER` role requiring explicit administrator approval before access is granted.
* **Best For:** Small-to-medium SaaS deployments where users are already hosted on Google Workspace or Microsoft 365, and the server has outbound internet access. *(Note: Social login buttons are currently removed from `Login.tsx`.)*

### 3. Enterprise SSO (OpenID Connect / OIDC) — *Experimental / Placeholder*
> **Warning — Do Not Use in Production:** In the current codebase, `/sso/callback` (`backend/app/api/v1/endpoints/auth.py`) does **not** perform real OIDC token exchange or signature verification (it falls back to a mock identity). In addition, issued JWTs remain valid until expiry (`ACCESS_TOKEN_EXPIRE_MINUTES`, default 24h; or 30d with Remember Me), so revoking an employee in an external IdP does **not** instantly revoke active tokens. Complete OIDC discovery, code exchange, ID-token verification, and token revocation before enabling SSO in production.
