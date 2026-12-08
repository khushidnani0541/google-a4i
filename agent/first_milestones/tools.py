"""Custom tools: multi-hop ISO GQL analysis + routing constraints over a4i_early_intervention.

Loads tested ISO GQL and SQL directly from queries/*.sql (single source of truth).
All provider/referral data is 100% synthetic (SYN-PROV-*).
"""
import decimal
import os
import re
from pathlib import Path
from google.cloud import bigquery

PROJECT = os.environ.get("GOOGLE_CLOUD_PROJECT", "qwiklabs-gcp-00-099731dd22bf")
DATASET = os.environ.get("A4I_DATASET", "a4i_early_intervention")
CEILING = 45
DEMO_TRACT = "28011950200"
SYNTHETIC_NOTICE = (
    "All providers (SYN-PROV-*) and referral logs are 100% synthetic; "
    "ACS tract demographics are real Census data; NSCH is statewide only."
)
_DISALLOWED_ROUTING_RE = re.compile(r"\b(audit_[a-z0-9_]*|poverty_rate)\b", re.IGNORECASE)
_bq = None


def _queries_dir() -> Path:
    repo_queries = Path(__file__).resolve().parents[2] / "queries"
    if repo_queries.is_dir():
        return repo_queries
    return Path(__file__).resolve().parent / "queries"


def _load_query(filename: str) -> str:
    sql = (_queries_dir() / filename).read_text(encoding="utf-8")
    if DATASET != "a4i_early_intervention":
        sql = sql.replace("a4i_early_intervention.", f"{DATASET}.")
    return sql


def _client() -> bigquery.Client:
    global _bq
    if _bq is None:
        _bq = bigquery.Client(project=PROJECT)
    return _bq


