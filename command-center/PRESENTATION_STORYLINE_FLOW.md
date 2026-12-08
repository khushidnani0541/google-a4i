# Presentation Storyline Flow — How to Run Your Team Lead's 5-Screen Demo on the Current App

This guide maps your team lead's 5-screen presentation storyline directly onto the current **First Milestones — Mississippi First Steps** platform in plain language.

---

## 1. Quick Snapshot: How Closely Does the Current App Match?

- **Tab 6 Dev Docs Hidden:** Already done. All engineering briefs live exclusively in separate `.md` files outside the UI.
- **Live ADK Mode by Default:** Already done. The frontend talks directly to `/api/*` with zero Mock/Live toggle clutter; setting `ADK_AGENT_PIPELINE_URL` in `.env` connects the live Python ADK pipeline automatically.
- **Plain Language + Hover Tooltips:** Done. All database column names (`paper_fax`, `poverty_rate`, `audit_*`, `SYN-PROV-MS-*`, etc.) are replaced with human-friendly names, and extra explanations now appear only when hovering over buttons, dropdowns, or `?` hints.
- **All 5 Storyline Beats Work Live:** Every single moment in your team lead's story (Mateo's Smart Fax extraction -> Coordinator Queue showing Mateo & Lisa -> Mateo's scored routes & bilingual family note -> Lisa's 1-click mid-journey rescue -> Tom's 4-hop bounce & 1-click Hub 012 digitization + Fairness Audit) runs end-to-end right now.

---

## 2. Step-by-Step Presentation Flow on the Current Platform (Under 3 Minutes)

### Step 1 — Smart Fax Scan (`01. Referral Intake` -> Click `Smart Fax Scan`)
- **Storyline goal:** Show a pediatrician's referral fax turning into a validated, complete case in seconds instead of sitting in a 16-day fax pile.
- **What to click on screen:**
  1. Start on **`01. Referral Intake`** and click **`Smart Fax Scan`** at the top right of the form card.
  2. Show Mateo's inbound referral packet and click **`Extract & Validate Fax`**.
  3. Point out that Mateo's key details (**Spanish · Medicaid · Speech · No Family Car**) are instantly verified and checked for missing items before entering the queue, then click **`Submit & Find Routes`**.

### Step 2 — Coordinator Queue (`04. Case Queue`)
- **Storyline goal:** Show a clean single inbox with **Mateo R.** (Fresh · Day 1) right alongside **Lisa M.** (Slipping · burned 37 days at Stop 3, projected Day 54 breach).
- **What to click on screen:**
  1. Click **`04. Case Queue`** in the left sidebar.
  2. Point to the top two rows in the **Coordinator Queue**:
     - **Mateo R.** — *Fresh · Day 1/45* (ready to route).
     - **Lisa M.** — *Slipping at Stop 3 (Magnolia Center) · Projected Day 54 breach* because her paper fax stalled at an English-only clinic.
  3. Each row has a single clear action button on the right to route or rescue the child.

### Step 3 — Route Fresh Case (`02. Route Case`)
- **Storyline goal:** Anticipate delays before they happen for Mateo, compare scored routes against the blocked fax bounce, and generate the bilingual family note.
- **What to click on screen:**
  1. Click **`02. Route Case`** (or click **`Open`** on Mateo's row in the Queue).
  2. Highlight the verified requirements strip at the top: **Spanish ✔ · Medicaid ✔ · Part C ✔ · Ride Support ✔**.
  3. Contrast the crimson **Blocked Old Paper-Fax Path** (4 stops, mid-journey bounce past 45 days) against **Option A** (**Score 93 · ~25–30 Days** via *Yazoo Bilingual Eval Center* + scheduled Medicaid ride).
  4. Click **`Approve & Send`** on Option A to open the **English & Español Family Action Note** modal.

### Step 4 — Mid-Journey Rescue (`04. Case Queue` -> Lisa M.'s Row)
- **Storyline goal:** Stop an active bounce for **Lisa M.**, who has already burned weeks waiting at Stop 3, comparing *Do Nothing (Day 54 🔴)* vs *1-Click Re-Route (Day 34 🟢)*.
- **What to click on screen:**
  1. Return to **`04. Case Queue`** and focus on **Lisa M.** (*Stop 3 · Magnolia Developmental Center · Projected Day 54 Breach*).
  2. Hover over her **`Re-Route (34d)`** button to show the tooltip comparing *Do Nothing (Day 54 breach)* vs *Digital Re-Route to Yazoo Bilingual Center (Day 34 — saves 20 days)*.
  3. Click **`Re-Route (34d)`** once — Lisa's status immediately turns green (**Day 34 · Saved 20d · On Track**).

### Step 5 — Counterfactual Collapse, Hub 012 Digitization & Fairness Audit (`04. Case Queue`, `03. What-If Lab` & `05. Bottleneck & Equity`)
- **Storyline goal:** Show Tom's old 4-stop 73-day fax bounce, flip one regional switch ("Digitize Delta Intake Hub") to lift on-time compliance across the district, and close with the Post-Routing Fairness Audit.
- **What to click on screen:**
  1. Scroll down slightly on **`04. Case Queue`** to **Past Referral Journeys** and click **`Tom H. · 73d`** to show the visual 4-stop paper-fax bounce that our 25-day digital route collapses.
  2. Click **`03. What-If Lab`** -> **`Regional Upgrades`**, and toggle **`Digitize Delta Regional Intake Hub (Paper Fax -> Digital Portal)`** (plus Bilingual Specialist) to show district on-time compliance jumping from **40.9% -> 77.3%** (and **88.6%** with the mobile van) while saving **410+ child-days**.
  3. Click **`05. Bottleneck & Equity`** to show why standard waitlist views missed *Delta Regional Intake Hub* (9 of 11 late cases triggered upstream) and confirm in the **Post-Routing Fairness Audit** that high-poverty, car-free families gain the biggest wait-time drop (**68.4d -> 25.8d**) while race/ethnicity data is never used as a routing input.
