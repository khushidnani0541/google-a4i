import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  GitCommitHorizontal,
  Search,
} from 'lucide-react';
import type {
  ActiveInFlightCase,
  HistoricalCaseChain,
  ObservatoryDatasetResponse,
} from '../types/domain';
import {
  completeCaseNextStep,
  rescueAtRiskCase,
} from '../services/api';
import { PathwayChain } from './PathwayChain';
import { HintTooltip, InfoHint } from './HintTooltip';
import {
  cleanOrgName,
  friendlyCaseName,
  friendlyProviderTag,
  friendlyTractName,
  humanizeDbProse,
} from '../utils/uiAliases';

interface Tab4CaseObservatoryProps {
  observatoryData: ObservatoryDatasetResponse;
  newlyApprovedCases: ActiveInFlightCase[];
  onInspectHistoricalChain: (chainId: string) => void;
  onOpenCaseInRouting?: (item: ActiveInFlightCase) => void;
  onWatchlistUpdated?: (watchlist: ActiveInFlightCase[]) => void;
}

type ChainFilter =
  | 'ALL'
  | 'BREACHED'
  | '4_HOP_BOUNCE'
  | '3_HOP_STANDARD'
  | '2_HOP_FAST_TRACK';

interface RescuedCaseState {
  newCustodianName: string;
  newCustodianId: string;
  newProjectedDay: number;
  savedDays: number;
  statusSummary: string;
}

