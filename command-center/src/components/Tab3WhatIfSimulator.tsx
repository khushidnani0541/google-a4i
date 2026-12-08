import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Flame,
  Network,
  RotateCcw,
  Sliders,
  Sparkles,
} from 'lucide-react';
import type {
  CanonicalIntakeCase,
  CareNode,
  ManualWhatIfResponse,
  ProviderCapacityMutationRequest,
  RegionalFixConfig,
  RegionalFixSimulationResult,
  StateCode,
  TransmissionChannel,
} from '../types/domain';
import { getProvidersForState } from '../data/mockMultiStateData';
import {
  simulateManualWhatIf,
  simulateRegionalNetworkFixes,
} from '../services/api';
import {
  attachDynamicSpatialDistances,
  evaluateManualWhatIf,
  resolveTractForCase,
} from '../utils/graphEngine';
import { PathwayChain } from './PathwayChain';
import { HintTooltip, InfoHint } from './HintTooltip';
import {
  cleanOrgName,
  friendlyCaseName,
  friendlyProviderTag,
  humanizeDbProse,
} from '../utils/uiAliases';

interface Tab3WhatIfSimulatorProps {
  activeState: StateCode;
  activeCoordinatorId: string;
  activeCase: CanonicalIntakeCase;
  liveProviders?: CareNode[];
  onMutateProviderCapacity?: (
    mutation: ProviderCapacityMutationRequest
  ) => Promise<void>;
  initialEvalHubId?: string;
  initialVendorId?: string;
  onWhatIfResultChange: (res: ManualWhatIfResponse) => void;
}

