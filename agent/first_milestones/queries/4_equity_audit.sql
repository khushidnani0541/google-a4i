-- POST-OUTPUT Equity Audit. audit_* and poverty are joined only here, never in routing.
WITH chains AS (
  SELECT case_chain_id, ANY_VALUE(child_home_tract_geoid) tract, SUM(handoff_wait_days) total, COUNT(*) hops
  FROM a4i_early_intervention.deidentified_part_c_referral_logs WHERE state_code = 'MS' GROUP BY 1  -- STATE
),
fast_hubs AS (  -- eval hubs that are Medicaid + Part C + bilingual with median wait <= 15
  SELECT provider_id, provider_geom FROM a4i_early_intervention.pediatric_and_ei_provider_directory
  WHERE state_code = 'MS' AND node_role = 'Multidisciplinary_Eval_Hub' AND accepts_medicaid AND part_c_vendor_enrolled
    AND bilingual_services_listed AND median_internal_wait_days <= 15
),
any_hubs AS (SELECT provider_id, provider_geom FROM a4i_early_intervention.pediatric_and_ei_provider_directory
             WHERE state_code = 'MS' AND node_role = 'Multidisciplinary_Eval_Hub'),
t AS (
  SELECT c.*, a.poverty_rate, a.no_vehicle_rate, a.audit_black_share, a.audit_hispanic_share, a.audit_white_share,
    (SELECT MIN(ST_DISTANCE(ST_CENTROID(a.tract_geom), h.provider_geom)) FROM fast_hubs h)/1000 AS km_fast_hub,
    (SELECT MIN(ST_DISTANCE(ST_CENTROID(a.tract_geom), h.provider_geom)) FROM any_hubs h)/1000 AS km_any_hub
  FROM chains c JOIN a4i_early_intervention.acs_under5_tract_demographics a ON a.census_tract_geoid = c.tract
)
SELECT IF(total > 45, 'breached >45d', 'on time') AS outcome, COUNT(*) AS chains,
  ROUND(AVG(poverty_rate),3) poverty, ROUND(AVG(no_vehicle_rate),3) no_vehicle,
  COUNTIF(no_vehicle_rate >= 0.15) AS high_no_vehicle_tracts,
  ROUND(AVG(audit_black_share),3) black_share, ROUND(AVG(audit_hispanic_share),3) hispanic_share, ROUND(AVG(audit_white_share),3) white_share,
  ROUND(AVG(km_any_hub),1) km_nearest_hub, ROUND(AVG(km_fast_hub),1) km_nearest_fast_hub,
  COUNTIF(no_vehicle_rate >= 0.15 AND km_fast_hub > 60) AS high_no_vehicle_and_fast_hub_over_60km
FROM t GROUP BY 1 ORDER BY 1