export const Tab4CaseObservatory: React.FC<Tab4CaseObservatoryProps> = ({
  observatoryData,
  newlyApprovedCases,
  onInspectHistoricalChain,
  onOpenCaseInRouting,
  onWatchlistUpdated,
}) => {
  const [chainFilter, setChainFilter] = useState<ChainFilter>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [completedActions, setCompletedActions] = useState<
    Record<string, string>
  >({});
  const [rescuedCases, setRescuedCases] = useState<
    Record<string, RescuedCaseState>
  >({});
  const [rescuingCaseIds, setRescuingCaseIds] = useState<Record<string, boolean>>({});
  const [updatingStepIds, setUpdatingStepIds] = useState<Record<string, boolean>>({});

  const combinedWatchlist = useMemo(() => {
    const stateApproved = newlyApprovedCases.filter(
      (c) => c.state_code === observatoryData.state_meta.state_code
    );
    const seen = new Set<string>();
    const merged: ActiveInFlightCase[] = [];
    for (const item of [...stateApproved, ...observatoryData.active_watchlist]) {
      if (!seen.has(item.case_id)) {
        seen.add(item.case_id);
        merged.push(item);
      }
    }
    return merged;
  }, [newlyApprovedCases, observatoryData]);

  const filteredHistoricalChains = useMemo(() => {
    return observatoryData.historical_chains.filter((chain) => {
      if (chainFilter === 'BREACHED' && !chain.breached_45d) return false;
      if (
        chainFilter === '4_HOP_BOUNCE' &&
        chain.category !== '4-Hop Re-Referral Bounce'
      )
        return false;
      if (
        chainFilter === '3_HOP_STANDARD' &&
        chain.category !== '3-Hop Standard'
      )
        return false;
      if (
        chainFilter === '2_HOP_FAST_TRACK' &&
        chain.category !== '2-Hop Fast-Track'
      )
        return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const childAlias = friendlyCaseName(chain.case_chain_id).toLowerCase();
        const communityAlias = friendlyTractName(
          chain.home_tract_geoid
        ).toLowerCase();
        return (
          childAlias.includes(q) ||
          communityAlias.includes(q) ||
          chain.case_chain_id.toLowerCase().includes(q) ||
          chain.outcome_summary.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [observatoryData.historical_chains, chainFilter, searchTerm]);

  const [selectedChainId, setSelectedChainId] = useState<string>(
    observatoryData.historical_chains[0]?.case_chain_id || ''
  );

  const activeHistoricalChain: HistoricalCaseChain | undefined =
    filteredHistoricalChains.find((c) => c.case_chain_id === selectedChainId) ||
    filteredHistoricalChains[0];

  const handleRescueAtRiskCase = async (item: ActiveInFlightCase) => {
    setRescuingCaseIds((prev) => ({ ...prev, [item.case_id]: true }));
    try {
      const res = await rescueAtRiskCase(item);
      setRescuedCases((prev) => ({
        ...prev,
        [item.case_id]: {
          newCustodianName: cleanOrgName(
            res.new_custodian_name,
            res.new_custodian_id
          ),
          newCustodianId: res.new_custodian_id,
          newProjectedDay: res.new_projected_day,
          savedDays: res.saved_days,
          statusSummary: res.status_summary,
        },
      }));
      if (res.updated_watchlist && onWatchlistUpdated) {
        onWatchlistUpdated(res.updated_watchlist);
      }
    } finally {
      setRescuingCaseIds((prev) => ({ ...prev, [item.case_id]: false }));
    }
  };

  const handleTriggerNextStep = async (item: ActiveInFlightCase) => {
    setUpdatingStepIds((prev) => ({ ...prev, [item.case_id]: true }));
    try {
      const res = await completeCaseNextStep(item);
      setCompletedActions((prev) => ({
        ...prev,
        [item.case_id]: res.completed_label,
      }));
      if (res.updated_watchlist && onWatchlistUpdated) {
        onWatchlistUpdated(res.updated_watchlist);
      }
    } finally {
      setUpdatingStepIds((prev) => ({ ...prev, [item.case_id]: false }));
    }
  };

  const friendlyCategory = (cat: HistoricalCaseChain['category']): string => {
    if (cat === '4-Hop Re-Referral Bounce') return '4-Stop Bounce';
    if (cat === '3-Hop Standard') return '3-Stop Standard';
    return '2-Stop Fast-Track';
  };

  return (
    <div className="space-y-5">
      {/* Clean Header */}
      <div className="bg-white rounded-lg border border-slate-200 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-display font-bold text-slate-900">
            Coordinator Case Queue
          </h1>
          <InfoHint
            position="bottom"
            align="left"
            label="Coordinator Case Queue overview"
            text="Monitor every toddler in flight against the 45-day deadline, rescue slipping referrals in one click, or inspect past multi-stop journeys below."
          />
        </div>
        <span className="text-xs font-semibold text-slate-700 tabular-nums">
          {combinedWatchlist.length} Active Children
        </span>
      </div>

      {/* TOP SECTION: Clean Single-View Coordinator Queue */}
      <section
        aria-label="Active Children in Flight"
        className="bg-white rounded-lg border border-slate-200 overflow-hidden"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-3 whitespace-nowrap">Child</th>
                <th className="py-2.5 px-3">Current Stop</th>
                <th className="py-2.5 px-3 whitespace-nowrap">45-Day Clock</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {combinedWatchlist.map((c) => {
                const rescue = rescuedCases[c.case_id];
                const projectedDay = rescue
                  ? rescue.newProjectedDay
                  : c.projected_completion_day;
                const custodianName = rescue
                  ? rescue.newCustodianName
                  : cleanOrgName(c.current_custodian_name, c.current_custodian_id);
                const custodianId = rescue
                  ? rescue.newCustodianId
                  : c.current_custodian_id;

                const progressPct = Math.min(100, (c.days_elapsed / 45) * 100);
                const isAtRisk =
                  !rescue &&
                  (projectedDay > 45 || c.days_remaining_to_45 <= 10);
                const actionDone = completedActions[c.case_id];
                const childAlias = friendlyCaseName(
                  c.case_id,
                  c.latest_case_update
                );
                const stopNumber = c.current_hop + 1;

                const shortActionLabel = c.recommended_next_step
                  .replace('Schedule NEMT Transport', 'Book Ride')
                  .replace('Request Eval Consent', 'Request Consent')
                  .replace('Confirm Therapy Slot', 'Confirm Therapy');

                return (
                  <tr
                    key={c.case_id}
                    className={`hover:bg-slate-50/80 transition-colors ${
                      rescue
                        ? 'bg-emerald-50/40'
                        : isAtRisk
                        ? 'bg-rose-50/30'
                        : c.is_newly_approved
                        ? 'bg-indigo-50/35'
                        : ''
                    }`}
                  >
                    <td className="py-3 px-3 align-top whitespace-nowrap">
                      <HintTooltip
                        position="top"
                        align="left"
                        text={`Case ${c.case_id} · ${c.concern_domain} · ${c.medicaid_required ? 'Medicaid' : 'Private Plan'}`}
                      >
                        <div className="font-bold text-slate-900">
                          {childAlias}
                        </div>
                      </HintTooltip>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-600 tabular-nums">
                        <span
                          className={
                            c.child_age_months >= 32
                              ? 'text-rose-700 font-semibold'
                              : ''
                          }
                        >
                          {c.child_age_months}m
                        </span>
                        <span>·</span>
                        <span>{c.primary_home_language}</span>
                        {c.days_elapsed <= 1 && (
                          <span className="rounded bg-indigo-100 text-indigo-800 px-1.5 py-0.5 text-[10px] font-semibold">
                            Fresh
                          </span>
                        )}
                        {isAtRisk && (
                          <span className="rounded bg-rose-100 text-rose-800 px-1.5 py-0.5 text-[10px] font-semibold">
                            Slipping
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-3 align-top max-w-[185px]">
                      <HintTooltip
                        position="top"
                        align="left"
                        text={`${friendlyProviderTag(custodianId)} · Contact: ${c.responsible_contact}`}
                      >
                        <div className="font-semibold text-slate-900 leading-snug">
                          {custodianName}
                        </div>
                      </HintTooltip>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        Stop {stopNumber} of {c.total_hops_planned + 1}
                      </div>
                    </td>

                    <td className="py-3 px-3 align-top w-32 tabular-nums whitespace-nowrap">
                      <div className="font-mono font-semibold text-slate-900 text-[11px]">
                        Day {c.days_elapsed}/45
                      </div>
                      <div
                        className={`text-[11px] font-semibold mb-1 ${
                          isAtRisk ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {rescue
                          ? `Day ${projectedDay} · Saved ${rescue.savedDays}d`
                          : isAtRisk
                          ? `Proj. Day ${projectedDay} Breach`
                          : `Est. Day ${projectedDay}`}
                      </div>
                      <div className="h-1.5 w-full rounded bg-slate-200 overflow-hidden">
                        <div
                          style={{ width: `${progressPct}%` }}
                          className={`h-full ${
                            isAtRisk ? 'bg-rose-600' : 'bg-emerald-600'
                          }`}
                        />
                      </div>
                    </td>

                    <td className="py-3 px-3 align-top text-slate-700 leading-snug">
                      {rescue
                        ? humanizeDbProse(rescue.statusSummary)
                        : humanizeDbProse(c.latest_case_update)}
                    </td>

                    <td className="py-3 px-3 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {rescue ? (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-100 border border-emerald-200 px-2 py-1 text-[11px] font-semibold text-emerald-800">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>On Track ({rescue.newProjectedDay}d)</span>
                          </span>
                        ) : isAtRisk ? (
                          <HintTooltip
                            position="top"
                            align="right"
                            text={`Do Nothing: projected Day ${c.projected_completion_day} breach. 1-Click Re-Route asks the ADK agent to pick the fastest compliant digital center.`}
                          >
                            <button
                              type="button"
                              disabled={Boolean(rescuingCaseIds[c.case_id])}
                              onClick={() => handleRescueAtRiskCase(c)}
                              className="h-7 px-2.5 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              {rescuingCaseIds[c.case_id] ? 'Re-Routing...' : '1-Click Re-Route'}
                            </button>
                          </HintTooltip>
                        ) : actionDone ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{actionDone}</span>
                          </span>
                        ) : (
                          <HintTooltip
                            position="top"
                            align="right"
                            text={`Complete next step for ${childAlias}: ${shortActionLabel}`}
                          >
                            <button
                              type="button"
                              disabled={Boolean(updatingStepIds[c.case_id])}
                              onClick={() => handleTriggerNextStep(c)}
                              className="h-7 px-2.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              {updatingStepIds[c.case_id] ? 'Saving...' : shortActionLabel}
                            </button>
                          </HintTooltip>
                        )}

                        {onOpenCaseInRouting && (
                          <HintTooltip
                            position="top"
                            align="right"
                            text={`Open ${childAlias} in Route Case to compare scored care paths`}
                          >
                            <button
                              type="button"
                              onClick={() => onOpenCaseInRouting(c)}
                              aria-label={`Open ${childAlias} in Route Case`}
                              className="h-7 px-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              <span>Open</span>
                              <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </HintTooltip>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* BOTTOM SECTION: Past Referral Journeys (Counterfactual Explorer) */}
      <section
        aria-label="Past Referral Journeys"
        className="bg-white rounded-lg border border-slate-200 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-display font-bold text-slate-900">
              Past Referral Journeys
            </h2>
            <InfoHint
              position="top"
              align="left"
              text="Click any completed referral below (like Tom H.'s 73-day 4-stop fax bounce) to see every clinic stop, delivery method, and wait time."
            />
          </div>

          <div className="relative w-56">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Search past referral journeys by child or community"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search child or town..."
              className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>
        </div>

        {/* Clean Filter Pills */}
        <div
          role="group"
          aria-label="Filter past journeys"
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit"
        >
          {(
            [
              ['ALL', 'All', 'Show all historical referral journeys'],
              ['BREACHED', 'Over 45d', 'Show journeys that missed the 45-day deadline'],
              ['4_HOP_BOUNCE', '4-Stop Bounces', 'Show cases forced to re-route after an evaluation bounce'],
              ['3_HOP_STANDARD', '3-Stop Standard', 'Show standard timely 3-stop journeys'],
              ['2_HOP_FAST_TRACK', '2-Stop Fast-Track', 'Show NICU / medical auto-eligible fast-track cases'],
            ] as [ChainFilter, string, string][]
          ).map(([id, label, tip]) => (
            <HintTooltip key={id} position="top" text={tip}>
              <button
                type="button"
                onClick={() => setChainFilter(id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  chainFilter === id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            </HintTooltip>
          ))}
        </div>

        {filteredHistoricalChains.length === 0 ? (
          <div className="rounded-lg border border-slate-200 p-6 text-center space-y-2">
            <p className="text-xs font-semibold text-slate-700">
              No past journeys match this filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setChainFilter('ALL');
                setSearchTerm('');
              }}
              className="h-8 px-3 rounded-lg bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
            >
              Show All Journeys
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-2.5">
              {filteredHistoricalChains.map((chain) => {
                const isSelected =
                  activeHistoricalChain?.case_chain_id === chain.case_chain_id;
                const childAlias = friendlyCaseName(chain.case_chain_id);
                const townShort = friendlyTractName(chain.home_tract_geoid).split('·')[0].trim();

                return (
                  <HintTooltip
                    key={chain.case_chain_id}
                    position="top"
                    text={humanizeDbProse(chain.outcome_summary)}
                    className="w-full"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedChainId(chain.case_chain_id);
                        onInspectHistoricalChain(chain.case_chain_id);
                      }}
                      className={`w-full text-left rounded-lg border p-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-indigo-600 bg-indigo-50/50'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-xs">
                        <span className="font-bold text-slate-900">
                          {childAlias}
                        </span>
                        <span
                          className={`font-mono font-bold tabular-nums ${
                            chain.breached_45d ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                        >
                          {chain.total_days}d
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] font-medium text-slate-700">
                        {friendlyCategory(chain.category)}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                        {chain.child_age_months}m · {chain.primary_home_language} · {townShort}
                      </div>
                    </button>
                  </HintTooltip>
                );
              })}
            </div>

            {activeHistoricalChain && (
              <div className="rounded-lg border border-slate-200 bg-slate-50/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <GitCommitHorizontal
                      className="w-4 h-4 text-indigo-700"
                      aria-hidden="true"
                    />
                    <span className="font-bold text-slate-900">
                      {friendlyCaseName(activeHistoricalChain.case_chain_id)}
                    </span>
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-700">
                      {friendlyCategory(activeHistoricalChain.category)}
                    </span>
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span className="text-slate-600">
                      {friendlyTractName(activeHistoricalChain.home_tract_geoid)}
                    </span>
                    <InfoHint
                      position="top"
                      text={humanizeDbProse(activeHistoricalChain.outcome_summary)}
                    />
                  </div>

                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums">
                    {activeHistoricalChain.breached_45d ? (
                      <span className="text-rose-700 inline-flex items-center gap-1">
                        <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                        Over 45d Limit: {activeHistoricalChain.total_days} Days
                      </span>
                    ) : (
                      <span className="text-emerald-700 inline-flex items-center gap-1">
                        <Clock className="w-4 h-4" aria-hidden="true" />
                        On Time: {activeHistoricalChain.total_days} Days
                      </span>
                    )}
                  </div>
                </div>

                <PathwayChain pathway={activeHistoricalChain.pathway} />
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};