export const Tab3WhatIfSimulator: React.FC<Tab3WhatIfSimulatorProps> = ({
  activeState,
  activeCoordinatorId,
  activeCase,
  liveProviders,
  onMutateProviderCapacity,
  initialEvalHubId,
  initialVendorId,
  onWhatIfResultChange,
}) => {
  const [studioMode, setStudioMode] = useState<
    'CASE_OVERRIDE' | 'REGIONAL_FIX' | 'CAPACITY_SANDBOX'
  >('CASE_OVERRIDE');

  const rawProviders =
    liveProviders && liveProviders.length > 0
      ? liveProviders
      : getProvidersForState(activeState);
  const providers = attachDynamicSpatialDistances(
    resolveTractForCase(activeCase),
    rawProviders,
    activeCase.concern_domain
  );

  const evalHubs = providers.filter(
    (p) => p.node_role === 'Multidisciplinary_Eval_Hub'
  );
  const vendors = providers.filter((p) => p.node_role === 'EI_Therapy_Vendor');
  const activeHubNode = providers.find(
    (p) => p.provider_id === activeCoordinatorId
  );

  const [evalHubId, setEvalHubId] = useState<string>(
    initialEvalHubId && initialEvalHubId.includes(`-${activeState}-`)
      ? initialEvalHubId
      : evalHubs[1]?.provider_id || evalHubs[0].provider_id
  );
  const [vendorId, setVendorId] = useState<string>(
    initialVendorId && initialVendorId.includes(`-${activeState}-`)
      ? initialVendorId
      : vendors[0].provider_id
  );
  const [hop1Channel, setHop1Channel] = useState<TransmissionChannel>(
    activeCase.inbound_channel
  );
  const [hop2Channel, setHop2Channel] = useState<TransmissionChannel>(
    'ehr_electronic_portal'
  );
  const [transportAccommodation, setTransportAccommodation] = useState<
    'NONE' | 'MEDICAID_NEMT_OR_MOBILE'
  >('MEDICAID_NEMT_OR_MOBILE');

  const [manualResult, setManualResult] = useState<ManualWhatIfResponse | null>(
    null
  );

  const [regionalFixes, setRegionalFixes] = useState<RegionalFixConfig>({
    upgrade_coordinator_fax_to_ehr: true,
    fund_bilingual_eval_specialist: true,
    deploy_mobile_tele_eval_van: false,
  });
  const [regionalResult, setRegionalResult] =
    useState<RegionalFixSimulationResult | null>(null);

  const [isMutatingCapacity, setIsMutatingCapacity] = useState(false);

  useEffect(() => {
    setHop1Channel(activeCase.inbound_channel);
    setHop2Channel('ehr_electronic_portal');
    if (initialEvalHubId && initialEvalHubId.includes(`-${activeState}-`)) {
      setEvalHubId(initialEvalHubId);
    }
    if (initialVendorId && initialVendorId.includes(`-${activeState}-`)) {
      setVendorId(initialVendorId);
    }
  }, [
    activeState,
    activeCase.case_id,
    activeCase.inbound_channel,
    initialEvalHubId,
    initialVendorId,
  ]);

  useEffect(() => {
    if (studioMode !== 'CASE_OVERRIDE') return;
    let active = true;
    const reqPayload = {
      intake_case: activeCase,
      eval_hub_id: evalHubId,
      therapy_vendor_id: vendorId,
      hop1_channel: hop1Channel,
      hop2_channel: hop2Channel,
      transport_accommodation: transportAccommodation,
    };
    const instant = evaluateManualWhatIf(reqPayload, liveProviders);
    setManualResult(instant);
    onWhatIfResultChange(instant);
    simulateManualWhatIf(reqPayload, liveProviders).then((res) => {
      if (active) {
        setManualResult(res);
        onWhatIfResultChange(res);
      }
    });
    return () => {
      active = false;
    };
  }, [
    studioMode,
    activeCase,
    evalHubId,
    vendorId,
    hop1Channel,
    hop2Channel,
    transportAccommodation,
    liveProviders,
    onWhatIfResultChange,
  ]);

  useEffect(() => {
    if (studioMode !== 'REGIONAL_FIX') return;
    let active = true;
    simulateRegionalNetworkFixes({
      state_code: activeState,
      coordinator_hub_id: activeCoordinatorId,
      fixes: regionalFixes,
    }).then((res) => {
      if (active) setRegionalResult(res);
    });
    return () => {
      active = false;
    };
  }, [studioMode, activeState, activeCoordinatorId, regionalFixes]);

  const applyStatusQuoFailureDemo = () => {
    const badEval = evalHubs.find((e) => e.provider_id.endsWith('-101'));
    if (badEval) setEvalHubId(badEval.provider_id);
    setHop1Channel('paper_fax');
    setHop2Channel('paper_fax');
    setTransportAccommodation('NONE');
  };

  const triggerCapacityMutation = async (
    mutation: ProviderCapacityMutationRequest
  ) => {
    if (!onMutateProviderCapacity) return;
    setIsMutatingCapacity(true);
    try {
      await onMutateProviderCapacity(mutation);
    } finally {
      setIsMutatingCapacity(false);
    }
  };

  const childName = friendlyCaseName(
    activeCase.case_id,
    activeCase.child_Display_Label
  );
  const hubFriendlyName = activeHubNode
    ? cleanOrgName(activeHubNode.synthetic_organization_name, activeCoordinatorId)
    : 'Delta Regional Intake Hub';

  return (
    <div className="space-y-5">
      {/* Clean Header + Mode Tabs with Hover Tooltips */}
      <div className="bg-white rounded-lg border border-slate-200 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-display font-bold text-slate-900">
            What-If Lab
          </h1>
          <InfoHint
            position="bottom"
            align="left"
            label="What-If Lab overview"
            text="Test clinic and delivery swaps for a single child, model regional upgrades like digitizing Delta Intake Hub, or stress-test live clinic waitlists."
          />
        </div>

        <div
          role="group"
          aria-label="Select What-If Simulation Mode"
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
        >
          <HintTooltip
            position="bottom"
            text="Swap evaluation centers, therapy teams, paper fax vs. digital portal, or ride support for the active child."
          >
            <button
              type="button"
              onClick={() => setStudioMode('CASE_OVERRIDE')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                studioMode === 'CASE_OVERRIDE'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Route Override</span>
            </button>
          </HintTooltip>

          <HintTooltip
            position="bottom"
            text="Toggle district-wide upgrades (like digitizing Delta Intake Hub) to see on-time compliance jump across the 44-child cohort."
          >
            <button
              type="button"
              onClick={() => setStudioMode('REGIONAL_FIX')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                studioMode === 'REGIONAL_FIX'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Network className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Regional Upgrades</span>
            </button>
          </HintTooltip>

          <HintTooltip
            position="bottom"
            align="right"
            text="Adjust live clinic waitlist counts or bilingual staffing and watch wait days update across the app."
          >
            <button
              type="button"
              onClick={() => setStudioMode('CAPACITY_SANDBOX')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                studioMode === 'CAPACITY_SANDBOX'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Database className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Live Waitlists</span>
            </button>
          </HintTooltip>
        </div>
      </div>

      {studioMode === 'CASE_OVERRIDE' && manualResult && (
        <div className="space-y-5">
          <section
            aria-label="Manual Path Override Controls"
            className="bg-white rounded-lg border border-slate-200 p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-display font-bold text-slate-900">
                  Test Custom Route for {childName} ({activeCase.child_age_months}m · {activeCase.primary_home_language} · {activeCase.medicaid_required ? 'Medicaid' : 'Private Plan'})
                </h2>
                <InfoHint
                  position="bottom"
                  align="left"
                  text="Pick any combination of evaluation center, therapy team, delivery method, and ride support to see if it triggers a mid-journey bounce."
                />
              </div>

              <HintTooltip
                position="bottom"
                align="right"
                text="Simulate sending a paper fax to an overcrowded English-only center without a scheduled ride."
              >
                <button
                  type="button"
                  onClick={applyStatusQuoFailureDemo}
                  className="h-8 px-3 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Test Fax Bounce</span>
                </button>
              </HintTooltip>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="xl:col-span-2">
                <label
                  htmlFor="whatif-eval-select"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Stop 3 — Evaluation Center
                </label>
                <HintTooltip
                  position="top"
                  align="left"
                  text="Choose which evaluation center receives the child. Centers missing Spanish staffing or Medicaid coverage trigger a re-referral bounce."
                  className="w-full"
                >
                  <select
                    id="whatif-eval-select"
                    value={evalHubId}
                    onChange={(e) => setEvalHubId(e.target.value)}
                    className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    {evalHubs.map((hub) => {
                      const nonEng = hub.supported_languages.filter(
                        (l) => l !== 'English'
                      );
                      const langText =
                        hub.bilingual_services_listed && nonEng.length > 0
                          ? `English/${nonEng.join('/')}`
                          : 'English-Only';
                      return (
                        <option key={hub.provider_id} value={hub.provider_id}>
                          {cleanOrgName(hub.synthetic_organization_name, hub.provider_id)} ({hub.median_internal_wait_days}d wait · {langText} · {hub.accepts_medicaid ? 'Medicaid' : 'Private-Only'} · {hub.distance_km.toFixed(1)} km)
                        </option>
                      );
                    })}
                  </select>
                </HintTooltip>
              </div>

              <div className="xl:col-span-2">
                <label
                  htmlFor="whatif-vendor-select"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Final Stop — Therapy Team
                </label>
                <HintTooltip
                  position="top"
                  align="left"
                  text="Choose the early intervention therapy team that delivers ongoing family care after evaluation."
                  className="w-full"
                >
                  <select
                    id="whatif-vendor-select"
                    value={vendorId}
                    onChange={(e) => setVendorId(e.target.value)}
                    className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    {vendors.map((v) => (
                      <option key={v.provider_id} value={v.provider_id}>
                        {cleanOrgName(v.synthetic_organization_name, v.provider_id)} ({v.median_internal_wait_days}d wait · {v.active_waitlist_count}/{v.monthly_slot_capacity} slots · {v.distance_km.toFixed(1)} km)
                      </option>
                    ))}
                  </select>
                </HintTooltip>
              </div>

              <div>
                <label
                  htmlFor="whatif-hop1-channel"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Step 1 Delivery (Clinic -&gt; Hub)
                </label>
                <HintTooltip
                  position="top"
                  align="left"
                  text="Paper faxes add ~10 days of manual queue delay and 24% drop-off risk compared to 2 days via Digital Portal."
                  className="w-full"
                >
                  <select
                    id="whatif-hop1-channel"
                    value={hop1Channel}
                    onChange={(e) =>
                      setHop1Channel(e.target.value as TransmissionChannel)
                    }
                    className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    <option value="ehr_electronic_portal">Digital Portal (+2d)</option>
                    <option value="phone_voicemail">Phone Call (+4d OCR)</option>
                    <option value="paper_fax">Paper Fax (+5d OCR)</option>
                  </select>
                </HintTooltip>
              </div>

              <div>
                <label
                  htmlFor="whatif-hop2-channel"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Step 2 Delivery (Hub -&gt; Eval)
                </label>
                <HintTooltip
                  position="top"
                  align="left"
                  text="Delivery method used by the intake coordinator to send the referral packet to the evaluation center."
                  className="w-full"
                >
                  <select
                    id="whatif-hop2-channel"
                    value={hop2Channel}
                    onChange={(e) =>
                      setHop2Channel(e.target.value as TransmissionChannel)
                    }
                    className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    <option value="ehr_electronic_portal">Digital Portal (+2d)</option>
                    <option value="phone_voicemail">Phone Call (+6d)</option>
                    <option value="paper_fax">Paper Fax (+10d)</option>
                  </select>
                </HintTooltip>
              </div>

              <div className="xl:col-span-2">
                <label
                  htmlFor="whatif-transport-select"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Ride &amp; Travel Support
                </label>
                <HintTooltip
                  position="top"
                  align="left"
                  text="For families without a weekday car, clinics over 25 km away add missed-appointment delays unless a Medicaid ride or mobile visit is booked."
                  className="w-full"
                >
                  <select
                    id="whatif-transport-select"
                    value={transportAccommodation}
                    onChange={(e) =>
                      setTransportAccommodation(
                        e.target.value as 'NONE' | 'MEDICAID_NEMT_OR_MOBILE'
                      )
                    }
                    className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    <option value="MEDICAID_NEMT_OR_MOBILE">
                      Medicaid Ride / Mobile Visit Scheduled
                    </option>
                    <option value="NONE">
                      No Ride Support (+4d travel delay if &gt;25 km)
                    </option>
                  </select>
                </HintTooltip>
              </div>
            </div>
          </section>

          <section
            aria-label="Manual What-If Impact Metrics"
            className={`rounded-lg border p-5 space-y-4 ${
              manualResult.manual_pathway.compliant_45d
                ? 'bg-white border-slate-200'
                : 'bg-rose-50/60 border-rose-300'
            }`}
          >
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
              <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                <div className="text-xs text-slate-500">Projected Timeline</div>
                <div
                  className={`mt-1 text-xl font-mono font-bold ${
                    manualResult.manual_pathway.compliant_45d
                      ? 'text-emerald-700'
                      : 'text-rose-700'
                  }`}
                >
                  {manualResult.manual_pathway.total_expected_days} Days
                </div>
                <div className="mt-0.5 text-[11px] font-semibold">
                  {manualResult.manual_pathway.compliant_45d ? (
                    <span className="text-emerald-700 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      On Time (&lt;=45d)
                    </span>
                  ) : (
                    <span className="text-rose-700 inline-flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                      Over 45d Limit
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                <div className="text-xs text-slate-500">
                  vs. Top Recommended ({manualResult.baseline_recommended.total_expected_days}d)
                </div>
                <div
                  className={`mt-1 text-xl font-mono font-bold ${
                    manualResult.days_delta_vs_recommended <= 0
                      ? 'text-emerald-700'
                      : 'text-rose-700'
                  }`}
                >
                  {manualResult.days_delta_vs_recommended >= 0
                    ? `+${manualResult.days_delta_vs_recommended}d`
                    : `${manualResult.days_delta_vs_recommended}d`}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Difference in days
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                <div className="text-xs text-slate-500">Drop-Off Risk</div>
                <div
                  className={`mt-1 text-xl font-mono font-bold ${
                    manualResult.manual_pathway.cumulative_dropoff_risk_pct >= 20
                      ? 'text-rose-700'
                      : 'text-slate-900'
                  }`}
                >
                  {manualResult.manual_pathway.cumulative_dropoff_risk_pct}%
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {manualResult.dropoff_delta_pct >= 0
                    ? `+${manualResult.dropoff_delta_pct}%`
                    : `${manualResult.dropoff_delta_pct}%`}{' '}
                  vs. Recommended
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                <div className="text-xs text-slate-500">Farthest Trip</div>
                <div className="mt-1 text-xl font-mono font-bold text-slate-900">
                  {manualResult.manual_pathway.max_travel_km.toFixed(1)} km
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {transportAccommodation === 'MEDICAID_NEMT_OR_MOBILE'
                    ? 'Ride / Mobile Covered'
                    : 'No Ride Scheduled'}
                </div>
              </div>
            </div>

            {(manualResult.agent_assessment?.source === 'adk' ||
              manualResult.agent_assessment?.source === 'gemini') &&
              manualResult.agent_assessment.summary && (
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 px-3.5 py-2.5 text-xs text-slate-800 flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-700 shrink-0" aria-hidden="true" />
                  <span>{humanizeDbProse(manualResult.agent_assessment.summary)}</span>
                </div>
              )}

            {manualResult.predicted_bounce_triggered && (
              <div className="rounded-lg border border-rose-300 bg-rose-100/80 px-3.5 py-2.5 text-xs text-rose-950 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-rose-700 shrink-0" aria-hidden="true" />
                  <span>
                    <strong>Re-Referral Bounce Predicted:</strong>{' '}
                    {humanizeDbProse(manualResult.predicted_bounce_explanation)}
                  </span>
                </div>
              </div>
            )}

            <div className="space-y-4 pt-1">
              <div>
                <h3 className="text-xs font-display font-bold text-slate-900 mb-2">
                  Custom Route ({manualResult.manual_pathway.total_expected_days} Days)
                </h3>
                <PathwayChain pathway={manualResult.manual_pathway} />
              </div>

              <div className="pt-3 border-t border-slate-200">
                <h3 className="text-xs font-display font-bold text-slate-600 mb-2">
                  Top Recommended Route ({manualResult.baseline_recommended.total_expected_days} Days)
                </h3>
                <PathwayChain pathway={manualResult.baseline_recommended} compact />
              </div>
            </div>
          </section>
        </div>
      )}

      {studioMode === 'REGIONAL_FIX' && regionalResult && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <section
            aria-label="Regional Network Interventions"
            className="xl:col-span-5 bg-white rounded-lg border border-slate-200 p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <h2 className="text-sm font-display font-bold text-slate-900">
                Regional Upgrades ({hubFriendlyName})
              </h2>
              <InfoHint
                position="bottom"
                align="right"
                text="Flip any upgrade switch to model district-wide compliance gains across the 44-child regional cohort."
              />
            </div>

            <div className="space-y-2.5">
              <HintTooltip
                position="top"
                align="left"
                text="Replaces manual paper faxes at the regional intake hub with instant digital portal handoffs — removing ~10 days of queue lag and 24% packet loss."
                className="w-full"
              >
                <label className="w-full flex items-center gap-3 rounded-lg border border-slate-200 p-3.5 hover:bg-slate-50 transition-colors cursor-pointer">
                  <input
                    type="checkbox"
                    checked={regionalFixes.upgrade_coordinator_fax_to_ehr}
                    onChange={(e) =>
                      setRegionalFixes((prev) => ({
                        ...prev,
                        upgrade_coordinator_fax_to_ehr: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300 text-indigo-700"
                  />
                  <span className="text-xs font-bold text-slate-900">
                    Digitize {hubFriendlyName} (Paper Fax -&gt; Digital Portal)
                  </span>
                </label>
              </HintTooltip>

              <HintTooltip
                position="top"
                align="left"
                text="Funds a Spanish-speaking specialist and +15 monthly evaluation slots at Magnolia Developmental Center so bilingual families stop bouncing."
                className="w-full"
              >
                <label className="w-full flex items-center gap-3 rounded-lg border border-slate-200 p-3.5 hover:bg-slate-50 transition-colors cursor-pointer">
                  <input
                    type="checkbox"
                    checked={regionalFixes.fund_bilingual_eval_specialist}
                    onChange={(e) =>
                      setRegionalFixes((prev) => ({
                        ...prev,
                        fund_bilingual_eval_specialist: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300 text-indigo-700"
                  />
                  <span className="text-xs font-bold text-slate-900">
                    Add Bilingual Specialist at Magnolia Center (+15 Slots)
                  </span>
                </label>
              </HintTooltip>

              <HintTooltip
                position="top"
                align="left"
                text="Sends a mobile evaluation van to rural Delta communities so families without a weekday car avoid 35–47 km trips."
                className="w-full"
              >
                <label className="w-full flex items-center gap-3 rounded-lg border border-slate-200 p-3.5 hover:bg-slate-50 transition-colors cursor-pointer">
                  <input
                    type="checkbox"
                    checked={regionalFixes.deploy_mobile_tele_eval_van}
                    onChange={(e) =>
                      setRegionalFixes((prev) => ({
                        ...prev,
                        deploy_mobile_tele_eval_van: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300 text-indigo-700"
                  />
                  <span className="text-xs font-bold text-slate-900">
                    Launch Rural Mobile Evaluation Van
                  </span>
                </label>
              </HintTooltip>
            </div>
          </section>

          <section
            aria-label="Regional Network Before and After KPIs"
            className="xl:col-span-7 bg-white rounded-lg border border-slate-200 p-5 space-y-4 tabular-nums"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-display font-bold text-slate-900">
                District Impact ({regionalResult.total_cohort_chains} Children)
              </h2>
              <span className="text-xs font-semibold text-emerald-700">
                Avg Wait: {regionalResult.mean_days_before}d -&gt; {regionalResult.mean_days_after}d
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div className="rounded-lg border border-slate-200 p-3.5">
                <div className="text-xs text-slate-500">On-Time Care Plans (&lt;=45d)</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-sm font-mono text-slate-500">
                    {regionalResult.before_timely_ifsp_pct}%
                  </span>
                  <span className="text-xl font-mono font-bold text-emerald-700">
                    -&gt; {regionalResult.after_timely_ifsp_pct}%
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-emerald-700 font-medium">
                  +{(regionalResult.after_timely_ifsp_pct - regionalResult.before_timely_ifsp_pct).toFixed(1)} pts compliance gain
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-3.5">
                <div className="text-xs text-slate-500">Late Cases (&gt;45d)</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-sm font-mono line-through text-rose-600">
                    {regionalResult.before_breached_chains}/{regionalResult.total_cohort_chains}
                  </span>
                  <span className="text-xl font-mono font-bold text-emerald-700">
                    -&gt; {regionalResult.after_breached_chains}/{regionalResult.total_cohort_chains}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-emerald-700 font-medium">
                  {regionalResult.before_breached_chains - regionalResult.after_breached_chains} delays prevented
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-3.5">
                <div className="text-xs text-slate-500">Child-Days Saved</div>
                <div className="mt-1 text-xl font-mono font-bold text-indigo-700">
                  {regionalResult.total_child_days_saved} Days
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Faster care across district
                </div>
              </div>
            </div>

            {(regionalResult.agent_assessment?.source === 'adk' ||
              regionalResult.agent_assessment?.source === 'gemini') &&
              regionalResult.agent_assessment.summary && (
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 px-3 py-2.5 text-xs text-slate-800 flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-700 shrink-0" aria-hidden="true" />
                  <span>{humanizeDbProse(regionalResult.agent_assessment.summary)}</span>
                </div>
              )}

            <div className="space-y-2 pt-2 border-t border-slate-100">
              {regionalResult.intervention_breakdown.map((item, idx) => (
                <div
                  key={idx}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2.5 text-xs"
                >
                  <span className={item.active ? 'font-medium text-slate-900' : 'text-slate-400'}>
                    {humanizeDbProse(item.label)}
                  </span>
                  <span className="font-mono font-semibold text-slate-800 shrink-0">
                    {item.active
                      ? `-${item.chains_rescued} late cases · +${item.child_days_saved}d saved`
                      : 'Off'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {studioMode === 'CAPACITY_SANDBOX' && (
        <section
          aria-label="Live Mississippi Provider Queue and Surge Sandbox"
          className="bg-white rounded-lg border border-slate-200 p-5 space-y-4 tabular-nums"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-display font-bold text-slate-900">
                Live Clinic Waitlists
              </h2>
              <InfoHint
                position="bottom"
                align="left"
                text="Changes to clinic waitlists or bilingual staffing immediately recalculate wait days across Referral Intake, Route Case, and Fairness Audit."
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <HintTooltip
                position="bottom"
                text="Add +15 waiting referrals to every Delta evaluation center to see how routes automatically rebalance."
              >
                <button
                  type="button"
                  disabled={isMutatingCapacity}
                  onClick={() =>
                    triggerCapacityMutation({ action: 'SURGE_DELTA_15' })
                  }
                  className="h-8 px-3 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-950 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Flame className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                  <span>Simulate +15 Delta Surge</span>
                </button>
              </HintTooltip>

              <HintTooltip
                position="bottom"
                align="right"
                text="Restore all Mississippi clinic waitlists and staffing to their default baseline."
              >
                <button
                  type="button"
                  disabled={isMutatingCapacity}
                  onClick={() =>
                    triggerCapacityMutation({ action: 'RESET_BASELINE' })
                  }
                  className="h-8 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset Waitlists</span>
                </button>
              </HintTooltip>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-2 font-semibold">Clinic / Team</th>
                  <th className="py-2 px-2 font-semibold whitespace-nowrap">Role</th>
                  <th className="py-2 px-2 font-semibold text-right whitespace-nowrap">Distance</th>
                  <th className="py-2 px-2 font-semibold text-right whitespace-nowrap">Waiting / Slots</th>
                  <th className="py-2 px-2 font-semibold text-right whitespace-nowrap">Wait</th>
                  <th className="py-2 px-2 font-semibold whitespace-nowrap">Staffing</th>
                  <th className="py-2 pl-2 font-semibold text-right whitespace-nowrap">Queue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...evalHubs, ...vendors].map((node) => {
                  const cleanName = cleanOrgName(
                    node.synthetic_organization_name,
                    node.provider_id
                  );
                  return (
                    <tr key={node.provider_id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 pr-2 min-w-0">
                        <HintTooltip
                          position="top"
                          align="left"
                          text={`${friendlyProviderTag(node.provider_id)} · ${node.accepts_medicaid ? 'Accepts Medicaid' : 'Private Insurance Only'}`}
                        >
                          <span className="font-semibold text-slate-900 leading-snug">
                            {cleanName}
                          </span>
                        </HintTooltip>
                      </td>
                      <td className="py-2.5 px-2 text-slate-600 whitespace-nowrap">
                        {node.node_role === 'Multidisciplinary_Eval_Hub'
                          ? 'Eval Center'
                          : 'Therapy Team'}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-slate-700 whitespace-nowrap">
                        {node.distance_km.toFixed(1)} km
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono whitespace-nowrap">
                        <strong className="text-slate-900">{node.active_waitlist_count}</strong>
                        <span className="text-slate-400"> / </span>
                        <span className="text-slate-600">{node.monthly_slot_capacity}</span>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono font-semibold text-emerald-700 whitespace-nowrap">
                        {node.median_internal_wait_days}d
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <HintTooltip
                          position="top"
                          text="Toggle Spanish-English bilingual evaluation capability at this clinic."
                        >
                          <button
                            type="button"
                            disabled={isMutatingCapacity}
                            onClick={() =>
                              triggerCapacityMutation({
                                action: 'UPDATE_NODE',
                                provider_id: node.provider_id,
                                bilingual_services_listed: !node.bilingual_services_listed,
                              })
                            }
                            className={`px-2 py-1 rounded border text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                              node.bilingual_services_listed
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-slate-200 bg-slate-50 text-slate-600'
                            }`}
                          >
                            {node.bilingual_services_listed ? 'Bilingual' : 'English'}
                          </button>
                        </HintTooltip>
                      </td>
                      <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <HintTooltip
                            position="top"
                            align="right"
                            text={`Remove 5 waiting referrals from ${cleanName}`}
                          >
                            <button
                              type="button"
                              disabled={isMutatingCapacity || node.active_waitlist_count <= 0}
                              aria-label={`Decrease waitlist for ${cleanName} by 5`}
                              onClick={() =>
                                triggerCapacityMutation({
                                  action: 'UPDATE_NODE',
                                  provider_id: node.provider_id,
                                  active_waitlist_count: Math.max(
                                    0,
                                    node.active_waitlist_count - 5
                                  ),
                                })
                              }
                              className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 font-mono text-[11px] font-semibold text-slate-700 cursor-pointer"
                            >
                              -5
                            </button>
                          </HintTooltip>
                          <HintTooltip
                            position="top"
                            align="right"
                            text={`Add 10 waiting referrals to ${cleanName}`}
                          >
                            <button
                              type="button"
                              disabled={isMutatingCapacity}
                              aria-label={`Increase waitlist for ${cleanName} by 10`}
                              onClick={() =>
                                triggerCapacityMutation({
                                  action: 'UPDATE_NODE',
                                  provider_id: node.provider_id,
                                  active_waitlist_count: node.active_waitlist_count + 10,
                                })
                              }
                              className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 font-mono text-[11px] font-semibold text-slate-700 cursor-pointer"
                            >
                              +10
                            </button>
                          </HintTooltip>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
