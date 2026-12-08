-- Key and endpoint integrity (subset of notebook Section 12). Runs across every loaded state.
SELECT
  (SELECT COUNT(*) - COUNT(DISTINCT provider_id) FROM a4i_early_intervention.pediatric_and_ei_provider_directory) AS dup_provider_keys,
  (SELECT COUNT(*) - COUNT(DISTINCT referral_event_id) FROM a4i_early_intervention.deidentified_part_c_referral_logs) AS dup_edge_keys,
  (SELECT COUNT(*) FROM a4i_early_intervention.deidentified_part_c_referral_logs l LEFT JOIN a4i_early_intervention.pediatric_and_ei_provider_directory p ON p.provider_id = l.source_provider_id WHERE p.provider_id IS NULL) AS orphan_sources,
  (SELECT COUNT(*) FROM a4i_early_intervention.deidentified_part_c_referral_logs l LEFT JOIN a4i_early_intervention.pediatric_and_ei_provider_directory p ON p.provider_id = l.target_provider_id WHERE p.provider_id IS NULL) AS orphan_targets,
  (SELECT COUNT(*) FROM a4i_early_intervention.deidentified_part_c_referral_logs l LEFT JOIN a4i_early_intervention.acs_under5_tract_demographics a ON a.census_tract_geoid = l.child_home_tract_geoid WHERE a.census_tract_geoid IS NULL) AS orphan_child_tracts,
  (SELECT COUNT(*) FROM (SELECT case_chain_id, COUNT(*) n, MAX(hop_sequence) m, COUNT(DISTINCT hop_sequence) d FROM a4i_early_intervention.deidentified_part_c_referral_logs GROUP BY 1) WHERE n != m OR d != n) AS chains_with_hop_gaps,
  (SELECT COUNT(*) FROM (SELECT l1.case_chain_id FROM a4i_early_intervention.deidentified_part_c_referral_logs l1 JOIN a4i_early_intervention.deidentified_part_c_referral_logs l2 ON l1.case_chain_id = l2.case_chain_id AND l2.hop_sequence = l1.hop_sequence + 1 WHERE l1.target_provider_id != l2.source_provider_id)) AS broken_hop_links,
  (SELECT COUNTIF(LENGTH(census_tract_geoid) != 11) FROM a4i_early_intervention.acs_under5_tract_demographics) AS bad_geoid_length
