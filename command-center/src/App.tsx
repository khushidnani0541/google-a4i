/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ClipboardCheck,
  GitFork,
  Scale,
  Sliders,
} from 'lucide-react';
import type {
  ActiveInFlightCase,
  AgentInsight,
  CanonicalIntakeCase,
  CareNode,
  ManualWhatIfResponse,
  MsdhForm1037SubmissionReceipt,
  ObservatoryDatasetResponse,
  PathwayRoute,
  ProviderCapacityMutationRequest,
  RoutingRecommendationResponse,
  SampleFormPreset,
  SidebarTabId,
  StateCode,
} from './types/domain';
import {
  getProvidersForState,
  SAMPLE_FORM_PRESETS,
} from './data/mockMultiStateData';
import {
  approveAndDispatchPathway,
  fetchAgentInsight,
  fetchIntakeScenarios,
  fetchLiveProviders,
  fetchObservatoryData,
  fetchRoutingRecommendations,
  getAdkActivitySnapshot,
  mutateProviderCapacity,
  subscribeAdkActivity,
  type AdkActivitySnapshot,
} from './services/api';
import {
  buildObservatoryDataset,
  computeRoutingRecommendations,
} from './utils/graphEngine';
import { TopGlobalHeader } from './components/TopGlobalHeader';
import { ClarificationCoPilotDrawer } from './components/ClarificationCoPilotDrawer';
import { Tab1IntakeReadiness } from './components/Tab1IntakeReadiness';
import { Tab2PathwayRouting } from './components/Tab2PathwayRouting';
import { Tab3WhatIfSimulator } from './components/Tab3WhatIfSimulator';
import { Tab4CaseObservatory } from './components/Tab4CaseObservatory';
import { Tab5EquityAndBounceAudit } from './components/Tab5EquityAndBounceAudit';
import { OfficialPathwayBriefModal } from './components/OfficialPathwayBriefModal';
import { HintTooltip, InfoHint } from './components/HintTooltip';
import { friendlyCaseName } from './utils/uiAliases';

const SIDEBAR_TABS: {
  id: SidebarTabId;
  shortNum: string;
  label: string;
  tooltip: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'intake',
    shortNum: '01',
    label: 'Referral Intake',
    tooltip:
      'Scan a referral fax or submit a new Mississippi First Steps form to start the 45-day clock.',
    Icon: ClipboardCheck,
  },
  {
    id: 'routing',
    shortNum: '02',
    label: 'Route Case',
    tooltip:
      'Compare scored under-45-day care paths against the blocked fax route and send bilingual family instructions.',
    Icon: GitFork,
  },
  {
    id: 'whatif',
    shortNum: '03',
    label: 'What-If Lab',
    tooltip:
      'Test clinic swaps, regional hub digitization, or live waitlist surges.',
    Icon: Sliders,
  },
  {
    id: 'observatory',
    shortNum: '04',
    label: 'Case Queue',
    tooltip:
      'Monitor active toddlers in flight, rescue slipping referrals, and inspect past journeys.',
    Icon: Activity,
  },
  {
    id: 'equity',
    shortNum: '05',
    label: 'Bottleneck & Equity',
    tooltip:
      'See why standard waitlist views miss upstream fax bottlenecks and verify post-routing fairness.',
    Icon: Scale,
  },
];

