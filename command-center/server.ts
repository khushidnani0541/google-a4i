import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ACS_TRACTS_BY_STATE,
  SAMPLE_FORM_PRESETS,
  buildDefaultIntakeForState,
} from './src/data/mockMultiStateData.ts';
import {
  approveAndDispatchPathwayOnStore,
  buildServerSampleCase,
  completeNextStepOnStore,
  computeLiveClarificationChat,
  computeLiveManualWhatIf,
  computeLiveRegionalFixes,
  computeLiveRouting,
  getHealthSnapshot,
  getLiveProvidersForState,
  getObservatorySnapshot,
  installLiveBaseline,
  mutateMsProviderCapacity,
  parseRawMsIntakeText,
  processForm1037Submission,
  rescueCaseOnStore,
  tryForwardToUpstreamAdk,
} from './server/msPipelineStore.ts';
import {
  ensureLiveData,
  getLiveDataset,
  getLiveStatus,
} from './server/liveData.ts';
import {
  adkAgentHost,
  adkCaregiverNote,
  adkClarifyChat,
  adkEquityAuditSummary,
  adkFetchIntakeScenarios,
  adkGenerateSampleCase,
  adkParseRawIntake,
  adkRescueCase,
  adkRoutingInsight,
  adkSimulateCaseOverride,
  adkSimulateRegionalFixes,
  isAdkAgentConfigured,
  isAiAgentAvailable,
} from './server/adkAgent.ts';
import type {
  ActiveInFlightCase,
  CanonicalIntakeCase,
  ChatClarifyRequest,
  ManualWhatIfRequest,
  MsdhForm1037SubmissionPayload,
  PathwayRoute,
  ProviderCapacityMutationRequest,
  RegionalFixConfig,
  StateCode,
} from './src/types/domain.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  // Load live BigQuery tables (qwiklabs-gcp-00-099731dd22bf.a4i_early_intervention) in background when BIGQUERY_ENABLED=true
  ensureLiveData().then(() => {
    if (installLiveBaseline()) {
      console.log('[live-data] store switched to BigQuery providers');
    }
  });

  // 0. Live dataset bootstrap for the browser (real ACS tracts + provenance)
  app.get('/api/dataset/:stateCode', async (req, res) => {
    const stateCode = (req.params.stateCode?.toUpperCase() || 'MS') as StateCode;
    await ensureLiveData();
    const ds = getLiveDataset();
    if (ds && ds.state === stateCode) {
      res.json({
        source: 'bigquery',
        state_code: stateCode,
        loaded_at: ds.loadedAt,
        tracts: ds.tracts,
        status: getLiveStatus(),
      });
      return;
    }
    res.json({
      source: 'mock',
      state_code: stateCode,
      tracts: [],
      status: getLiveStatus(),
    });
  });

  // 1. Health & Pipeline Configuration Check
  app.get('/api/health', async (_req, res) => {
    const upstream = await tryForwardToUpstreamAdk<Record<string, unknown>>(
      '/api/health',
      'GET'
    );
    if (upstream) {
      res.json({ ...getHealthSnapshot(), upstream_adk: upstream });
      return;
    }
    res.json({
      ...getHealthSnapshot(),
      adk_agent: {
        configured: isAdkAgentConfigured(),
        host: adkAgentHost(),
      },
    });
  });

  // 2. Live Mississippi Provider Directory & Waitlist State
  app.get('/api/providers/:stateCode', (req, res) => {
    const stateCode = (req.params.stateCode?.toUpperCase() || 'MS') as StateCode;
    res.json({
      state_code: stateCode,
      providers: getLiveProvidersForState(stateCode),
    });
  });

  // 3. Live Provider Capacity & Surge Stress-Test Mutation
  app.post('/api/providers/mutate-capacity', (req, res) => {
    try {
      const mutation = req.body as ProviderCapacityMutationRequest;
      const result = mutateMsProviderCapacity(mutation);
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Invalid capacity mutation payload.',
      });
    }
  });

  // 4. Official MSDH Form 1037 Submission Endpoint
  app.post('/api/intake/submit-msdh-1037', async (req, res) => {
    try {
      const payload = req.body as MsdhForm1037SubmissionPayload;
      const upstream = await tryForwardToUpstreamAdk(
        '/api/intake/submit-msdh-1037',
        'POST',
        payload
      );
      if (upstream) {
        res.json(upstream);
        return;
      }
      const receipt = processForm1037Submission(payload);
      res.json(receipt);
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'MSDH Form 1037 submission validation failed.',
      });
    }
  });

  // 5. Inbound Paper Fax / Packet Text Extraction (ADK agent primary, regex fallback when offline)
  app.post('/api/intake/parse', async (req, res) => {
    try {
      const payload = req.body as {
        raw_text: string;
        state_code: StateCode;
        coordinator_hub_id: string;
      };
      const upstream = await tryForwardToUpstreamAdk(
        '/api/intake/parse',
        'POST',
        payload
      );
      if (upstream) {
        res.json(upstream);
        return;
      }
      if (isAiAgentAvailable()) {
        const stateCode = payload.state_code || 'MS';
        const providers = getLiveProvidersForState(stateCode);
        const fallback = buildDefaultIntakeForState(stateCode).intake_case;
        const adkParsed = await adkParseRawIntake(
          payload.raw_text,
          stateCode,
          payload.coordinator_hub_id,
          providers,
          fallback
        );
        if (adkParsed) {
          res.json(adkParsed);
          return;
        }
      }
      const parsed = parseRawMsIntakeText(payload);
      res.json(parsed);
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error ? err.message : 'Unable to parse intake packet.',
      });
    }
  });

  // 5b. Generate dynamic referral case via ADK/Gemini agent (grounded in live MS tracts & providers)
  app.post('/api/intake/generate-sample', async (req, res) => {
    try {
      const { state_code = 'MS', coordinator_hub_id = 'SYN-PROV-MS-012' } =
        (req.body ?? {}) as {
          state_code?: StateCode;
          coordinator_hub_id?: string;
        };
      if (isAiAgentAvailable()) {
        const providers = getLiveProvidersForState(state_code);
        const tracts = (ACS_TRACTS_BY_STATE[state_code] ?? ACS_TRACTS_BY_STATE.MS).map(
          (t) => t.census_tract_geoid
        );
        const adkSample = await adkGenerateSampleCase(
          state_code,
          coordinator_hub_id,
          providers,
          tracts
        );
        if (adkSample) {
          res.json(adkSample);
          return;
        }
      }
      res.json(buildServerSampleCase(state_code, coordinator_hub_id));
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error ? err.message : 'Failed to generate sample case.',
      });
    }
  });

  // 5c. Fetch intake sample scenarios (ADK-grounded when ADK is online)
  app.get('/api/intake/scenarios/:stateCode', async (req, res) => {
    const stateCode = (req.params.stateCode?.toUpperCase() || 'MS') as StateCode;
    if (isAdkAgentConfigured()) {
      const providers = getLiveProvidersForState(stateCode);
      const tracts = (ACS_TRACTS_BY_STATE[stateCode] ?? ACS_TRACTS_BY_STATE.MS).map(
        (t) => t.census_tract_geoid
      );
      const adkScenarios = await adkFetchIntakeScenarios(
        stateCode,
        providers,
        tracts
      );
      if (adkScenarios && adkScenarios.length > 0) {
        res.json({ source: 'adk', scenarios: adkScenarios });
        return;
      }
    }
    res.json({
      source: 'engine',
      scenarios: SAMPLE_FORM_PRESETS.filter((p) => p.state_code === stateCode),
    });
  });

  // 6. Dynamic Multi-Hop ReferralGraph Pathway Recommendation (+ ADK grounding when configured)
  app.post('/api/routing/recommend', async (req, res) => {
    try {
      const body = req.body as
        | { intake_case?: CanonicalIntakeCase }
        | CanonicalIntakeCase;
      const intakeCase =
        'intake_case' in body && body.intake_case
          ? body.intake_case
          : (body as CanonicalIntakeCase);

      const upstream = await tryForwardToUpstreamAdk(
        '/api/routing/recommend',
        'POST',
        { intake_case: intakeCase }
      );
      if (upstream) {
        res.json(upstream);
        return;
      }

      const recommendation = computeLiveRouting(intakeCase);
      if (isAiAgentAvailable()) {
        const stateCode = (intakeCase.state_code || 'MS') as StateCode;
        const providers = getLiveProvidersForState(stateCode);
        const observatory = getObservatorySnapshot(stateCode);
        const primary =
          recommendation.recommended_paths.find((p) => p.is_recommended) ??
          recommendation.recommended_paths[0];
        const evalHub = primary?.nodes.find((n) => n.node_role === 'Multidisciplinary_Eval_Hub');
        const insight = await adkRoutingInsight(intakeCase, providers, observatory, {
          observedTotalDays: recommendation.counterfactual_status_quo.total_expected_days,
          recommendedTotalDays: primary.total_expected_days,
          recommendedHubId: evalHub?.provider_id ?? primary.nodes[primary.nodes.length - 1].provider_id,
        });
        if (insight) {
          recommendation.agent_insight = {
            status: 'ready',
            source: insight.source,
            hub_warning: insight.hub_warning,
            route_summary: insight.route_summary,
            tool_calls: insight.tool_calls,
          };
          recommendation.regional_bounce_hub_warning = insight.hub_warning;
        }
      }
      res.json(recommendation);
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Failed to compute ReferralGraph pathways.',
      });
    }
  });

  // 7. Approve & Dispatch Pathway (Reserves Live Provider Slots + Advances Watchlist)
  app.post('/api/dispatch/approve-pathway', async (req, res) => {
    try {
      const { intake_case, pathway } = req.body as {
        intake_case: CanonicalIntakeCase;
        pathway: PathwayRoute;
      };
      if (!intake_case || !pathway) {
        res.status(400).json({ error: 'intake_case and pathway are required.' });
        return;
      }
      const upstream = await tryForwardToUpstreamAdk(
        '/api/dispatch/approve-pathway',
        'POST',
        { intake_case, pathway }
      );
      if (upstream) {
        res.json(upstream);
        return;
      }
      const dispatchResult = approveAndDispatchPathwayOnStore(
        intake_case,
        pathway
      );
      res.json(dispatchResult);
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error ? err.message : 'Failed to dispatch pathway.',
      });
    }
  });

  // 7b. Mid-Journey Rescue Re-Route (ADK agent primary, live provider store fallback)
  app.post('/api/cases/rescue-reroute', async (req, res) => {
    try {
      const { item, tract_geoid } = (req.body ?? {}) as {
        item?: ActiveInFlightCase;
        tract_geoid?: string;
      };
      if (!item || !item.case_id) {
        res.status(400).json({ error: 'Active case item is required.' });
        return;
      }
      const providers = getLiveProvidersForState(item.state_code || 'MS');
      const adkRescue = isAiAgentAvailable()
        ? await adkRescueCase(item, providers, tract_geoid)
        : null;
      const result = rescueCaseOnStore(item, adkRescue);
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error ? err.message : 'Failed to re-route case.',
      });
    }
  });

  // 7c. Persist queue next-step action
  app.post('/api/cases/next-step', (req, res) => {
    try {
      const { case_id, recommended_next_step } = (req.body ?? {}) as {
        case_id?: string;
        recommended_next_step?: ActiveInFlightCase['recommended_next_step'];
      };
      if (!case_id || !recommended_next_step) {
        res
          .status(400)
          .json({ error: 'case_id and recommended_next_step are required.' });
        return;
      }
      res.json(completeNextStepOnStore(case_id, recommended_next_step));
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error ? err.message : 'Failed to update next step.',
      });
    }
  });

  // 8. What-If Simulation Studio (Case Override & Regional Bottleneck Fixes + ADK Assessment)
  app.post('/api/simulate/what-if', async (req, res) => {
    try {
      const upstream = await tryForwardToUpstreamAdk(
        '/api/simulate/what-if',
        'POST',
        req.body
      );
      if (upstream) {
        res.json(upstream);
        return;
      }

      if (req.body?.mode === 'REGIONAL_FIX') {
        const regPayload = req.body as {
          state_code: StateCode;
          coordinator_hub_id: string;
          fixes: RegionalFixConfig;
        };
        const result = computeLiveRegionalFixes(regPayload);
        if (isAiAgentAvailable()) {
          const assessment = await adkSimulateRegionalFixes({
            ...regPayload,
            result,
          });
          if (assessment) {
            result.agent_assessment = assessment;
          }
        }
        res.json(result);
        return;
      }

      const manualReq = req.body as ManualWhatIfRequest;
      const result = computeLiveManualWhatIf(manualReq);
      if (isAiAgentAvailable()) {
        const assessment = await adkSimulateCaseOverride(manualReq, result);
        if (assessment) {
          result.agent_assessment = assessment;
        }
      }
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Simulation failed.',
      });
    }
  });

  // 8b. Agent cross-check for the active case (ADK or Gemini + live ReferralGraph store)
  app.post('/api/routing/agent-insight', async (req, res) => {
    const intake = (req.body as { intake_case?: CanonicalIntakeCase })
      ?.intake_case;
    if (!intake) {
      res.status(400).json({ error: 'intake_case is required.' });
      return;
    }
    if (!isAiAgentAvailable()) {
      res.json({ status: 'unavailable', source: 'adk' });
      return;
    }
    const stateCode = (intake.state_code || 'MS') as StateCode;
    const providers = getLiveProvidersForState(stateCode);
    const observatory = getObservatorySnapshot(stateCode);
    const rec = computeLiveRouting(intake);
    const primary = rec.recommended_paths.find((p) => p.is_recommended) ?? rec.recommended_paths[0];
    const evalHub = primary?.nodes.find((n) => n.node_role === 'Multidisciplinary_Eval_Hub');
    const insight = await adkRoutingInsight(intake, providers, observatory, {
      observedTotalDays: rec.counterfactual_status_quo.total_expected_days,
      recommendedTotalDays: primary.total_expected_days,
      recommendedHubId: evalHub?.provider_id ?? primary.nodes[primary.nodes.length - 1].provider_id,
    });
    res.json(
      insight
        ? {
            status: 'ready',
            source: insight.source,
            hub_warning: insight.hub_warning,
            route_summary: insight.route_summary,
            tool_calls: insight.tool_calls,
          }
        : { status: 'unavailable', source: 'adk' }
    );
  });

  // 8c. Agent-written bilingual caregiver note for the approved route
  app.post('/api/routing/agent-caregiver-note', async (req, res) => {
    const { intake_case, pathway, due_date } = (req.body ?? {}) as {
      intake_case?: CanonicalIntakeCase;
      pathway?: PathwayRoute;
      due_date?: string;
    };
    if (!intake_case || !pathway) {
      res.status(400).json({ error: 'intake_case and pathway are required.' });
      return;
    }
    const note = isAiAgentAvailable()
      ? await adkCaregiverNote(intake_case, pathway, due_date ?? '')
      : null;
    res.json(
      note
        ? { status: 'ready', source: isAdkAgentConfigured() ? 'adk' : 'gemini', note }
        : { status: 'unavailable', source: 'adk' }
    );
  });

  // 9. Case Observatory & Post-Output Equity Audit Dataset
  app.get('/api/observatory/:stateCode', async (req, res) => {
    const stateCode = (req.params.stateCode?.toUpperCase() || 'MS') as StateCode;
    const upstream = await tryForwardToUpstreamAdk(
      `/api/observatory/${encodeURIComponent(stateCode)}`,
      'GET'
    );
    if (upstream) {
      res.json(upstream);
      return;
    }
    res.json(getObservatorySnapshot(stateCode));
  });

  // 9b. Live ADK / Gemini Equity & Bounce Audit Cross-Check
  app.post('/api/observatory/agent-audit', async (req, res) => {
    const stateCode = ((req.body as { state_code?: StateCode })?.state_code ||
      'MS') as StateCode;
    const observatory = getObservatorySnapshot(stateCode);
    res.json(await adkEquityAuditSummary(stateCode, observatory));
  });

  // 10. Coordinator Clarification Co-Pilot
  app.post('/api/chat/clarify', async (req, res) => {
    try {
      const payload = req.body as ChatClarifyRequest;
      const upstream = await tryForwardToUpstreamAdk(
        '/api/chat/clarify',
        'POST',
        payload
      );
      if (upstream) {
        console.log(`[copilot] served via=upstream-adk q=${JSON.stringify(payload.message.slice(0, 80))}`);
        res.json(upstream);
        return;
      }
      const stateCode = (payload.active_state || 'MS') as StateCode;
      const providers = getLiveProvidersForState(stateCode);
      const observatory = getObservatorySnapshot(stateCode);
      if (isAiAgentAvailable()) {
        const viaAgent = await adkClarifyChat(payload, providers, observatory);
        if (viaAgent) {
          console.log(`[copilot] served via=${viaAgent.source} q=${JSON.stringify(payload.message.slice(0, 80))}`);
          res.json(viaAgent);
          return;
        }
      }
      console.warn(`[copilot] served via=engine-fallback q=${JSON.stringify(payload.message.slice(0, 80))}`);
      res.json({ ...computeLiveClarificationChat(payload), source: 'engine' });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Clarification failed.',
      });
    }
  });

  // Mount Vite Dev Middleware in development or Static dist/ in production
  const distDir = path.resolve(__dirname, 'dist');
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    (process.env.npm_lifecycle_event === 'start' &&
      fs.existsSync(path.join(distDir, 'index.html')));

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `First Milestones Mississippi Part C Command Center listening on http://0.0.0.0:${PORT}`
    );
  });
}

startServer();
