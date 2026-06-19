# Executive Overview: Authentication Simplification

## The Update

To provide a cleaner, more consistent enterprise design, the login interface has been simplified to remove the default Google and Microsoft "social login" buttons. The user landing experience has been standardized to a corporate **email/password login** style.

* **Before:** The sign-in page displayed Google and Microsoft buttons alongside the email form.
* **After:** The login page presents a highly polished, unified sign-in flow optimized for enterprise deployment. You can view the new mockup at [00-login.png](file:///D:/AI-Agent/etl_agent_saas/design-exports/00-login.png).

---

## Business & Strategic Benefits

Standardizing on local credentials or formal enterprise single-sign-on (SSO) offers several key advantages for business clients and security compliance:

### 1. Enhanced Brand Consistency
For enterprise SaaS or on-premises tools, removing social networking branding (such as Google and Microsoft logos) maintains a highly professional, white-labeled appearance that aligns with corporate guidelines.

### 2. Localized Security Control
Aegis ETL implements advanced database-level protection rules (configured via [config.py](file:///D:/AI-Agent/etl_agent_saas/backend/app/core/config.py) and [.env](file:///D:/AI-Agent/etl_agent_saas/.env)) that apply globally:
* **Account Lockouts:** Prevents brute-force attacks by automatically locking an account for 30 minutes after 5 consecutive failed login attempts.
* **Session Controls:** Short-lived JWT access tokens (defaulting to 1 day) and 30-day "Remember Me" tokens ensure sessions expire according to corporate compliance requirements.

### 3. Out-of-the-Box Two-Factor Authentication (2FA)
Aegis ETL has native **TOTP (Time-Based One-Time Password)** support. 
* Users can set up 2FA directly inside their profile settings.
* It works with standard authenticator applications such as **Google Authenticator**, **Microsoft Authenticator**, or **Authy**.
* Once enabled, the login screen redirects to a secure 2FA verification step.

### 4. Operational Independence for On-Premise Deployments
Standard database credentials require **zero outbound internet connectivity**. In air-gapped data centers, this operational independence guarantees that user authentication is not subject to external API service outages or DNS resolution issues.
