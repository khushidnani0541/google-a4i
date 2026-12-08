import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  GitBranch,
  MapPin,
  ShieldCheck,
  Sparkles,
  Table2,
} from 'lucide-react';
import type {
  AgentObservatoryAuditResponse,
  ObservatoryDatasetResponse,
} from '../types/domain';
import { fetchAgentObservatoryAudit } from '../services/api';
import { HintTooltip, InfoHint } from './HintTooltip';
import {
  cleanOrgName,
  friendlyChannelLabel,
  friendlyProviderTag,
  friendlyTractName,
  humanizeDbProse,
} from '../utils/uiAliases';
import { LiveChartsPanel } from './LiveCharts';

interface Tab5EquityAndBounceAuditProps {
  observatoryData: ObservatoryDatasetResponse;
}

export const Tab5EquityAndBounceAudit: React.FC<
  Tab5EquityAndBounceAuditProps
> = ({ observatoryData }) => {
  const [adkAudit, setAdkAudit] =
    useState<AgentObservatoryAuditResponse | null>(null);

  useEffect(() => {
    let mounted = true;
    fetchAgentObservatoryAudit(observatoryData.state_meta.state_code).then(
      (res) => {
        if (mounted) setAdkAudit(res);
      }
    );
    return () => {
      mounted = false;
    };
  }, [observatoryData.state_meta.state_code]);

  return (
    <div className="space-y-5">
      {/* Clean Header */}
      <div className="bg-white rounded-lg border border-slate-200 px-5 py-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-display font-bold text-slate-900">
              Bottleneck Diagnosis &amp; Fairness Audit
            </h1>
            <InfoHint
              position="bottom"
              align="left"
              label="Bottleneck Diagnosis & Fairness Audit overview"
              text="Compares single-clinic waitlist sorting against full multi-stop journey tracking to reveal upstream fax bottlenecks, followed by a post-routing fairness audit."
            />
          </div>
          <HintTooltip
            position="bottom"
            align="right"
            text="Race and ethnicity are strictly excluded from routing decisions and checked only afterward to verify fair wait times across communities."
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1 cursor-help">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>Fairness Audit Only — Race Never Used in Routing</span>
            </span>
          </HintTooltip>
        </div>

        {adkAudit?.status === 'ready' && adkAudit.audit_summary && (
          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-700">
            <div className="flex items-center gap-1.5 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-indigo-700 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {humanizeDbProse(adkAudit.audit_summary)}
              </span>
            </div>
            {adkAudit.bounce_hub_summary && (
              <InfoHint
                position="bottom"
                align="right"
                label="ADK bounce hub diagnosis"
                text={humanizeDbProse(adkAudit.bounce_hub_summary)}
              />
            )}
          </div>
        )}
      </div>

      <LiveChartsPanel data={observatoryData} />

      {/* TOP SECTION: Standard Waitlist View vs. Full Referral Journey View */}
      <section
        aria-label="Waitlist View versus Full Journey Comparison"
        className="grid grid-cols-1 2xl:grid-cols-2 gap-5 items-stretch"
      >
        {/* LEFT TABLE: Standard Waitlist View */}
        <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Table2 className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <h2 className="text-sm font-display font-bold text-slate-900">
                Standard Waitlist View (Misleading)
              </h2>
            </div>
            <InfoHint
              position="bottom"
              align="right"
              text="Sorting clinics only by their own waitlist blames busy evaluation centers while hiding Delta Regional Intake Hub (which has only a 5-day internal wait)."
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600 bg-white">
                  <th className="py-2.5 px-3">Evaluation Center</th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Waiting / Slots</th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Own Wait</th>
                  <th className="py-2.5 px-3">Services</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs tabular-nums">
                {observatoryData.flat_sql_waitlist_ranking.map((row) => {
                  const cleanName = cleanOrgName(
                    row.synthetic_organization_name,
                    row.provider_id
                  );
                  return (
                    <tr key={row.provider_id} className="hover:bg-slate-50">
                      <td className="py-3 px-3 align-top">
                        <HintTooltip
                          position="top"
                          align="left"
                          text={`${friendlyProviderTag(row.provider_id)} · ${humanizeDbProse(row.sql_symptom_note)}`}
                        >
                          <div className="font-semibold text-slate-900">
                            #{row.rank} {cleanName}
                          </div>
                        </HintTooltip>
                      </td>
                      <td className="py-3 px-2.5 align-top text-right font-mono font-bold text-rose-700 whitespace-nowrap">
                        {row.active_waitlist_count} / {row.monthly_slot_capacity}
                      </td>
                      <td className="py-3 px-2.5 align-top text-right font-mono text-slate-900 whitespace-nowrap">
                        {row.median_internal_wait_days}d
                      </td>
                      <td className="py-3 px-3 align-top text-[11px] text-slate-700">
                        {row.bilingual_services_listed ? 'English/Spanish' : 'English-Only'} ·{' '}
                        {row.accepts_medicaid ? 'Medicaid' : 'Private-Only'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* RIGHT TABLE: Full Referral Journey View */}
        <div className="bg-white rounded-lg border border-indigo-300 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-indigo-200 bg-indigo-50/40 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-indigo-700" aria-hidden="true" />
              <h2 className="text-sm font-display font-bold text-slate-900">
                Full Referral Journey View (True Root Cause)
              </h2>
            </div>
            <InfoHint
              position="bottom"
              align="right"
              text="Tracing all referral stops together exposes Delta Regional Intake Hub: despite a 5-day internal wait, its paper-fax mismatches trigger 21 of 26 late cases downstream (out of 44 total cohort cases)."
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600 bg-white">
                  <th className="py-2.5 px-3">Intake Hub</th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Own Wait</th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Late Cases Triggered</th>
                  <th className="py-2.5 px-3">System vs. Family Delay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs tabular-nums">
                {observatoryData.graph_gql_coordinator_ranking.map((row) => {
                  const cleanHub = cleanOrgName(
                    row.synthetic_organization_name,
                    row.coordinator_id
                  );
                  const ratio = (
                    row.ifsp_delayed_capacity_count /
                    Math.max(1, row.ifsp_delayed_family_count)
                  ).toFixed(1);

                  return (
                    <tr
                      key={row.coordinator_id}
                      className={
                        row.rank === 1
                          ? 'bg-rose-50/40 hover:bg-rose-50/70'
                          : 'hover:bg-slate-50'
                      }
                    >
                      <td className="py-3 px-3 align-top">
                        <HintTooltip
                          position="top"
                          align="left"
                          text={humanizeDbProse(row.gql_root_cause)}
                        >
                          <div className="font-semibold text-slate-900">
                            #{row.rank} {cleanHub}
                          </div>
                        </HintTooltip>
                        <div className="text-[11px] text-slate-500">
                          {friendlyProviderTag(row.coordinator_id)}
                        </div>
                      </td>

                      <td className="py-3 px-2.5 align-top text-right font-mono whitespace-nowrap">
                        <div className="font-bold text-emerald-700">
                          {row.median_internal_wait_days}d
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.active_waitlist_count} waiting
                        </div>
                      </td>

                      <td className="py-3 px-2.5 align-top text-right font-mono whitespace-nowrap">
                        <div
                          className={`text-sm font-bold ${
                            row.breach_rate_pct > 50 ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                        >
                          {row.downstream_breaches_triggered} / {row.routed_chains_total}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {row.breach_rate_pct}% via {friendlyChannelLabel(row.dominant_failure_channel)}
                        </div>
                      </td>

                      <td className="py-3 px-3 align-top text-[11px] text-slate-700">
                        <HintTooltip
                          position="top"
                          align="right"
                          text={`${row.ifsp_delayed_capacity_count} system/clinic capacity delays vs. ${row.ifsp_delayed_family_count} family-side delays.`}
                        >
                          <span className="font-mono font-semibold text-slate-900">
                            {row.ifsp_delayed_capacity_count} System : {row.ifsp_delayed_family_count} Family ({ratio}x)
                          </span>
                        </HintTooltip>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* BOTTOM SECTION: Post-Routing Fairness Audit & Rural Travel Gaps */}
      <section
        aria-label="Post-Routing Fairness Audit and Rural Travel Gaps"
        className="bg-white rounded-lg border border-slate-200 p-5 space-y-5"
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-display font-bold text-slate-900">
              Post-Routing Fairness Audit
            </h2>
            <InfoHint
              position="top"
              align="left"
              text="Shows who experienced >45-day delays under paper-fax routing and verifies that smart digital routing cuts wait times to ~25 days for high-poverty, car-free communities."
            />
          </div>
        </div>

        {/* 3 Clean Cohort Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 tabular-nums">
          {observatoryData.equity_audit_cohorts.map((cohort) => {
            const isBreached = cohort.cohort_label.includes('Breached');
            const isAgent = cohort.cohort_label.includes('Agent');
            const cleanCohortLabel = cohort.cohort_label
              .replace('Historical Breached (>45d)', 'Old Late Cases (>45d)')
              .replace('Historical Timely (<=45d)', 'Old On-Time Cases (<=45d)')
              .replace('Agent Re-Routed Pathways', 'Smart-Routed Cases (New)');

            return (
              <div
                key={cohort.cohort_label}
                className={`rounded-lg border p-3.5 space-y-2 ${
                  isAgent
                    ? 'border-indigo-600 bg-indigo-50/30'
                    : isBreached
                    ? 'border-rose-200 bg-rose-50/30'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900">
                    {cleanCohortLabel}
                  </span>
                  <span className="font-mono text-slate-500">
                    {cohort.case_count} kids
                  </span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-slate-600">Avg Days to Care Plan:</span>
                  <span
                    className={`text-lg font-mono font-bold ${
                      isBreached ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {cohort.mean_days_to_ifsp}d
                  </span>
                </div>
                <div className="h-2 w-full rounded bg-slate-200 overflow-hidden">
                  <div
                    style={{
                      width: `${Math.min(100, (cohort.mean_days_to_ifsp / 80) * 100)}%`,
                    }}
                    className={`h-full ${
                      isBreached
                        ? 'bg-rose-600'
                        : isAgent
                        ? 'bg-indigo-600'
                        : 'bg-emerald-600'
                    }`}
                  />
                </div>
                <div className="pt-0.5 flex items-center justify-between text-[11px] text-slate-600">
                  <span>Child Poverty: <strong>{cohort.mean_poverty_rate_pct}%</strong></span>
                  <span>No Car: <strong>{cohort.mean_no_vehicle_rate_pct}%</strong></span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Clean Human-Alias Demographic Audit Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-y border-slate-200 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-3">Group</th>
                <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Avg Days</th>
                <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Child Poverty</th>
                <th className="py-2.5 px-2.5 text-right whitespace-nowrap">No Car</th>
                <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Black</th>
                <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Hispanic</th>
                <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Asian</th>
                <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Indigenous</th>
                <th className="py-2.5 px-2.5 text-right whitespace-nowrap">White</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs font-mono tabular-nums">
              {observatoryData.equity_audit_cohorts.map((row) => {
                const cleanCohortLabel = row.cohort_label
                  .replace('Historical Breached (>45d)', 'Old Late Cases (>45d)')
                  .replace('Historical Timely (<=45d)', 'Old On-Time Cases (<=45d)')
                  .replace('Agent Re-Routed Pathways', 'Smart-Routed Cases (New)');

                return (
                  <tr key={row.cohort_label} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-sans font-semibold text-slate-900">
                      {cleanCohortLabel}
                    </td>
                    <td
                      className={`py-2.5 px-2.5 text-right font-bold ${
                        row.mean_days_to_ifsp > 45 ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {row.mean_days_to_ifsp}d
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-800">
                      {row.mean_poverty_rate_pct}%
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-800">
                      {row.mean_no_vehicle_rate_pct}%
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-700">
                      {row.audit_black_share_pct}%
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-700">
                      {row.audit_hispanic_share_pct}%
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-700">
                      {row.audit_asian_share_pct}%
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-700">
                      {row.audit_indigenous_share_pct}%
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-700">
                      {row.audit_white_share_pct}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Rural Travel Gaps Table */}
        <div className="pt-3 border-t border-slate-200 space-y-3">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-indigo-700" aria-hidden="true" />
            <h3 className="text-sm font-display font-bold text-slate-900">
              Rural Travel Gaps to Bilingual Medicaid Centers
            </h3>
            <InfoHint
              position="top"
              align="left"
              text="Communities more than 25 km from a bilingual Medicaid evaluation center automatically receive a scheduled Medicaid ride or mobile visit."
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-y border-slate-200 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3">Community</th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Kids Under 5</th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Child Poverty</th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">No Car</th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Nearest Bilingual Center</th>
                  <th className="py-2.5 px-3">Travel Support</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs tabular-nums">
                {observatoryData.spatial_access_deserts.map((t) => {
                  const isDesert = t.km_to_bilingual_medicaid_eval_hub > 25;
                  return (
                    <tr key={t.census_tract_geoid} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        <HintTooltip
                          position="top"
                          align="left"
                          text={`Census Area ${t.census_tract_geoid} · ${t.tract_label}`}
                        >
                          <span>
                            {friendlyTractName(t.census_tract_geoid, t.tract_label)}
                          </span>
                        </HintTooltip>
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono">
                        {t.children_under_5_count}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono">
                        {(t.poverty_rate * 100).toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono">
                        {(t.no_vehicle_rate * 100).toFixed(1)}%
                      </td>
                      <td
                        className={`py-2.5 px-2.5 text-right font-mono font-bold ${
                          isDesert ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {t.km_to_bilingual_medicaid_eval_hub.toFixed(1)} km
                      </td>
                      <td className="py-2.5 px-3 text-[11px]">
                        {isDesert ? (
                          <span className="font-semibold text-amber-800">
                            Book Medicaid Ride / Mobile Van
                          </span>
                        ) : (
                          <span className="text-emerald-700 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Local (&lt;=25 km)
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};
