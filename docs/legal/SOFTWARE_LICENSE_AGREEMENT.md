# Dequa ETL — Software License Agreement (Draft Template)

> **Open-Source Scope Notice:** This repository (`dequa-etl/dequa-etl-tool`) is licensed solely under the root [**Apache-2.0 License**](../../LICENSE). The draft terms below apply **only** to separately distributed proprietary Enterprise artifacts or commercial agreements executed with an incorporated legal entity. **This document is a draft template — not a binding agreement — and requires legal counsel review, a real legal entity name, registered address, and effective date before commercial use.**

**Draft Date: July 10, 2026 (Placeholder)**

This Software License Agreement ("Agreement") governs the on-premise, self-hosted deployment of the Dequa ETL platform (the "Software"). It applies whenever Dequa ETL is installed and run on Customer-controlled infrastructure under a license key, as distinct from the cloud-hosted SaaS subscription covered by the [Terms of Service](TERMS_OF_SERVICE.md). Where a signed Order Form or enterprise agreement conflicts with this Agreement, the signed agreement controls.

---

## 1. Parties & Definitions

* **"Licensor"** means Dequa ETL and its affiliates.
* **"Customer"** means the individual or entity that activates a License Key, and its authorized employees and contractors.
* **"License Key"** means the cryptographically signed activation code issued by Licensor that unlocks the Software for a specific Customer, tier, seat count, and term.
* **"Instance"** means a single deployment of the Software (e.g., one Docker Compose stack or Kubernetes namespace) activated by a License Key.
* **"Documentation"** means the installation guides, API references, and admin guides Licensor makes available for the Software.

---

## 2. License Grant

Subject to Customer's compliance with this Agreement and payment of applicable fees, Licensor grants Customer a non-exclusive, non-transferable, non-sublicensable license to install, run, and use the Software on Customer's own infrastructure, solely for Customer's internal business operations, limited to:

* The **License Tier** activated by the License Key (`team` or `enterprise`), which determines available features and integrations;
* The **maximum user seat count** (`max_users`) encoded in the License Key;
* The **license term**, after which the License Key expires unless renewed.

Licensor reserves all rights not expressly granted. No source code is licensed or delivered under this Agreement; the Software is provided as container images and compiled/bundled artifacts only.

---

## 3. License Keys & Activation

* A License Key is tied to the Instance on which it is first activated via the admin Setup Wizard or License settings page, and is not valid for use across multiple unaffiliated Instances without a separate key for each.
* **Seat enforcement:** Customer shall not create or maintain active user accounts exceeding the `max_users` value encoded in the License Key.
* **Expiry enforcement:** Upon expiry of the license term, the Software will restrict state-changing operations tenant-wide (read access, authentication, and license renewal endpoints remain available) until a valid renewal key is activated. This is a technical enforcement mechanism, not a limitation on Customer's data ownership rights under Section 6.
* **Trial keys:** Instances not yet activated with a paid License Key operate under a time-limited trial tier with reduced seat limits, as reflected in the Software's default configuration.
* Customer shall not attempt to bypass, patch, or circumvent License Key validation, seat limits, or expiry enforcement.

---

## 4. Restrictions

Customer shall not, and shall not permit any third party to:

* Reverse engineer, decompile, or disassemble the Software's binary or container images, except to the extent such restriction is prohibited by applicable law;
* Resell, sublicense, rent, lease, or use the Software to provide a hosted service to third parties without Licensor's prior written consent;
* Remove or obscure any proprietary notices in the Software or Documentation;
* Share a single License Key across Instances belonging to separate corporate entities, or exceed the seat/tier limits encoded in the License Key, without upgrading;
* Use the Software to process data in violation of applicable law.

---

## 5. Support & Maintenance

* Support entitlements (response times, channels, named CSM) are determined by Customer's active tier and any support add-on purchased, as described in the [Service Level Agreement](SERVICE_LEVEL_AGREEMENT.md) support-tier table. The uptime commitments in that SLA apply only to Licensor-hosted SaaS deployments; for self-hosted Instances, Licensor's obligation is limited to support response times, not Instance uptime, which is Customer's responsibility as operator of its own infrastructure.
* Software updates (container image releases, security patches) are made available to Customer for the duration of an active license term. Licensor is not obligated to backport fixes to expired or unsupported versions.

---

## 6. Customer Data Ownership

Customer retains all right, title, and interest in the data it processes, queries, or stores using the Software ("Customer Data"). Because the Software is self-hosted, Licensor does not have access to Customer Data at rest and has no obligation to return or delete it, as Customer controls the infrastructure and database at all times.

---

## 7. Fees & Renewal

* License fees are as set out in the applicable Order Form or the pricing published to Customer at the time of purchase, and are due in advance of the license term.
* Unless otherwise agreed in writing, License Keys do not auto-renew; Customer must activate a new License Key before or promptly after expiry to restore full functionality per Section 3.
* Fees are non-refundable except as required by law or expressly agreed in an Order Form.

---

## 8. Disclaimer of Warranties

THE SOFTWARE IS PROVIDED "AS IS" WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT. LICENSOR DOES NOT WARRANT THAT THE SOFTWARE WILL BE ERROR-FREE OR THAT ITS OPERATION WILL BE UNINTERRUPTED, AS CUSTOMER CONTROLS THE HOSTING ENVIRONMENT.

---

## 9. Limitation of Liability

IN NO EVENT SHALL LICENSOR, ITS DIRECTORS, OR EMPLOYEES BE LIABLE FOR ANY INDIRECT, SPECIAL, INCIDENTAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, INCLUDING LOSS OF PROFITS OR DATA LOSS, ARISING FROM CUSTOMER'S USE OF THE SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE. LICENSOR'S AGGREGATE LIABILITY SHALL NOT EXCEED THE TOTAL LICENSE FEES PAID BY CUSTOMER IN THE TWELVE (12) MONTHS PRECEDING THE CLAIM.

---

## 10. Term & Termination

* This Agreement remains in effect for as long as Customer holds an active or expired-but-unrenewed License Key.
* Licensor may terminate this Agreement immediately upon Customer's material breach, including circumvention of License Key enforcement under Section 3.
* Upon termination, Customer shall cease using the Software and destroy any License Keys in its possession. Sections 4, 6, 8, 9, and 11 survive termination.

---

## 11. Governing Law & Dispute Resolution

This Agreement shall be governed by and construed in accordance with the laws of the State of Delaware, without regard to conflicts of law principles. Any dispute arising out of or relating to this Agreement shall be resolved exclusively through binding arbitration in Wilmington, Delaware.

---

## 12. Contact

Questions about licensing or to request a quote: `licensing@dequa-etl.io`
Security issues: `security@dequa-etl.io`