export default function App() {
  const activeState: StateCode = 'MS';
  const initialPreset = SAMPLE_FORM_PRESETS[0];

  const [activeTab, setActiveTab] = useState<SidebarTabId>('intake');
  const [activeCoordinatorId, setActiveCoordinatorId] = useState<string>(
    initialPreset.coordinator_hub_id
  );
  const [activeCase, setActiveCase] = useState<CanonicalIntakeCase>(
    initialPreset.intake_case
  );

  const [liveProviders, setLiveProviders] = useState<CareNode[]>(() =>
    getProvidersForState('MS')
  );

  const [submittedReceipts, setSubmittedReceipts] = useState<
    MsdhForm1037SubmissionReceipt[]
  >([]);

  const [engineRouting, setRoutingData] =
    useState<RoutingRecommendationResponse>(() =>
      computeRoutingRecommendations(initialPreset.intake_case)
    );

  const insightKey = [
    activeCase.state_code,
    activeCase.child_home_tract_geoid,
    activeCase.primary_home_language,
    activeCase.medicaid_required,
    activeCase.coordinator_hub_id,
  ].join('|');

  const [agentInsight, setAgentInsight] = useState<{
    key: string;
    data: AgentInsight;
  } | null>(null);

  const [adkActivity, setAdkActivity] = useState<AdkActivitySnapshot>(() =>
    getAdkActivitySnapshot()
  );

  useEffect(() => {
    return subscribeAdkActivity(setAdkActivity);
  }, []);

  const [sampleScenarios, setSampleScenarios] = useState<SampleFormPreset[]>(
    () => SAMPLE_FORM_PRESETS
  );

  useEffect(() => {
    let mounted = true;
    if (
      engineRouting.case_id === activeCase.case_id &&
      engineRouting.agent_insight?.status === 'ready'
    ) {
      setAgentInsight({ key: insightKey, data: engineRouting.agent_insight });
      return;
    }
    setAgentInsight({
      key: insightKey,
      data: { status: 'loading', source: 'adk' },
    });
    fetchAgentInsight(activeCase).then((data) => {
      if (mounted) setAgentInsight({ key: insightKey, data });
    });
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [insightKey, engineRouting.case_id, engineRouting.agent_insight?.status]);

  const routingData = useMemo<RoutingRecommendationResponse>(() => {
    const ins =
      agentInsight && agentInsight.key === insightKey
        ? agentInsight.data
        : undefined;
    if (!ins) return engineRouting;
    return {
      ...engineRouting,
      agent_insight: ins,
      regional_bounce_hub_warning:
        ins.status === 'ready' && ins.hub_warning
          ? ins.hub_warning
          : engineRouting.regional_bounce_hub_warning,
    };
  }, [engineRouting, agentInsight, insightKey]);

  const [observatoryData, setObservatoryData] =
    useState<ObservatoryDatasetResponse>(() =>
      buildObservatoryDataset(activeState)
    );

  const [newlyApprovedCases, setNewlyApprovedCases] = useState<
    ActiveInFlightCase[]
  >([]);

  const [approvedBriefPathway, setApprovedBriefPathway] =
    useState<PathwayRoute | null>(null);
  const [isDispatchingPathway, setIsDispatchingPathway] =
    useState<boolean>(false);

  const [whatIfSeed, setWhatIfSeed] = useState<{
    evalId?: string;
    vendorId?: string;
  }>({});

  const [latestWhatIfSummary, setLatestWhatIfSummary] = useState<
    ManualWhatIfResponse | undefined
  >(undefined);

  const [inspectedHistoricalChainId, setInspectedHistoricalChainId] = useState<
    string | undefined
  >(undefined);

  const [isChatOpen, setIsChatOpen] = useState<boolean>(false);

  useEffect(() => {
    let mounted = true;
    fetchLiveProviders('MS').then((providers) => {
      if (mounted && providers.length > 0) {
        setLiveProviders(providers);
      }
    });
    fetchObservatoryData('MS').then((obs) => {
      if (mounted) {
        setObservatoryData(obs);
      }
    });
    fetchIntakeScenarios('MS').then((scenarios) => {
      if (mounted && scenarios.length > 0) {
        setSampleScenarios(scenarios);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    setRoutingData(computeRoutingRecommendations(activeCase, liveProviders));
    fetchRoutingRecommendations(activeCase, liveProviders)
      .then((res) => {
        if (mounted) setRoutingData(res);
      })
      .catch(() => {
        if (mounted) {
          setRoutingData(
            computeRoutingRecommendations(activeCase, liveProviders)
          );
        }
      });
    return () => {
      mounted = false;
    };
  }, [activeCase, liveProviders]);

  const handleSelectCoordinator = (hubId: string) => {
    setActiveCoordinatorId(hubId);
    setActiveCase((prev) => ({
      ...prev,
      coordinator_hub_id: hubId,
    }));
  };

  const handleApplyPreset = (preset: SampleFormPreset) => {
    setActiveCoordinatorId(preset.coordinator_hub_id);
    setActiveCase(preset.intake_case);
    setWhatIfSeed({});
  };

  const handleForm1037Submitted = async (
    receipt: MsdhForm1037SubmissionReceipt
  ) => {
    const submittedCase = receipt.intake_case;
    setSubmittedReceipts((prev) => [
      receipt,
      ...prev.filter((r) => r.intake_case.case_id !== submittedCase.case_id),
    ]);
    setActiveCoordinatorId(submittedCase.coordinator_hub_id);
    setActiveCase(submittedCase);
    setWhatIfSeed({});
    setActiveTab('routing');

    const [freshObs, freshRouting] = await Promise.all([
      fetchObservatoryData('MS', liveProviders),
      fetchRoutingRecommendations(submittedCase, liveProviders),
    ]);
    setObservatoryData(freshObs);
    setRoutingData(freshRouting);
  };

  const handleApprovePathway = async (pathway: PathwayRoute) => {
    setIsDispatchingPathway(true);
    try {
      const dispatchRes = await approveAndDispatchPathway(activeCase, pathway);
      setLiveProviders(dispatchRes.live_providers);
      setObservatoryData(dispatchRes.observatory);
      setRoutingData(dispatchRes.routing);
      setApprovedBriefPathway(pathway);
    } catch {
      setApprovedBriefPathway(pathway);
      const targetNode =
        pathway.nodes[2] ?? pathway.nodes[pathway.nodes.length - 1];
      const fallbackItem: ActiveInFlightCase = {
        case_id: activeCase.case_id,
        state_code: activeCase.state_code,
        child_age_months: activeCase.child_age_months,
        primary_home_language: activeCase.primary_home_language,
        medicaid_required: activeCase.medicaid_required,
        concern_domain: activeCase.concern_domain,
        current_custodian_id: targetNode.provider_id,
        current_custodian_name: targetNode.synthetic_organization_name,
        current_custodian_role: targetNode.node_role,
        current_hop: 2,
        total_hops_planned: pathway.nodes.length === 3 ? 2 : 3,
        days_elapsed: 1,
        days_remaining_to_45: 44,
        projected_completion_day: pathway.total_expected_days,
        latest_case_update: `Dispatched ${pathway.title} (${pathway.total_expected_days}d est.).`,
        responsible_contact: targetNode.contact_title,
        recommended_next_step: activeCase.written_eval_consent_obtained
          ? pathway.transport_action_required
            ? 'Book Ride'
            : 'Confirm Therapy'
          : 'Request Consent',
        is_newly_approved: true,
      };
      setNewlyApprovedCases((prev) => [
        fallbackItem,
        ...prev.filter((item) => item.case_id !== fallbackItem.case_id),
      ]);
    } finally {
      setIsDispatchingPathway(false);
    }
  };

  const handleMutateProviderCapacity = async (
    mutation: ProviderCapacityMutationRequest
  ) => {
    const res = await mutateProviderCapacity(mutation);
    setLiveProviders(res.providers);
    setObservatoryData(res.observatory);
  };

  const handleOpenInWhatIf = (pathway: PathwayRoute) => {
    const evalNode = pathway.nodes.find(
      (n) => n.node_role === 'Multidisciplinary_Eval_Hub'
    );
    const vendorNode = pathway.nodes.find(
      (n) => n.node_role === 'EI_Therapy_Vendor'
    );
    setWhatIfSeed({
      evalId: evalNode?.provider_id,
      vendorId: vendorNode?.provider_id,
    });
    setActiveTab('whatif');
  };

  const handleOpenQueueCaseInRouting = (item: ActiveInFlightCase) => {
    const childAlias = friendlyCaseName(item.case_id);
    setActiveCase((prev) => ({
      ...prev,
      case_id: item.case_id,
      child_Display_Label: `${item.case_id} (${childAlias}, ${item.child_age_months}m)`,
      child_age_months: item.child_age_months,
      primary_home_language: item.primary_home_language,
      medicaid_required: item.medicaid_required,
      concern_domain: item.concern_domain,
      written_eval_consent_obtained: true,
    }));
    setActiveTab('routing');
  };

  const handleWhatIfResultChange = useCallback((res: ManualWhatIfResponse) => {
    setLatestWhatIfSummary(res);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopGlobalHeader
        activeCoordinatorId={activeCoordinatorId}
        onSelectCoordinator={handleSelectCoordinator}
        activeCase={activeCase}
        liveProviders={liveProviders}
        isChatOpen={isChatOpen}
        onToggleChat={() => setIsChatOpen((v) => !v)}
        isAgentThinking={adkActivity.isThinking}
        agentThinkingLabel={adkActivity.activeLabel}
      />

      <div className="flex-1 flex flex-col lg:flex-row">
        {/* Clean Single-Line Left Sidebar Navigation with Tooltips */}
        <nav
          aria-label="Primary Sections"
          className="w-full lg:w-56 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 p-3 lg:sticky lg:top-[5.75rem] lg:h-[calc(100vh-5.75rem)] flex lg:flex-col justify-between overflow-x-auto lg:overflow-visible z-20"
        >
          <div className="flex lg:flex-col gap-1 min-w-max lg:min-w-0">
            {SIDEBAR_TABS.map(({ id, shortNum, label, tooltip, Icon }) => {
              const isActive = activeTab === id;
              return (
                <HintTooltip
                  key={id}
                  position="bottom"
                  align="left"
                  text={tooltip}
                  className="w-full"
                >
                  <button
                    type="button"
                    onClick={() => setActiveTab(id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full text-left rounded-lg px-3 py-2.5 flex items-center gap-2.5 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-indigo-50 text-indigo-950 border border-indigo-200'
                        : 'text-slate-700 hover:bg-slate-100 border border-transparent'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-indigo-700' : 'text-slate-400'
                      }`}
                    />
                    <span className="text-xs font-semibold whitespace-nowrap">
                      {shortNum}. {label}
                    </span>
                  </button>
                </HintTooltip>
              );
            })}
          </div>

          <div className="hidden lg:flex items-center justify-between pt-3 border-t border-slate-200 text-xs text-slate-600">
            <span className="font-medium">45-Day Care Plan Rule</span>
            <InfoHint
              position="top"
              align="left"
              label="45-day federal rule"
              text="Federal IDEA Part C (34 CFR § 303.310) requires evaluation and an initial family service plan within 45 calendar days of referral receipt, before toddlers turn 36 months."
            />
          </div>
        </nav>

        {/* Central Active Tab Viewport */}
        <main className="flex-1 min-w-0 p-4 lg:p-6">
          {activeTab === 'intake' && (
            <Tab1IntakeReadiness
              activeCase={activeCase}
              routingData={routingData}
              liveProviders={liveProviders}
              scenarios={sampleScenarios}
              submittedReceipts={submittedReceipts}
              onApplyPreset={handleApplyPreset}
              onUpdateCase={setActiveCase}
              onForm1037Submitted={handleForm1037Submitted}
            />
          )}

          {activeTab === 'routing' && (
            <Tab2PathwayRouting
              activeCase={activeCase}
              routingData={routingData}
              isDispatching={isDispatchingPathway}
              onApprovePathway={handleApprovePathway}
              onOpenInWhatIf={handleOpenInWhatIf}
            />
          )}

          {activeTab === 'whatif' && (
            <Tab3WhatIfSimulator
              activeState={activeState}
              activeCoordinatorId={activeCoordinatorId}
              activeCase={activeCase}
              liveProviders={liveProviders}
              onMutateProviderCapacity={handleMutateProviderCapacity}
              initialEvalHubId={whatIfSeed.evalId}
              initialVendorId={whatIfSeed.vendorId}
              onWhatIfResultChange={handleWhatIfResultChange}
            />
          )}

          {activeTab === 'observatory' && (
            <Tab4CaseObservatory
              observatoryData={observatoryData}
              newlyApprovedCases={newlyApprovedCases}
              onInspectHistoricalChain={setInspectedHistoricalChainId}
              onOpenCaseInRouting={handleOpenQueueCaseInRouting}
              onWatchlistUpdated={(updated) =>
                setObservatoryData((prev) => ({
                  ...prev,
                  active_watchlist: updated,
                }))
              }
            />
          )}

          {activeTab === 'equity' && (
            <Tab5EquityAndBounceAudit observatoryData={observatoryData} />
          )}
        </main>

        <ClarificationCoPilotDrawer
          isOpen={isChatOpen}
          onClose={() => setIsChatOpen(false)}
          activeState={activeState}
          activeCoordinatorId={activeCoordinatorId}
          activeCase={activeCase}
          routingSummary={routingData}
          whatIfSummary={latestWhatIfSummary}
          inspectedHistoricalChainId={inspectedHistoricalChainId}
        />
      </div>

      {approvedBriefPathway && (
        <OfficialPathwayBriefModal
          isOpen={Boolean(approvedBriefPathway)}
          onClose={() => setApprovedBriefPathway(null)}
          intakeCase={activeCase}
          selectedPath={approvedBriefPathway}
          routingData={routingData}
        />
      )}
    </div>
  );
}