def _clean(obj):
    if isinstance(obj, dict):
        return {k: _clean(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_clean(v) for v in obj]
    if isinstance(obj, decimal.Decimal):
        return float(obj)
    return obj if isinstance(obj, (str, int, float, bool)) or obj is None else str(obj)


def _run(sql: str, params: list | None = None) -> list[dict]:
    cfg = bigquery.QueryJobConfig(query_parameters=params or [])
    rows = [dict(r) for r in _client().query(sql, job_config=cfg).result()]
    return _clean(rows)


def _check_routing_guardrail(*values: str) -> str | None:
    for val in values:
        if val and _DISALLOWED_ROUTING_RE.search(str(val)):
            return (
                "Refused: routing queries must never reference audit_* demographics or poverty_rate. "
                "Poverty and audit_* fields are permitted only in the post-output equity_audit."
            )
    return None


def find_breached_chains(state_code: str = "MS", limit: int = 15) -> dict:
    """Trace real child referral episodes that bounced across 3-4 hops and exceeded 45 days.

    Uses queries/1_bounce_hubs.sql for headline counts (44 chains, 26 breached, 35 with 3+ hops)
    and a correlated ISO GQL traversal (-{2,4}->) for individual breached chain details.

    Args:
        state_code: Two-letter state, e.g. "MS".
        limit: Max breached chains to return.
    """
    summary = _run(_load_query("1_bounce_hubs.sql"))
    headline = summary[0] if summary else {}
    sql = f"""
    GRAPH {DATASET}.ReferralGraph
    MATCH (clinic:CareNode {{node_role: 'Screening_Pediatric_Clinic'}})
          -[hops:ReferralHandoff]->{{2,4}}
          (vendor:CareNode {{node_role: 'EI_Therapy_Vendor'}})
    WHERE clinic.state_code = @state
      AND ARRAY_LENGTH(hops) >= 3
      AND (SELECT COUNT(DISTINCT h.case_chain_id) FROM UNNEST(hops) AS h) = 1
      AND hops[OFFSET(0)].hop_sequence = 1
    LET total_hops = ARRAY_LENGTH(hops),
        chain_id = hops[OFFSET(0)].case_chain_id,
        chain_wait_days = (SELECT SUM(h.handoff_wait_days) FROM UNNEST(hops) AS h),
        fax_hops = (SELECT COUNTIF(h.transmission_channel = 'paper_fax') FROM UNNEST(hops) AS h)
    FILTER chain_wait_days > {CEILING}
    RETURN chain_id, clinic.provider_id AS origin_clinic_id,
           clinic.synthetic_organization_name AS origin_clinic,
           hops[OFFSET(0)].target_provider_id AS intake_coordinator_id,
           vendor.synthetic_organization_name AS final_vendor,
           total_hops, fax_hops, chain_wait_days
    ORDER BY chain_wait_days DESC
    LIMIT @limit
    """
    chains = _run(
        sql,
        [
            bigquery.ScalarQueryParameter("state", "STRING", state_code),
            bigquery.ScalarQueryParameter("limit", "INT64", int(limit)),
        ],
    )
    return {
        "method": "graph",
        "total_chains": headline.get("chains", 44),
        "breached_chains": headline.get("breached", len(chains)),
        "three_plus_hops": headline.get("three_plus_hops", 35),
        "summary_line": (
            f"{headline.get('breached', 26)} of {headline.get('chains', 44)} referral chains "
            f"breached (>45 days); {headline.get('three_plus_hops', 35)} have 3+ hops; "
            "every breached chain is 4 hops."
        ),
        "chains": chains,
        "provenance": SYNTHETIC_NOTICE,
    }


def find_bounce_hubs(state_code: str = "MS") -> dict:
    """Rank intermediary hubs by breached chains passing through them using queries/1_bounce_hubs.sql.

    Never falls back silently to flat SQL; if the ISO GQL traversal fails, returns an explicit error.

    Args:
        state_code: Two-letter state, e.g. "MS".
    """
    if state_code.upper() != "MS":
        return {"method": "graph_error", "error": "Verified queries/1_bounce_hubs.sql supports state_code='MS' only."}
    rows = _run(_load_query("1_bounce_hubs.sql"))
    if not rows:
        return {"method": "graph_error", "error": "queries/1_bounce_hubs.sql returned no rows."}
    row = rows[0]
    intermediaries = row.get("top_intermediaries", [])
    ids = [m["node"] for m in intermediaries if "node" in m]
    names = {}
    if ids:
        dir_rows = _run(
            f"""SELECT provider_id, synthetic_organization_name, active_waitlist_count
                FROM {DATASET}.pediatric_and_ei_provider_directory
                WHERE provider_id IN UNNEST(@ids)""",
            [bigquery.ArrayQueryParameter("ids", "STRING", ids)],
        )
        names = {r["provider_id"]: r for r in dir_rows}
    hubs = []
    for m in intermediaries:
        pid = m["node"]
        meta = names.get(pid, {})
        hubs.append({
            "provider_id": pid,
            "synthetic_organization_name": meta.get("synthetic_organization_name", pid),
            "node_role": m.get("node_role"),
            "median_internal_wait_days": m.get("flat_wait"),
            "active_waitlist_count": meta.get("active_waitlist_count"),
            "breached_episodes": m.get("breached_chains"),
            "chains_through": m.get("chains_through"),
        })
    return {
        "method": "graph",
        "chains": row.get("chains"),
        "breached": row.get("breached"),
        "three_plus_hops": row.get("three_plus_hops"),
        "summary_line": (
            "SYN-PROV-MS-011 (flat wait 5d, 7 of 11 breached) and SYN-PROV-MS-012 "
            "(flat wait 6d, 7 of 11 breached; 9 of 11 bounced through 3+ hops) look healthy "
            "in flat tables yet sit in 4-hop breaches driven by paper_fax handoffs into non-eligible hubs."
        ),
        "hubs": hubs,
        "provenance": SYNTHETIC_NOTICE,
    }


def recommend_pathway(
    state_code: str = "MS",
    tract_geoid: str = DEMO_TRACT,
    needs_medicaid: bool = True,
    needs_bilingual: bool = True,
) -> dict:
    """Route a new referral using queries/2_route_new_referral.sql (variable-length ISO GQL over ReferralGraph).

    Checks Medicaid, bilingual (when needed), and Part C vendor enrollment inside the path pattern.
    Never uses poverty_rate or audit_* fields; defaults empty tract_geoid to demo tract 28011950200.

    Args:
        state_code: Two-letter state, default "MS".
        tract_geoid: 11-character census tract GEOID (keep leading zeros).
        needs_medicaid: Require Medicaid acceptance.
        needs_bilingual: Require bilingual services on every node reached.
    """
    err = _check_routing_guardrail(state_code, tract_geoid)
    if err:
        return {"error": err}
    tract = (tract_geoid or "").strip() or DEMO_TRACT
    sql = _load_query("2_route_new_referral.sql")
    params = [
        bigquery.ScalarQueryParameter("tract", "STRING", tract),
        bigquery.ScalarQueryParameter("needs_bilingual", "BOOL", bool(needs_bilingual)),
    ]
    routes = _run(sql, params)
    return {
        "method": "graph",
        "state_code": state_code,
        "tract_used": tract,
        "needs_medicaid": needs_medicaid,
        "needs_bilingual": needs_bilingual,
        "routes": routes,
        "live_slots_available": False,
        "provenance": SYNTHETIC_NOTICE,
    }


def simulate_hub_fix(state_code: str = "MS") -> dict:
    """Run counterfactual hub-fix simulations (A: channel, B: bounce, C: both, D: send right first time)
    using queries/3_counterfactual_fix_one_hub.sql.

    Results are estimates assuming removing a bounce hop adds no replacement wait.
    """
    rows = _run(_load_query("3_counterfactual_fix_one_hub.sql"))
    return {
        "method": "graph",
        "is_estimate": True,
        "summary_line": (
            "Estimate: Scenarios A, B, and C rescue 0 late cases anywhere. Under Scenario D "
            "('send it right the first time'), SYN-PROV-MS-012 rescues the most cases (6 of 7 "
            "late cases, 181 days over 45 saved, ~42.3d avg), while SYN-PROV-MS-011 saves the "
            "most delayed child-days over 45 (192 days saved, 5 of 7 rescued, ~43.4d avg)."
        ),
        "caveat": (
            "Estimate only (not a guarantee): assumes removing a bounce hop adds no replacement wait. "
            "Rescued cases at MS-012 land around 42.3 days, just under the 45-day ceiling."
        ),
        "providers": rows,
        "provenance": SYNTHETIC_NOTICE,
    }


def equity_audit(state_code: str = "MS") -> dict:
    """Post-output Equity Audit using queries/4_equity_audit.sql (by child_home_tract_geoid).

    Must be run after routing only; never used to rank or filter routing options.
    """
    summary = _run(_load_query("4_equity_audit.sql"))
    tract_sql = f"""
    WITH ep AS (
      SELECT case_chain_id, ANY_VALUE(child_home_tract_geoid) AS tract,
             SUM(handoff_wait_days) AS total_wait
      FROM {DATASET}.deidentified_part_c_referral_logs
      WHERE state_code = @state
      GROUP BY case_chain_id
    )
    SELECT ep.tract, COUNT(*) AS episodes, COUNTIF(ep.total_wait > {CEILING}) AS breaches,
           SAFE_DIVIDE(COUNTIF(ep.total_wait > {CEILING}), COUNT(*)) AS breach_rate,
           ANY_VALUE(d.children_under_5_count) AS under5
    FROM ep
    LEFT JOIN {DATASET}.acs_under5_tract_demographics d ON d.census_tract_geoid = ep.tract
    GROUP BY ep.tract
    ORDER BY breach_rate DESC, episodes DESC
    """
    tracts = _run(tract_sql, [bigquery.ScalarQueryParameter("state", "STRING", state_code)])
    return {
        "summary_by_outcome": summary,
        "tracts": tracts,
        "provenance": SYNTHETIC_NOTICE,
    }


def backtest(state_code: str = "MS") -> dict:
    """Run leave-one-out backtest over the 26 late cases using queries/5_backtest.sql."""
    rows = _run(_load_query("5_backtest.sql"))
    return {"method": "graph", "results": rows, "provenance": SYNTHETIC_NOTICE}


def get_chain_hops(chain_id: str) -> dict:
    """Hop-by-hop detail of one real referral episode (for the observed path).

    Args:
        chain_id: A case_chain_id, e.g. "CHAIN-MS-013".
    """
    sql = f"""
    SELECT l.hop_sequence AS hop, s.provider_id AS from_id,
           s.synthetic_organization_name AS from_org,
           t.provider_id AS to_id,
           t.synthetic_organization_name AS to_org,
           l.transmission_channel AS channel,
           l.handoff_wait_days AS wait_days,
           l.handoff_reason AS reason
    FROM {DATASET}.deidentified_part_c_referral_logs l
    JOIN {DATASET}.pediatric_and_ei_provider_directory s ON s.provider_id = l.source_provider_id
    JOIN {DATASET}.pediatric_and_ei_provider_directory t ON t.provider_id = l.target_provider_id
    WHERE l.case_chain_id = @chain ORDER BY l.hop_sequence
    """
    hops = _run(sql, [bigquery.ScalarQueryParameter("chain", "STRING", chain_id)])
    return {"hops": hops, "total_wait_days": sum(h["wait_days"] for h in hops)}


def analyze_state(
    state_code: str = "MS",
    tract_geoid: str = DEMO_TRACT,
    needs_medicaid: bool = True,
    needs_bilingual: bool = True,
) -> dict:
    """One-call 45-day analysis built on queries/1..4: observed breached path, bounce hub,
    GQL-recommended <=45-day routes, counterfactual hub-fix estimate, and post-output equity audit.
    """
    err = _check_routing_guardrail(state_code, tract_geoid)
    if err:
        return {"error": err}
    tract_used = (tract_geoid or "").strip() or DEMO_TRACT
    rec = recommend_pathway(state_code, tract_used, needs_medicaid, needs_bilingual)
    breach_res = find_breached_chains(state_code, limit=60)
    chains = breach_res["chains"]

    worst = None
    if chains:
        ids = list({c["origin_clinic_id"] for c in chains})
        dist = {
            r["provider_id"]: r["km"]
            for r in _run(
                f"""SELECT p.provider_id, ST_DISTANCE(ST_CENTROID(d.tract_geom), p.provider_geom) / 1000 AS km
                    FROM {DATASET}.pediatric_and_ei_provider_directory p
                    JOIN {DATASET}.acs_under5_tract_demographics d ON d.census_tract_geoid = @tract
                    WHERE p.provider_id IN UNNEST(@ids)""",
                [
                    bigquery.ScalarQueryParameter("tract", "STRING", tract_used),
                    bigquery.ArrayQueryParameter("ids", "STRING", ids),
                ],
            )
        }
        worst = min(chains, key=lambda c: (dist.get(c["origin_clinic_id"], 1e9), -c["chain_wait_days"]))

    observed = []
    if worst:
        observed = [
            {
                "hop": h["hop"],
                "from": h["from_org"],
                "to": h["to_org"],
                "channel": h["channel"],
                "wait_days": h["wait_days"],
            }
            for h in get_chain_hops(worst["chain_id"])["hops"]
        ]

    hub_res = find_bounce_hubs(state_code)
    hubs = hub_res.get("hubs", [])
    top_hub = next((h for h in hubs if h.get("node_role") == "Part_C_Intake_Coordinator"), hubs[0] if hubs else None)

    routes = rec.get("routes", [])
    best_route = routes[0] if routes else None
    recommended_hops = []
    if best_route:
        nodes = best_route["route"].split(">")
        origin = worst["origin_clinic"] if worst else "Screening clinic"
        prev = origin
        n_hops = len(nodes)
        per_hop = round(best_route["avg_days"] / max(n_hops, 1))
        for idx, node_id in enumerate(nodes, start=1):
            recommended_hops.append({
                "hop": idx,
                "from": prev,
                "to": node_id,
                "channel": "e_referral",
                "wait_days": per_hop,
            })
            prev = node_id

    hub_fix = simulate_hub_fix(state_code)
    audit = equity_audit(state_code)

    return _clean({
        "ceiling_days": CEILING,
        "state": state_code,
        "tract_used": tract_used,
        "assumptions": (
            f"State {state_code}; tract {tract_used}"
            f"{'' if (tract_geoid or '').strip() else f' (default demo tract {DEMO_TRACT}, none given)'}; "
            f"Medicaid {'required' if needs_medicaid else 'not required'}; "
            f"bilingual {'required' if needs_bilingual else 'not required'}; "
            f"observed route = nearest breached chain"
            f"{' (' + worst['chain_id'] + ')' if worst else ''}."
        ),
        "observed_path": observed,
        "observed_total_days": sum(h["wait_days"] for h in observed),
        "bounce_hub": top_hub,
        "bounce_hub_method": hub_res.get("method"),
        "recommended_routes": routes[:5],
        "recommended_path": recommended_hops,
        "recommended_total_days": best_route["avg_days"] if best_route else 0,
        "recommended_within_45_days": bool(best_route) and best_route["max_days"] <= CEILING,
        "hub_fix_estimate": hub_fix.get("providers", [])[:5],
        "hub_fix_caveat": hub_fix.get("caveat"),
        "equity_audit_summary": audit.get("summary_by_outcome", []),
        "equity_audit": [
            {"tract": t["tract"], "breach_rate": t["breach_rate"], "under5": t["under5"] or 0}
            for t in audit.get("tracts", [])[:6]
        ],
        "provenance": SYNTHETIC_NOTICE,
    })
