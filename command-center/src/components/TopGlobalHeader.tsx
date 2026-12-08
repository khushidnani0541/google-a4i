import React from 'react';
import {
  Building2,
  Loader2,
  MapPin,
  MessageSquareText,
} from 'lucide-react';
import type { CanonicalIntakeCase, CareNode } from '../types/domain';
import {
  getProvidersForState,
  STATE_PROGRAMS,
} from '../data/mockMultiStateData';
import {
  cleanOrgName,
  friendlyCaseName,
  friendlyTractName,
} from '../utils/uiAliases';
import { HintTooltip, InfoHint } from './HintTooltip';

interface TopGlobalHeaderProps {
  activeCoordinatorId: string;
  onSelectCoordinator: (providerId: string) => void;
  activeCase: CanonicalIntakeCase;
  liveProviders?: CareNode[];
  isChatOpen: boolean;
  onToggleChat: () => void;
  isAgentThinking?: boolean;
  agentThinkingLabel?: string;
}

export const TopGlobalHeader: React.FC<TopGlobalHeaderProps> = ({
  activeCoordinatorId,
  onSelectCoordinator,
  activeCase,
  liveProviders,
  isChatOpen,
  onToggleChat,
  isAgentThinking = false,
  agentThinkingLabel = 'Agent thinking...',
}) => {
  const meta = STATE_PROGRAMS.MS;
  const sourceProviders =
    liveProviders && liveProviders.length > 0
      ? liveProviders
      : getProvidersForState('MS');
  const coordinatorNodes: CareNode[] = sourceProviders.filter(
    (n) => n.node_role === 'Part_C_Intake_Coordinator'
  );

  const childAlias = friendlyCaseName(
    activeCase.case_id,
    activeCase.child_Display_Label
  );
  const areaAlias = friendlyTractName(activeCase.child_home_tract_geoid);

  return (
    <header className="bg-white border-b border-slate-200 lg:sticky lg:top-0 z-30">
      <div className="px-4 lg:px-6 py-2.5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        {/* Clean 1-Line Brand Identity + Tooltip */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-indigo-700 text-white flex items-center justify-center font-display font-bold text-sm shrink-0">
            FM
          </div>
          <span className="text-sm font-display font-bold text-slate-900 truncate">
            First Milestones · Mississippi First Steps
          </span>
          <span
            data-testid="synthetic-data-banner"
            className="hidden sm:inline-flex items-center px-2 py-0.5 rounded border border-amber-200 bg-amber-50 text-[11px] font-medium text-amber-900 whitespace-nowrap"
          >
            Synthetic Demo Clinics · Real MS Census Data
          </span>
          <InfoHint
            position="bottom"
            align="left"
            label="About this workspace"
            text="Early Intervention coordinator workspace enforcing the federal 45-day care-plan rule (IDEA Part C). Uses simulated clinics paired with real Mississippi Census neighborhood data."
          />
        </div>

        {/* Right Controls with Hover Tooltips & Top-Right Agent Thinking UI */}
        <div className="flex flex-wrap items-center justify-end gap-3 shrink-0">
          <HintTooltip
            position="bottom"
            text="Statewide share of referred Mississippi toddlers receiving their care plan within 45 days."
          >
            <div className="flex items-center gap-1.5 text-xs text-slate-700 cursor-default">
              <MapPin className="w-3.5 h-3.5 text-indigo-700 shrink-0" aria-hidden="true" />
              <span className="font-semibold text-slate-900 whitespace-nowrap">
                Mississippi
              </span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="text-rose-700 font-mono font-semibold tabular-nums whitespace-nowrap">
                {meta.timely_ifsp_pct}% On-Time
              </span>
            </div>
          </HintTooltip>

          <HintTooltip
            position="bottom"
            text="Switch your regional Mississippi First Steps intake hub."
          >
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="global-coordinator-select"
                className="text-xs font-medium text-slate-600 whitespace-nowrap shrink-0 inline-flex items-center gap-1"
              >
                <Building2 className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>Intake Hub:</span>
              </label>
              <select
                id="global-coordinator-select"
                aria-label="Select Regional Intake Hub"
                value={activeCoordinatorId}
                onChange={(e) => onSelectCoordinator(e.target.value)}
                className="h-9 sm:w-56 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 cursor-pointer"
              >
                {coordinatorNodes.map((hub) => (
                  <option key={hub.provider_id} value={hub.provider_id}>
                    {cleanOrgName(hub.synthetic_organization_name, hub.provider_id)}
                  </option>
                ))}
              </select>
            </div>
          </HintTooltip>

          <HintTooltip
            position="bottom"
            align="right"
            text={
              isChatOpen
                ? 'Hide the Co-Pilot assistant panel.'
                : 'Open the Co-Pilot assistant to ask routing questions.'
            }
          >
            <button
              type="button"
              onClick={onToggleChat}
              aria-expanded={isChatOpen}
              className={`h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isChatOpen
                  ? 'bg-indigo-700 text-white hover:bg-indigo-800'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              <MessageSquareText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isChatOpen ? 'Hide Co-Pilot' : 'Open Co-Pilot'}</span>
            </button>
          </HintTooltip>

          {isAgentThinking && (
            <HintTooltip
              position="bottom"
              align="right"
              text={agentThinkingLabel || 'Waiting for live ADK agent response...'}
            >
              <div
                role="status"
                aria-live="polite"
                data-testid="adk-thinking-indicator"
                className="h-9 px-3 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-800 text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-default"
              >
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-500 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-700" />
                </span>
                <Loader2 className="w-3.5 h-3.5 text-indigo-700 animate-spin" aria-hidden="true" />
                <span>Agent thinking...</span>
              </div>
            </HintTooltip>
          )}
        </div>
      </div>

      {/* Minimal Active Child Summary Strip */}
      <div className="px-4 lg:px-6 py-1.5 bg-slate-50 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-slate-700">
          <span className="text-slate-500">Active Child:</span>
          <HintTooltip
            position="bottom"
            align="left"
            text={`Referral ID: ${activeCase.case_id} · Census Area ${activeCase.child_home_tract_geoid}`}
          >
            <span className="font-semibold text-indigo-700 cursor-default">
              {childAlias}
            </span>
          </HintTooltip>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span
            className={`font-medium tabular-nums ${
              activeCase.child_age_months >= 33
                ? 'text-rose-700 font-semibold'
                : activeCase.child_age_months >= 30
                ? 'text-amber-700 font-semibold'
                : 'text-slate-700'
            }`}
          >
            {activeCase.child_age_months} mos
          </span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span>{activeCase.primary_home_language}</span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span>{activeCase.medicaid_required ? 'Medicaid' : 'Private Plan'}</span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span>{activeCase.has_vehicle ? 'Car Available' : 'No Car'}</span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="text-slate-600">{areaAlias}</span>
        </div>

        <HintTooltip
          position="bottom"
          align="right"
          text={
            activeCase.written_eval_consent_obtained
              ? 'Parent consent is signed — evaluation can start immediately.'
              : 'Referral clock has started, but parent signature is needed before Stop 3 evaluation (+3d buffer).'
          }
        >
          <span
            className={`font-medium tabular-nums cursor-default ${
              activeCase.written_eval_consent_obtained
                ? 'text-emerald-700'
                : 'text-amber-700'
            }`}
          >
            {activeCase.written_eval_consent_obtained
              ? 'Consent Signed'
              : 'Consent Needed (+3d)'}
          </span>
        </HintTooltip>
      </div>
    </header>
  );
};
