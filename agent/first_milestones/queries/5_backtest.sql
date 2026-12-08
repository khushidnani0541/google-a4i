-- Backtest: for each of the 26 late (>45 day) cases, what would the agent have recommended,
-- and how long did real children on that route take?
-- Leave-one-out: a case's own path is never used as evidence for its own recommendation.
-- Two settings: (a) same intake coordinator the child actually went through, (b) any coordinator.
-- Like for like: late cases all end at a therapy vendor (IFSP done), so only routes ending at a
-- therapy vendor are recommended here.
-- Ranking = same as queries/2: worst real total <=45 first, then avg days, then backlog ratio, then distance.
-- Family needs (language, Medicaid) are NOT in the data, so the backtest assumes Medicaid and checks
-- both with and without a bilingual requirement.
WITH paths AS (
  SELECT * FROM GRAPH_TABLE(a4i_early_intervention.ReferralGraph
    MATCH (c:CareNode {node_role: 'Screening_Pediatric_Clinic'})
          ((x:CareNode)-[e:ReferralHandoff]->(y:CareNode)
             WHERE y.accepts_medicaid
               AND (y.node_role = 'Part_C_Intake_Coordinator' OR y.part_c_vendor_enrolled)
               AND e.handoff_reason NOT LIKE 'Re-Referral Bounce%'){2,3}
          (d:CareNode)
    WHERE c.provider_id = x[OFFSET(0)].provider_id
      AND c.state_code = 'MS'  -- STATE
      AND d.node_role IN ('Multidisciplinary_Eval_Hub', 'EI_Therapy_Vendor')
    LET chain_id = e[OFFSET(0)].case_chain_id,
        n_chains = (SELECT COUNT(DISTINCT h.case_chain_id) FROM UNNEST(e) h),
        first_hop = e[OFFSET(0)].hop_sequence,
        last_hop = e[OFFSET(ARRAY_LENGTH(e) - 1)].hop_sequence,
        total_days = (SELECT SUM(h.handoff_wait_days) FROM UNNEST(e) h),
        coord = e[OFFSET(0)].target_provider_id,
        all_bilingual = (SELECT LOGICAL_AND(n.bilingual_services_listed) FROM UNNEST(y) n),
        has_eval = (SELECT LOGICAL_OR(n.node_role = 'Multidisciplinary_Eval_Hub') FROM UNNEST(y) n),
        route = ARRAY_TO_STRING(ARRAY(SELECT h.target_provider_id FROM UNNEST(e) h WITH OFFSET o ORDER BY o), '>')
    FILTER n_chains = 1 AND first_hop = 1
    RETURN chain_id, route, coord, d.provider_id AS dest, d.node_role AS dest_role, last_hop, total_days, all_bilingual, has_eval)
),
served AS (
  SELECT p.* FROM paths p
  LEFT JOIN a4i_early_intervention.deidentified_part_c_referral_logs nxt
    ON nxt.case_chain_id = p.chain_id AND nxt.hop_sequence = p.last_hop + 1
  WHERE nxt.referral_event_id IS NULL OR nxt.handoff_reason NOT LIKE 'Re-Referral Bounce%'
),
late AS (
  SELECT * FROM (
    SELECT case_chain_id, ANY_VALUE(child_home_tract_geoid) tract, SUM(handoff_wait_days) actual_days,
           MAX(IF(hop_sequence = 1, target_provider_id, NULL)) actual_coord
    FROM a4i_early_intervention.deidentified_part_c_referral_logs WHERE state_code = 'MS'  -- STATE
    GROUP BY 1)
  WHERE actual_days > 45
),
-- bilingual: require bilingual services on every step. require_eval: route must pass through an eval hub
-- (excludes the "Direct Fast-Track IFSP Therapy Placement" shortcut, whose Part C validity is an open question).
settings AS (SELECT * FROM UNNEST([
  STRUCT('same coordinator' AS scope, TRUE AS bilingual, FALSE AS require_eval),
  ('same coordinator', TRUE, TRUE), ('any coordinator', TRUE, FALSE), ('any coordinator', TRUE, TRUE),
  ('same coordinator', FALSE, TRUE)])),
cand AS (  -- route stats per held-out case, excluding that case's own path
  SELECT l.case_chain_id, l.actual_days, s.scope, s.bilingual, s.require_eval, sv.route, ANY_VALUE(sv.dest) dest,
         COUNT(*) n_children, AVG(sv.total_days) avg_days, MAX(sv.total_days) max_days,
         ARRAY_AGG(sv.chain_id ORDER BY sv.chain_id) evidence, ANY_VALUE(l.tract) tract
  FROM late l CROSS JOIN settings s
  JOIN served sv ON sv.chain_id != l.case_chain_id
    AND (s.scope = 'any coordinator' OR sv.coord = l.actual_coord)
    AND (NOT s.bilingual OR sv.all_bilingual)
    AND sv.dest_role = 'EI_Therapy_Vendor'
    AND (NOT s.require_eval OR sv.has_eval)
  GROUP BY 1,2,3,4,5,6
),
ranked AS (
  SELECT c.*, SAFE_DIVIDE(v.active_waitlist_count, v.monthly_slot_capacity) backlog_ratio,
    ST_DISTANCE(ST_CENTROID(a.tract_geom), v.provider_geom)/1000 km,
    ROW_NUMBER() OVER (PARTITION BY c.case_chain_id, c.scope, c.bilingual, c.require_eval
      ORDER BY c.max_days > 45, c.avg_days, SAFE_DIVIDE(v.active_waitlist_count, v.monthly_slot_capacity),
               ST_DISTANCE(ST_CENTROID(a.tract_geom), v.provider_geom)) rk
  FROM cand c
  JOIN a4i_early_intervention.pediatric_and_ei_provider_directory v ON v.provider_id = c.dest
  JOIN a4i_early_intervention.acs_under5_tract_demographics a ON a.census_tract_geoid = c.tract
)
SELECT scope, bilingual AS needs_bilingual, require_eval,
  (SELECT COUNT(*) FROM late) AS late_cases,
  COUNT(*) AS cases_with_a_recommendation,
  COUNTIF(max_days <= 45) AS recommended_route_never_over_45,
  ROUND(AVG(actual_days), 1) AS avg_actual_days,
  ROUND(AVG(avg_days), 1) AS avg_days_on_recommended_route,
  MIN(n_children) AS min_evidence_children,
  ROUND(AVG(km), 1) AS avg_km_to_recommended_dest,
  COUNTIF((SELECT LOGICAL_OR(ev = case_chain_id) FROM UNNEST(evidence) ev)) AS leakage_check_should_be_0,
  STRING_AGG(DISTINCT route, ' | ') AS routes_recommended
FROM ranked WHERE rk = 1
GROUP BY 1,2,3 ORDER BY 3, 1 DESC, 2 DESC
