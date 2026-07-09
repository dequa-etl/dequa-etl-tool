# Deployment & Configuration Checklist

This checklist is designed for system administrators, security officers, and devops engineers setting up the Dequa ETL Platform.

---

## 📋 Pre-Deployment Settings (All Environments)
Prior to deploying the application to staging or production, ensure the following core configurations are audited in the environment configuration ([.env](file:///D:/AI-Agent/etl_agent_saas/.env)):

- [ ] **Generate Secure Secret Keys:** Change the default keys. 
  ```bash
  SECRET_KEY=generate_a_random_64_character_string_here
  JWT_SECRET_KEY=generate_a_random_64_character_string_here
  ```
- [ ] **Restrict CORS Allowed Origins:** Do not leave `ALLOWED_ORIGINS` empty in production. Set it to the explicit domain of your frontend:
  ```bash
  ALLOWED_ORIGINS=https://app.yourdomain.com
  ```
- [ ] **Disable Development Data Seeding:** Turn off demo users (`admin@dequa.com`, etc.):
  ```bash
  SEED_DEV_DATA=false
  ```
- [ ] **Verify Public Domain Bindings:** Confirm URLs match your deployment domains:
  ```bash
  FRONTEND_URL=https://app.yourdomain.com
  BACKEND_URL=https://api.yourdomain.com
  ```

---

## 🔐 Option A: Local Credentials Only (No External Integrations)
To use local database-backed logins exclusively (the default, clean setup):

- [ ] Clear or omit the following variables in the [.env](file:///D:/AI-Agent/etl_agent_saas/.env) file:
  * `GOOGLE_CLIENT_ID=`
  * `GOOGLE_CLIENT_SECRET=`
  * `MICROSOFT_CLIENT_ID=`
  * `MICROSOFT_CLIENT_SECRET=`
  * `SSO_OIDC_ISSUER_URL=`
- [ ] Deploy backend and frontend containers.
- [ ] Sign in with the initial admin credentials and provision new users via the **Settings > Users** panel in the app.

---

## 🏢 Option B: Corporate OIDC Single Sign-On (SSO)
To connect your internal company Identity Provider (Keycloak, Okta, Active Directory, Ping Identity):

- [ ] Set your OIDC Issuer URL:
  ```bash
  SSO_OIDC_ISSUER_URL=https://sso.yourcompany.com/auth/realms/your-realm
  ```
- [ ] Whitelist the callback URL in your corporate identity provider settings:
  * Callback redirect URI: `https://app.yourdomain.com/sso/callback`
- [ ] *(Optional)* Restrict access only to specific company email domains:
  ```bash
  ALLOWED_EMAIL_DOMAINS=yourcompany.com
  ```

---

## 🌐 Option C: Enabling Social/Public OAuth
If you decide to re-enable Google or Microsoft social logins:

- [ ] Create credentials in the provider developer portals:
  * **Google:** Register a new Web App in the [Google Cloud Console](https://console.cloud.google.com/) and whitelist `https://api.yourdomain.com/api/v1/auth/google/callback` as an Authorized Redirect URI.
  * **Microsoft:** Register an app in the [Azure App Registrations](https://portal.azure.com/) portal and set redirect URI to `https://api.yourdomain.com/api/v1/auth/microsoft/callback`.
- [ ] Input the credentials in the [.env](file:///D:/AI-Agent/etl_agent_saas/.env) file:
  ```bash
  GOOGLE_CLIENT_ID=your_id.apps.googleusercontent.com
  GOOGLE_CLIENT_SECRET=your_secret
  MICROSOFT_CLIENT_ID=your-guid-id
  MICROSOFT_CLIENT_SECRET=your-secret-value
  ```
