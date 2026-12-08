-- Counterfactual: what if ONE provider is fixed? The same three scenarios are applied to every provider,
-- so coordinators and eval hubs are compared fairly.
--   A. channel only:  that provider's outgoing paper_fax handoffs take the mean e-referral wait for that hop
--   B. bounce only:   re-referral bounce hops leaving that provider are removed (packet goes to a hub that can take the child)
--   C. both A and B
--   D. "send it right the first time" (the README's fix): that provider's outgoing paper_fax becomes e-referral
--      AND, because Medicaid + bilingual availability is pre-checked, no bounce happens LATER in that chain.
--      Same rule for every provider. For a coordinator this removes the downstream hub's bounce; for a hub it
--      removes its own outgoing bounce.
-- Assumption (optimistic): removing a bounce hop adds no replacement wait; the next real hop is unchanged.
WITH chains AS (
  SELECT * FROM GRAPH_TABLE(a4i_early_intervention.ReferralGraph
    MATCH (c:CareNode {node_role: 'Screening_Pediatric_Clinic', state_code: 'MS'})  -- STATE
          -[hops:ReferralHandoff]->{2,4}(d:CareNode)
    LET n_chains = (SELECT COUNT(DISTINCT h.case_chain_id) FROM UNNEST(hops) h),  -- correlate case_chain_id
        first_hop = hops[OFFSET(0)].hop_sequence,
        chain_id = hops[OFFSET(0)].case_chain_id, n = ARRAY_LENGTH(hops)
    FILTER n_chains = 1 AND first_hop = 1
    RETURN chain_id, n, hops)
  QUALIFY ROW_NUMBER() OVER (PARTITION BY chain_id ORDER BY n DESC) = 1
),
edges AS (
  SELECT chain_id, h.source_provider_id src, h.target_provider_id tgt, h.hop_sequence, h.transmission_channel ch,
         h.handoff_wait_days w, h.handoff_reason LIKE 'Re-Referral Bounce%' AS is_bounce
  FROM chains, UNNEST(hops) h
),
ehr AS (SELECT hop_sequence, AVG(handoff_wait_days) w FROM a4i_early_intervention.deidentified_part_c_referral_logs
        WHERE transmission_channel = 'ehr_electronic_portal' AND state_code = 'MS' GROUP BY 1),
nodes AS (SELECT DISTINCT src AS node FROM edges WHERE hop_sequence > 1),   -- intermediaries only
sim AS (
  SELECT n.node, e.chain_id,
    SUM(e.w) AS total,
    SUM(IF(e.src = n.node AND e.ch = 'paper_fax', LEAST(x.w, e.w), e.w)) AS a_channel,
    SUM(IF(e.src = n.node AND e.is_bounce, 0, e.w)) AS b_bounce,
    SUM(CASE WHEN e.src = n.node AND e.is_bounce THEN 0
             WHEN e.src = n.node AND e.ch = 'paper_fax' THEN LEAST(x.w, e.w) ELSE e.w END) AS c_both
    ,SUM(CASE WHEN e.is_bounce AND e.hop_sequence >= nh.node_hop THEN 0
             WHEN e.src = n.node AND e.ch = 'paper_fax' THEN LEAST(x.w, e.w) ELSE e.w END) AS d_first_time
  FROM nodes n
  JOIN edges e ON e.chain_id IN (SELECT chain_id FROM edges WHERE src = n.node)
  JOIN (SELECT chain_id, src AS node, MIN(hop_sequence) node_hop FROM edges GROUP BY 1,2) nh ON nh.chain_id = e.chain_id AND nh.node = n.node
  JOIN ehr x ON x.hop_sequence = e.hop_sequence
  GROUP BY 1,2
)
SELECT * FROM (
SELECT s.node, p.node_role, p.median_internal_wait_days AS flat_wait, p.active_waitlist_count AS waitlist,
  COUNTIF(total > 45) AS breached_now,
  COUNTIF(total > 45 AND a_channel <= 45) AS rescued_a_channel,
  COUNTIF(total > 45 AND b_bounce <= 45) AS rescued_b_bounce,
  COUNTIF(total > 45 AND c_both <= 45) AS rescued_c_both,
  COUNTIF(total > 45 AND d_first_time <= 45) AS rescued_d_first_time,
  CAST(SUM(GREATEST(total-45,0)) - SUM(GREATEST(d_first_time-45,0)) AS INT64) AS days_over_45_saved_d,
  ROUND(AVG(IF(total > 45, d_first_time, NULL)), 1) AS avg_breached_chain_after_d
FROM sim s JOIN a4i_early_intervention.pediatric_and_ei_provider_directory p ON p.provider_id = s.node
GROUP BY 1,2,3,4
)
WHERE breached_now > 0
ORDER BY rescued_d_first_time DESC, days_over_45_saved_d DESC
