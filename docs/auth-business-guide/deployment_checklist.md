# Deployment & Configuration Checklist

This checklist is designed for system administrators, security officers, and devops engineers setting up the Dequa ETL Platform.

---

## 📋 Pre-Deployment Settings (All Environments)
Prior to deploying the application to staging or production, ensure the following core configurations are audited in the environment configuration ([.env.example](../../.env.example)):

- [ ] **Generate a Secure Secret Key:** Change the default key (`JWT_SECRET_KEY` is only a fallback when `SECRET_KEY` is unset; rotating `SECRET_KEY` invalidates existing `EncryptedJSON`/`EncryptedString` DB credentials):
  ```bash
  SECRET_KEY=generate_a_random_64_character_string_here
  ```
- [ ] **Set `LICENSE_SECRET` in Production:** Required when `ENVIRONMENT=production` (the backend exits on startup if left at the placeholder).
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

- [ ] Clear or omit the following variables in your `.env` file:
  * `GOOGLE_CLIENT_ID=`
  * `GOOGLE_CLIENT_SECRET=`
  * `MICROSOFT_CLIENT_ID=`
  * `MICROSOFT_CLIENT_SECRET=`
  * `SSO_OIDC_ISSUER_URL=`
- [ ] Deploy backend and frontend containers.
- [ ] Sign in with the initial admin credentials and provision new users via the **Settings > Users** panel in the app.

---

## 🏢 Option B: Corporate OIDC Single Sign-On (SSO) — *Placeholder / Not Production-Ready*
> **Warning:** `/sso/callback` is currently a mock stub in `backend/app/api/v1/endpoints/auth.py` and does not validate OIDC tokens. Do not enable this in production until real OIDC token exchange and signature verification are implemented.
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
> **Note:** Social login buttons are currently removed from `frontend/src/components/Login.tsx`. Setting these environment variables alone will not display login buttons until UI buttons are re-added.
If you decide to re-enable Google or Microsoft social logins:

- [ ] Create credentials in the provider developer portals:
  * **Google:** Register a new Web App in the [Google Cloud Console](https://console.cloud.google.com/) and whitelist `https://api.yourdomain.com/api/v1/auth/google/callback` as an Authorized Redirect URI.
  * **Microsoft:** Register an app in the [Azure App Registrations](https://portal.azure.com/) portal and set redirect URI to `https://api.yourdomain.com/api/v1/auth/microsoft/callback`.
- [ ] Input the credentials in your `.env` file:
  ```bash
  GOOGLE_CLIENT_ID=your_id.apps.googleusercontent.com
  GOOGLE_CLIENT_SECRET=your_secret
  MICROSOFT_CLIENT_ID=your-guid-id
  MICROSOFT_CLIENT_SECRET=your-secret-value
  ```
