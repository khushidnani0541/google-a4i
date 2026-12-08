WITH paths AS (
  SELECT * FROM GRAPH_TABLE(a4i_early_intervention.ReferralGraph
    MATCH (clinic:CareNode {node_role: 'Screening_Pediatric_Clinic', state_code: 'MS'})  -- STATE
          -[hops:ReferralHandoff]->{2,4}
          (dest:CareNode)
    LET n_chains = (SELECT COUNT(DISTINCT h.case_chain_id) FROM UNNEST(hops) AS h),  -- correlate case_chain_id
        first_hop = hops[OFFSET(0)].hop_sequence,
        total_hops = ARRAY_LENGTH(hops),
        chain_id = hops[OFFSET(0)].case_chain_id,
        chain_wait_days = (SELECT SUM(h.handoff_wait_days) FROM UNNEST(hops) AS h),
        mids = ARRAY(SELECT h.target_provider_id FROM UNNEST(hops) AS h WITH OFFSET o WHERE o < ARRAY_LENGTH(hops) - 1)
    FILTER n_chains = 1 AND first_hop = 1
    RETURN chain_id, total_hops, chain_wait_days, mids)
),
full_chains AS (  -- keep only the complete chain (longest path per chain)
  SELECT * FROM paths QUALIFY ROW_NUMBER() OVER (PARTITION BY chain_id ORDER BY total_hops DESC) = 1
)
SELECT
  (SELECT COUNT(*) FROM full_chains) AS chains,
  (SELECT COUNTIF(chain_wait_days > 45) FROM full_chains) AS breached,
  (SELECT COUNTIF(total_hops >= 3) FROM full_chains) AS three_plus_hops,
  ARRAY(SELECT AS STRUCT m AS node, p.node_role, p.median_internal_wait_days AS flat_wait,
          COUNTIF(f.chain_wait_days > 45) AS breached_chains, COUNT(*) AS chains_through
        FROM full_chains f, UNNEST(f.mids) m JOIN a4i_early_intervention.pediatric_and_ei_provider_directory p ON p.provider_id = m
        GROUP BY 1,2,3 ORDER BY breached_chains DESC, flat_wait LIMIT 6) AS top_intermediaries
