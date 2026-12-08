-- Route a NEW referral using routes real children actually completed.
-- Rules from the README's "required differentiator" section:
--   * variable-length ISO GQL over ReferralGraph, every hop correlated on case_chain_id (FILTER n_chains = 1)
--   * GQL LET + FILTER inside the GRAPH block (no SQL HAVING)
--   * eligibility checked on EVERY node the child reaches, inside the path pattern:
--       Medicaid everywhere; bilingual when the family needs it; Part C vendor enrollment on hubs and vendors
--       (screening clinics are never enrolled, so they are only the starting node)
--   * no re-referral bounce links inside a proposed route
-- Params: @tract (child's home tract), @needs_bilingual (BOOL)
-- Output per route: real children who took it (n), their real total days, backlog ratio (tie-breaker), whether it
-- skips the evaluation step, distance from the child, bounce history, flag.
-- Ranking: red last, then average real days, then backlog ratio, then distance.
WITH paths AS (
  SELECT * FROM GRAPH_TABLE(a4i_early_intervention.ReferralGraph
    MATCH (c:CareNode {node_role: 'Screening_Pediatric_Clinic'})
          ((x:CareNode)-[e:ReferralHandoff]->(y:CareNode)
             WHERE y.accepts_medicaid
               AND (NOT @needs_bilingual OR y.bilingual_services_listed)
               AND (y.node_role = 'Part_C_Intake_Coordinator' OR y.part_c_vendor_enrolled)
               AND e.handoff_reason NOT LIKE 'Re-Referral Bounce%'){2,3}
          (d:CareNode)
    WHERE c.provider_id = x[OFFSET(0)].provider_id
      AND c.state_code = 'MS'  -- STATE (tables may hold all six states)
      AND d.node_role IN ('Multidisciplinary_Eval_Hub', 'EI_Therapy_Vendor')
    LET chain_id = e[OFFSET(0)].case_chain_id,
        n_chains = (SELECT COUNT(DISTINCT h.case_chain_id) FROM UNNEST(e) h),
        first_hop = e[OFFSET(0)].hop_sequence,
        last_hop = e[OFFSET(ARRAY_LENGTH(e) - 1)].hop_sequence,
        total_days = (SELECT SUM(h.handoff_wait_days) FROM UNNEST(e) h),
        fax_hops = (SELECT COUNTIF(h.transmission_channel = 'paper_fax') FROM UNNEST(e) h),
        has_eval = (SELECT LOGICAL_OR(n.node_role = 'Multidisciplinary_Eval_Hub') FROM UNNEST(y) n),
        -- backlog pressure: worst waitlist / monthly slots of any provider on the route (historical snapshot, not live)
        backlog_ratio = (SELECT MAX(SAFE_DIVIDE(n.active_waitlist_count, n.monthly_slot_capacity)) FROM UNNEST(y) n),
        route = ARRAY_TO_STRING(ARRAY(SELECT h.target_provider_id FROM UNNEST(e) h WITH OFFSET o ORDER BY o), '>')
    FILTER n_chains = 1 AND first_hop = 1
    RETURN chain_id, c.provider_id AS clinic, route, d.provider_id AS dest, d.node_role AS dest_role,
           last_hop, total_days, fax_hops, has_eval, backlog_ratio)
),
-- keep a route only if the child was actually served there: the case either ended at that provider
-- or moved on without being bounced away from it
served AS (
  SELECT p.* FROM paths p
  LEFT JOIN a4i_early_intervention.deidentified_part_c_referral_logs nxt
    ON nxt.case_chain_id = p.chain_id AND nxt.hop_sequence = p.last_hop + 1
  WHERE nxt.referral_event_id IS NULL OR nxt.handoff_reason NOT LIKE 'Re-Referral Bounce%'
),
agg AS (
  SELECT route, ANY_VALUE(dest) dest, ANY_VALUE(dest_role) dest_role,
         COUNT(*) AS n_children, ROUND(AVG(total_days), 1) AS avg_days,
         MIN(total_days) AS min_days, MAX(total_days) AS max_days,
         COUNTIF(total_days > 45) AS n_over_45, ROUND(AVG(fax_hops), 1) AS avg_fax_hops,
         LOGICAL_AND(has_eval) AS has_eval, ROUND(MAX(backlog_ratio), 2) AS backlog_ratio,
         STRING_AGG(chain_id, ',' ORDER BY chain_id) AS evidence_chains
  FROM served GROUP BY route
),
bounce AS (
  SELECT source_provider_id AS node, COUNTIF(handoff_reason LIKE 'Re-Referral Bounce%') AS bounces, COUNT(*) AS out_n
  FROM a4i_early_intervention.deidentified_part_c_referral_logs GROUP BY 1
),
child AS (SELECT ST_CENTROID(tract_geom) g, no_vehicle_rate FROM a4i_early_intervention.acs_under5_tract_demographics
          WHERE census_tract_geoid = @tract)
SELECT a.route,
  IF(a.dest_role = 'EI_Therapy_Vendor', 'therapy vendor (IFSP done)', 'eval hub (IFSP still to come)') AS ends_at,
  IF(a.dest_role = 'EI_Therapy_Vendor' AND NOT a.has_eval, 'yes: fast-track, Part C validity unconfirmed', 'no') AS skips_evaluation,
  a.n_children, a.avg_days, a.min_days, a.max_days, a.n_over_45, a.backlog_ratio,
  ROUND(ST_DISTANCE(child.g, v.provider_geom) / 1000, 1) AS km_child_to_dest,
  ROUND(child.no_vehicle_rate, 3) AS tract_no_vehicle,
  IF(b.bounces > 0, FORMAT('%s bounced %d of %d handoffs', a.dest, b.bounces, b.out_n), NULL) AS bounce_note,
  CASE WHEN a.max_days > 45 OR a.avg_days > 45 THEN 'red'
       WHEN a.n_children < 3 OR SAFE_DIVIDE(b.bounces, b.out_n) >= 0.25 THEN 'amber'
       ELSE 'green' END AS clock_flag,
  a.evidence_chains
FROM agg a CROSS JOIN child
JOIN a4i_early_intervention.pediatric_and_ei_provider_directory v ON v.provider_id = a.dest
LEFT JOIN bounce b ON b.node = a.dest
ORDER BY clock_flag = 'red', a.avg_days, a.backlog_ratio, km_child_to_dest
