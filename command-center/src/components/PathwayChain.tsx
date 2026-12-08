import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  MapPin,
  Phone,
  RotateCcw,
  Zap,
} from 'lucide-react';
import type {
  CareNode,
  PathwayRoute,
  ReferralHandoffEdge,
  TransmissionChannel,
} from '../types/domain';
import {
  cleanOrgName,
  friendlyChannelLabel,
  friendlyProviderTag,
  friendlyRoleLabel,
  humanizeDbProse,
} from '../utils/uiAliases';
import { HintTooltip } from './HintTooltip';

interface PathwayChainProps {
  pathway: PathwayRoute;
  compact?: boolean;
}

function ChannelIcon({ channel }: { channel: TransmissionChannel }) {
  if (channel === 'ehr_electronic_portal') {
    return <Zap className="w-3.5 h-3.5 text-indigo-600 shrink-0" aria-hidden="true" />;
  }
  if (channel === 'paper_fax') {
    return <FileSpreadsheet className="w-3.5 h-3.5 text-rose-600 shrink-0" aria-hidden="true" />;
  }
  return <Phone className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />;
}

export const PathwayChain: React.FC<PathwayChainProps> = ({ pathway }) => {
  const maxTimelineScale = 80;
  const federalLimitPct = (45 / maxTimelineScale) * 100;

  const segments = pathway.nodes.map((node, index) => {
    const incomingEdge: ReferralHandoffEdge | undefined =
      index > 0 ? pathway.edges[index - 1] : undefined;
    const rawDays =
      node.median_internal_wait_days + (incomingEdge?.handoff_wait_days ?? 0);
    return {
      id: `${node.provider_id}-${index}`,
      label:
        index === 0
          ? 'Clinic'
          : incomingEdge?.is_re_referral_bounce
          ? 'Bounce'
          : node.node_role === 'Part_C_Intake_Coordinator'
          ? 'Intake'
          : node.node_role === 'Multidisciplinary_Eval_Hub'
          ? 'Evaluation'
          : 'Therapy Start',
      rawDays,
      isBounce: Boolean(incomingEdge?.is_re_referral_bounce),
    };
  });

  const rawSum = Math.max(
    1,
    segments.reduce((acc, s) => acc + s.rawDays, 0)
  );

  return (
    <div className="space-y-3.5">
      {/* Horizontal Stop-by-Stop Journey */}
      <div className="overflow-x-auto pb-1">
        <div className="flex items-stretch gap-2 min-w-max">
          {pathway.nodes.map((node: CareNode, idx: number) => {
            const edge: ReferralHandoffEdge | undefined = pathway.edges[idx];
            const incomingBounce =
              idx > 0 && pathway.edges[idx - 1]?.is_re_referral_bounce;
            const outgoingBounce = Boolean(edge?.is_re_referral_bounce);

            return (
              <React.Fragment key={`${node.provider_id}-${idx}`}>
                <HintTooltip
                  position="top"
                  text={`${cleanOrgName(node.synthetic_organization_name, node.provider_id)} (${node.provider_id}) · Contact: ${node.contact_title} · Languages: ${node.supported_languages.join(', ')}`}
                >
                  <div
                    className={`w-56 rounded-lg border p-3 flex flex-col justify-between transition-colors ${
                      outgoingBounce
                        ? 'bg-rose-50/60 border-rose-300'
                        : incomingBounce
                        ? 'bg-amber-50/50 border-amber-300'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5 text-[11px] text-slate-500 font-medium">
                        <span className="truncate">
                          {friendlyRoleLabel(node.node_role)}
                        </span>
                        <span className="font-mono text-slate-600 tabular-nums whitespace-nowrap shrink-0">
                          {friendlyProviderTag(node.provider_id)}
                        </span>
                      </div>

                      <div className="mt-1 text-xs font-semibold text-slate-900 leading-snug">
                        {cleanOrgName(
                          node.synthetic_organization_name,
                          node.provider_id
                        )}
                      </div>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-slate-100 space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                        <span>
                          Wait:{' '}
                          <strong className="font-mono text-slate-900">
                            {node.median_internal_wait_days}d
                          </strong>
                        </span>
                        <span>
                          Queue:{' '}
                          <strong
                            className={`font-mono ${
                              node.active_waitlist_count > node.monthly_slot_capacity
                                ? 'text-rose-700'
                                : 'text-slate-900'
                            }`}
                          >
                            {node.active_waitlist_count}/{node.monthly_slot_capacity}
                          </strong>
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <MapPin className="w-3 h-3 text-slate-400" aria-hidden="true" />
                          {node.distance_km.toFixed(1)} km
                        </span>
                        <span className="truncate">
                          {node.accepts_medicaid ? 'Medicaid' : 'Private'}
                          {' · '}
                          {node.bilingual_services_listed &&
                          node.supported_languages.some((l) => l !== 'English')
                            ? node.supported_languages
                                .filter((l) => l !== 'English')
                                .join('/')
                            : 'English Only'}
                        </span>
                      </div>
                    </div>
                  </div>
                </HintTooltip>

                {/* Handoff Connector with Tooltip Explanation */}
                {edge && (
                  <div className="w-36 flex flex-col justify-center items-center px-1 shrink-0">
                    <HintTooltip
                      position="top"
                      text={humanizeDbProse(
                        edge.bounce_reason ||
                          edge.handoff_reason ||
                          `${friendlyChannelLabel(edge.transmission_channel)} transfer (+${edge.handoff_wait_days}d, ${edge.dropoff_rate_pct}% drop-off risk)`
                      )}
                      className="w-full"
                    >
                      <div className="w-full space-y-1 cursor-help">
                        {edge.is_re_referral_bounce && (
                          <div className="w-full rounded border border-rose-300 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-800 flex items-center justify-center gap-1">
                            <RotateCcw className="w-3 h-3 text-rose-700 shrink-0" aria-hidden="true" />
                            <span className="truncate">Bounced</span>
                          </div>
                        )}

                        <div className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px]">
                          <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-slate-800">
                            <span className="inline-flex items-center gap-1 truncate">
                              <ChannelIcon channel={edge.transmission_channel} />
                              <span className="truncate">
                                {friendlyChannelLabel(edge.transmission_channel)}
                              </span>
                            </span>
                            <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                          </div>

                          <div className="mt-1 flex items-center justify-between text-[10px] text-slate-600 tabular-nums">
                            <span>
                              +<strong className="font-mono text-slate-900">{edge.handoff_wait_days}d</strong>
                            </span>
                            <span
                              className={
                                edge.dropoff_rate_pct >= 15
                                  ? 'text-rose-700 font-medium'
                                  : 'text-slate-500'
                              }
                            >
                              {edge.dropoff_rate_pct}% loss
                            </span>
                          </div>
                        </div>
                      </div>
                    </HintTooltip>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Cumulative 45-Day Timeline Bar */}
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-6 text-xs">
          <div className="flex items-center gap-2">
            {pathway.compliant_45d ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" aria-hidden="true" />
            )}
            <span className="font-semibold text-slate-900">
              Total Time:{' '}
              <span
                className={`font-mono tabular-nums ${
                  pathway.compliant_45d ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {pathway.total_expected_days} Days
              </span>
            </span>
            <span className="text-slate-400" aria-hidden="true">·</span>
            <span
              className={`font-medium tabular-nums ${
                pathway.compliant_45d ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {pathway.compliant_45d
                ? `${Math.abs(pathway.days_vs_45_limit)}d ahead of 45d deadline`
                : `${pathway.days_vs_45_limit}d late (Over 45d)`}
            </span>
          </div>

          <div className="text-xs text-slate-600 tabular-nums">
            Drop-off:{' '}
            <strong className="font-mono text-slate-900">
              {pathway.cumulative_dropoff_risk_pct}%
            </strong>
            {' · '}
            Travel:{' '}
            <strong className="font-mono text-slate-900">
              {pathway.max_travel_km.toFixed(1)} km
            </strong>
          </div>
        </div>

        <div className="relative h-6 w-full rounded bg-slate-200/80 overflow-visible flex items-center">
          <div className="h-full w-full rounded overflow-hidden flex">
            {segments.map((seg, i) => {
              const totalWidthPct = Math.min(
                100,
                (pathway.total_expected_days / maxTimelineScale) * 100
              );
              const segWidthPct = (seg.rawDays / rawSum) * totalWidthPct;
              const estDays = Math.round(
                (seg.rawDays / rawSum) * pathway.total_expected_days
              );
              const palette = seg.isBounce
                ? 'bg-rose-600 text-white'
                : !pathway.compliant_45d && i >= 2
                ? 'bg-rose-500 text-white'
                : i === 0
                ? 'bg-slate-600 text-white'
                : i === 1
                ? 'bg-indigo-600 text-white'
                : i === 2
                ? 'bg-emerald-600 text-white'
                : 'bg-teal-600 text-white';

              return (
                <div
                  key={seg.id}
                  style={{ width: `${segWidthPct}%` }}
                  className={`h-full flex items-center justify-center px-1.5 text-[10px] font-medium truncate border-r border-white/30 ${palette}`}
                  title={`${seg.label}: ~${estDays} days`}
                >
                  <span className="truncate">
                    {seg.label} ({estDays}d)
                  </span>
                </div>
              );
            })}
          </div>

          <div
            style={{ left: `${federalLimitPct}%` }}
            className="absolute -top-1.5 -bottom-1.5 border-l-2 border-dashed border-slate-900 pointer-events-none z-10"
          >
            <span className="absolute -top-5 -translate-x-1/2 whitespace-nowrap text-[10px] font-mono font-semibold text-slate-900 bg-white px-1.5 py-0.5 rounded border border-slate-300">
              45-Day Limit
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
