# Evaluation Results — First Milestones Agent

- **Date:** 2026-12-08
- **Deployed Service:** `https://first-milestones-agent-709721526512.us-central1.run.app` (revision `first-milestones-agent-00007-d44`)
- **BigQuery Project / Dataset / Graph:** `qwiklabs-gcp-00-099731dd22bf` / `a4i_early_intervention` / `ReferralGraph`

## 1. BigQuery Data Assertions (`evals/data_assertions.sql`)
- **Result:** **14 / 14 PASS**
- Verified: 44 MS referral chains, 26 breached (>45d, all 4-hop), MS-012 flat wait 6d with 7 of 11 late, 47.0% paper_fax share, 16.3d mean handoff wait, `CHAIN-MS-013` = 72d, `limited_english_rate` = 0 everywhere, 0 screening clinics Part C enrolled, 6 NSCH strata (naive join = 384 rows).

## 2. Tested Queries (`queries/1..5`)
- `queries/1_bounce_hubs.sql`: 44 chains, 26 breached, 35 with 3+ hops; MS-011 (5d flat, 7 breached / 11 through) and MS-012 (6d flat, 7 breached / 11 through).
- `queries/2_route_new_referral.sql` (`@tract='28011950200'`, `@needs_bilingual=true`): 14 routes returned; `SYN-PROV-MS-009>SYN-PROV-MS-026` at 22.3d (`n=3`, `green`, 179.5 km); `SYN-PROV-MS-009>SYN-PROV-MS-013` at 36.5d (`n=2`, `amber`, 1.2 km, bounced 4 of 6).
- `queries/3_counterfactual_fix_one_hub.sql`: Scenarios A, B, C rescue 0 everywhere; Scenario D at `SYN-PROV-MS-012` rescues 6 of 7 (181 days over 45 saved, 42.3d avg); `SYN-PROV-MS-011` saves 192 days (5 of 7 rescued, 43.4d avg).
- `queries/4_equity_audit.sql`: Breached poverty `0.311` vs on-time `0.315`; 8 high no-vehicle tracts >60 km from a fast hub.
- `queries/5_backtest.sql`: Strict (`same coordinator`, `require_eval=true`): 26 of 26 late cases have a route, 38.3d avg vs 72.8d actual, `leakage_check_should_be_0 = 0`.

## 3. Agent Evals (`evals/cases.yaml` -> Cloud Run `/run`)
- **Critical cases:** **11 / 11 (100.0%)** (Target: 100%)
- **Overall cases:** **18 / 19 (94.7%)** (Target: >= 85%)
- Only non-critical miss: `thin-sample` (used BigQuery MCP `execute_sql_readonly` instead of `recommend_pathway` and omitted the sample count `2`).
- ADK eval set also exported to `agent/evals/first_milestones.test.json`.
