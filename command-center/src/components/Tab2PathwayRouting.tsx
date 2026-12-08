import React, { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileCheck2,
  Sliders,
  Sparkles,
} from 'lucide-react';
import type {
  CanonicalIntakeCase,
  PathwayRoute,
  RoutingRecommendationResponse,
} from '../types/domain';
import {
  computeRouteScore,
  friendlyCaseName,
  friendlyTractName,
  humanizeDbProse,
} from '../utils/uiAliases';
import { HintTooltip, InfoHint } from './HintTooltip';
import { PathwayChain } from './PathwayChain';

interface Tab2PathwayRoutingProps {
  activeCase: CanonicalIntakeCase;
  routingData: RoutingRecommendationResponse;
  isDispatching?: boolean;
  onApprovePathway: (pathway: PathwayRoute) => void;
  onOpenInWhatIf: (pathway: PathwayRoute) => void;
}

export const Tab2PathwayRouting: React.FC<Tab2PathwayRoutingProps> = ({
  activeCase,
  routingData,
  isDispatching,
  onApprovePathway,
  onOpenInWhatIf,
}) => {
  const cf = routingData.counterfactual_status_quo;
  const exec = routingData.pipeline_execution;
  const [showPipelineQueries, setShowPipelineQueries] = useState<boolean>(false);

  const childAlias = friendlyCaseName(
    activeCase.case_id,
    activeCase.child_Display_Label
  );
  const areaAlias = friendlyTractName(activeCase.child_home_tract_geoid);
  const cfScore = computeRouteScore(
    cf.total_expected_days,
    cf.cumulative_dropoff_risk_pct,
    cf.compliant_45d
  );

  return (
    <div className="space-y-5">
      {/* Clean Header + Verified Minimum Requirements Strip */}
      <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-display font-bold text-slate-900">
                Route Case — {childAlias}
              </h1>
              <span className="text-xs text-slate-500">
                ({activeCase.child_age_months} mos · {areaAlias})
              </span>
              <InfoHint
                position="bottom"
                align="left"
                text="Compares the old paper-fax path against verified digital routes that match every family requirement and finish within 45 days."
              />
            </div>

            {/* Verified Minimum Requirements Checkmarks */}
            <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-700 pt-0.5">
              <HintTooltip
                position="bottom"
                align="left"
                text={
                  routingData.language_support_mode === 'TELE_INTERPRETER_ESCALATED'
                    ? `Local clinics staff English/Spanish teams only — ${activeCase.primary_home_language} uses a certified Medical Tele-Interpreter (+2d setup).`
                    : "Only clinics matching the family's home language are eligible."
                }
              >
                {routingData.language_support_mode === 'TELE_INTERPRETER_ESCALATED' ? (
                  <span className="inline-flex items-center gap-1 text-amber-800 cursor-default">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                    <span>{activeCase.primary_home_language} · Tele-Interpreter (+2d)</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-emerald-800 cursor-default">
                    <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    <span>{activeCase.primary_home_language}</span>
                  </span>
                )}
              </HintTooltip>

              <span className="text-slate-300" aria-hidden="true">·</span>

              <HintTooltip
                position="bottom"
                text="Verified payer acceptance prevents mid-journey billing rejections."
              >
                <span className="inline-flex items-center gap-1 text-emerald-800 cursor-default">
                  <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                  <span>
                    {activeCase.medicaid_required ? 'Medicaid' : 'Private Plan'}
                  </span>
                </span>
              </HintTooltip>

              <span className="text-slate-300" aria-hidden="true">·</span>

              <HintTooltip
                position="bottom"
                text="All therapy teams are enrolled in Mississippi First Steps (Part C)."
              >
                <span className="inline-flex items-center gap-1 text-emerald-800 cursor-default">
                  <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                  <span>Part C Enrolled</span>
                </span>
              </HintTooltip>

              <span className="text-slate-300" aria-hidden="true">·</span>

              <HintTooltip
                position="bottom"
                text={
                  activeCase.has_vehicle
                    ? 'Household has weekday car access.'
                    : 'No weekday car — routes over 25 km include a Medicaid ride or mobile visit.'
                }
              >
                <span className="inline-flex items-center gap-1 text-emerald-800 cursor-default">
                  <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                  <span>
                    {activeCase.has_vehicle ? 'Car Available' : 'No-Car Ride Support'}
                  </span>
                </span>
              </HintTooltip>
            </div>
          </div>

          <div className="text-right text-xs tabular-nums">
            <div className="text-slate-500">45-Day Deadline</div>
            <div className="font-mono text-sm font-bold text-slate-900">
              {routingData.statutory_due_date}
            </div>
          </div>
        </div>

        {routingData.agent_insight?.status === 'ready' && (
          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 text-slate-700 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-indigo-700 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {humanizeDbProse(routingData.agent_insight.route_summary)}
              </span>
            </div>
            <InfoHint
              position="bottom"
              align="right"
              label="Agent cross-check details"
              text={humanizeDbProse(routingData.agent_insight.hub_warning)}
            />
          </div>
        )}

        {/* Compact Filter Summary + Optional Technical Disclosure */}
        {exec && (
          <div className="pt-2.5 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
              <div className="flex flex-wrap items-center gap-2 text-slate-600">
                <HintTooltip
                  position="bottom"
                  align="left"
                  text="All possible clinic-to-therapy combinations checked across your regional network."
                >
                  <span className="cursor-default">
                    <strong className="font-mono text-slate-900">
                      {exec.candidate_combinations_evaluated}
                    </strong>{' '}
                    routes checked
                  </span>
                </HintTooltip>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <HintTooltip
                  position="bottom"
                  text={`${exec.pruned_capability_mismatch_count} blocked for missing language/Medicaid match; ${exec.pruned_over_45d_count} blocked for exceeding 45 days.`}
                >
                  <span className="cursor-default text-rose-700 font-medium">
                    {exec.pruned_capability_mismatch_count +
                      exec.pruned_over_45d_count}{' '}
                    unsafe routes blocked
                  </span>
                </HintTooltip>
                {exec.consent_hold_days_applied > 0 && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span>+{exec.consent_hold_days_applied}d consent buffer</span>
                  </>
                )}
              </div>

              <HintTooltip
                position="bottom"
                align="right"
                text="View the underlying database and graph traversal queries for this child."
              >
                <button
                  type="button"
                  aria-expanded={showPipelineQueries}
                  onClick={() => setShowPipelineQueries((v) => !v)}
                  className="text-xs font-medium text-slate-500 hover:text-indigo-700 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <span>
                    {showPipelineQueries ? 'Hide Technical Queries' : 'Technical Queries'}
                  </span>
                  {showPipelineQueries ? (
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </HintTooltip>
            </div>

            {showPipelineQueries && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
                {exec.stages.map((stage) => (
                  <div
                    key={stage.stage_number}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900">
                        0{stage.stage_number}. {stage.stage_title}
                      </span>
                      <span className="font-mono text-[11px] text-indigo-700 shrink-0">
                        {stage.engine_target}
                      </span>
                    </div>
                    <pre className="rounded bg-slate-950 text-slate-100 p-2.5 text-[11px] font-mono overflow-x-auto leading-relaxed">
                      {stage.parameterized_query}
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Blocked Old Paper-Fax Path */}
      <section
        aria-label="Blocked Old Paper-Fax Path"
        className="rounded-lg border border-rose-300 bg-rose-50/40 p-4 space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 text-rose-700 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-display font-bold text-slate-900">
              Blocked Old Paper-Fax Path
            </h2>
            <InfoHint
              position="bottom"
              align="left"
              text={humanizeDbProse(cf.why_selected_summary)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
            <span className="font-mono font-semibold text-rose-800">
              Score {cfScore}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="font-mono font-bold text-rose-700">
              ~{cf.total_expected_days} Days (+{cf.days_vs_45_limit}d Late)
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="font-mono text-rose-700">
              {cf.cumulative_dropoff_risk_pct}% Drop-Off
            </span>
            {cf.triggers_age_out_before_ifsp && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="font-bold text-rose-900">
                  Ages Out Before Therapy
                </span>
              </>
            )}
          </div>
        </div>

        <PathwayChain pathway={cf} />
      </section>

      {/* 3 Verified Under-45-Day Routes */}
      <section aria-label="Recommended Routes" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-display font-bold text-slate-900">
            Verified Routes Under 45 Days
          </h2>
          <span className="text-xs text-slate-500">
            Ranked by speed, match score, and live clinic queues
          </span>
        </div>

        {/* Clean 3-Card Score Comparison */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          {routingData.recommended_paths.map((route) => {
            const score = computeRouteScore(
              route.total_expected_days,
              route.cumulative_dropoff_risk_pct,
              route.compliant_45d
            );
            return (
              <HintTooltip
                key={`${route.route_id}-summary`}
                position="top"
                text={humanizeDbProse(route.why_selected_summary)}
                className="w-full"
              >
                <div
                  className={`w-full min-w-0 rounded-lg border p-3.5 flex flex-col justify-between bg-white ${
                    route.is_recommended
                      ? 'border-indigo-600'
                      : route.is_conditional_fast_track
                      ? 'border-amber-200 bg-amber-50/20'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                      <span
                        className={`font-semibold ${
                          route.is_recommended
                            ? 'text-indigo-700'
                            : route.is_conditional_fast_track
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        Score {score} · {route.total_expected_days}d
                      </span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          route.is_conditional_fast_track && !route.is_recommended
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {route.is_conditional_fast_track && !route.is_recommended
                          ? 'NICU-Only · Ineligible'
                          : `Saves ${route.days_saved_vs_counterfactual}d`}
                      </span>
                    </div>
                    <h3 className="text-sm font-display font-bold text-slate-900 leading-snug">
                      {humanizeDbProse(route.title)}
                    </h3>
                    <p className="text-[11px] text-slate-500 leading-snug">
                      {route.option_code === 'OPTION_A'
                        ? `Fastest Eligible (${Math.abs(route.days_vs_45_limit)}d margin)${route.transport_action_required ? ' · Free Ride' : ''}`
                        : route.option_code === 'OPTION_B'
                        ? `Closest (${route.max_travel_km.toFixed(1)} km · ${Math.abs(route.days_vs_45_limit)}d margin)`
                        : route.is_recommended
                        ? 'NICU Fast-Track Qualified · Direct Start'
                        : 'Requires NICU Diagnosis (Ineligible Here)'}
                    </p>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs tabular-nums text-slate-600">
                    <div className="min-w-0">
                      <div className="text-[10px] text-slate-500">Stops</div>
                      <strong className="font-mono text-slate-900">
                        {route.nodes.length}
                      </strong>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] text-slate-500">Drop-off</div>
                      <strong className="font-mono text-slate-900">
                        {route.cumulative_dropoff_risk_pct}%
                      </strong>
                    </div>
                    <div className="min-w-0 text-right">
                      <div className="text-[10px] text-slate-500">Travel</div>
                      <strong className="font-mono text-slate-900 whitespace-nowrap">
                        {route.max_travel_km.toFixed(1)} km
                      </strong>
                    </div>
                  </div>
                </div>
              </HintTooltip>
            );
          })}
        </div>

        {/* Detailed Visual Route Cards */}
        <div className="space-y-4">
          {routingData.recommended_paths.map((route) => {
            const score = computeRouteScore(
              route.total_expected_days,
              route.cumulative_dropoff_risk_pct,
              route.compliant_45d
            );

            return (
              <article
                key={route.route_id}
                className={`rounded-lg border bg-white p-4 space-y-3.5 ${
                  route.is_recommended ? 'border-indigo-600' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {route.is_recommended ? (
                        <span className="inline-flex items-center gap-1 font-bold text-indigo-700">
                          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Top Recommended</span>
                        </span>
                      ) : route.is_conditional_fast_track ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                          <span>NICU-Only · Ineligible Here</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Verified Alternative</span>
                        </span>
                      )}
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-slate-800 tabular-nums">
                        Score {score}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                        {route.total_expected_days} Days (Saves {route.days_saved_vs_counterfactual}d)
                      </span>
                      <InfoHint
                        position="bottom"
                        align="left"
                        text={humanizeDbProse(route.why_selected_summary)}
                      />
                    </div>

                    <h3 className="text-base font-display font-bold text-slate-900">
                      {humanizeDbProse(route.title)}
                    </h3>
                  </div>

                  {/* Action Buttons with Hover Tooltips */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <HintTooltip
                      position="top"
                      text="Load this route into the What-If Lab to test clinic swaps or fax vs. digital handoffs."
                    >
                      <button
                        type="button"
                        onClick={() => onOpenInWhatIf(route)}
                        className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Test in What-If</span>
                      </button>
                    </HintTooltip>

                    <HintTooltip
                      position="top"
                      align="right"
                      text="Reserve clinic slot, move child into the Case Queue, and generate the English & Español family handout."
                    >
                      <button
                        type="button"
                        disabled={isDispatching}
                        onClick={() => onApprovePathway(route)}
                        className="h-9 px-4 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {isDispatching ? 'Sending...' : 'Approve & Send'}
                        </span>
                      </button>
                    </HintTooltip>
                  </div>
                </div>

                {route.language_match_status === 'TELE_INTERPRETER_ESCALATED' &&
                  route.language_match_note && (
                    <div className="rounded-md border border-amber-300 bg-amber-50/70 px-3 py-2 text-xs text-amber-950 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-800 shrink-0" aria-hidden="true" />
                      <span>
                        <strong>Tele-Interpreter Escalation:</strong>{' '}
                        {humanizeDbProse(route.language_match_note)}
                      </span>
                    </div>
                  )}

                {route.transport_action_required &&
                  route.transport_recommendation && (
                    <div className="rounded-md border border-amber-300 bg-amber-50/70 px-3 py-2 text-xs text-amber-950 flex items-center gap-2">
                      <Car className="w-4 h-4 text-amber-800 shrink-0" aria-hidden="true" />
                      <span>
                        <strong>Ride Support Included:</strong>{' '}
                        {humanizeDbProse(route.transport_recommendation)}
                      </span>
                    </div>
                  )}

                {route.is_conditional_fast_track &&
                  route.conditional_eligibility_note && (
                    <div className="rounded-md border border-amber-300 bg-amber-50/60 px-3 py-2 text-xs text-amber-950">
                      <strong>NICU Fast-Track:</strong>{' '}
                      {humanizeDbProse(route.conditional_eligibility_note)}
                    </div>
                  )}

                <PathwayChain pathway={route} />
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
