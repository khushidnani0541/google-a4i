import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Printer,
  X,
} from 'lucide-react';
import type {
  CanonicalIntakeCase,
  CaregiverBilingualNote,
  PathwayRoute,
  RoutingRecommendationResponse,
} from '../types/domain';
import { STATE_PROGRAMS } from '../data/mockMultiStateData';
import { buildCaregiverNote } from '../utils/graphEngine';
import { fetchAgentCaregiverNote } from '../services/api';
import {
  cleanOrgName,
  friendlyCaseName,
  friendlyTractName,
  humanizeDbProse,
} from '../utils/uiAliases';
import { HintTooltip } from './HintTooltip';

interface OfficialPathwayBriefModalProps {
  isOpen: boolean;
  onClose: () => void;
  intakeCase: CanonicalIntakeCase;
  selectedPath: PathwayRoute;
  routingData: RoutingRecommendationResponse;
}

export const OfficialPathwayBriefModal: React.FC<
  OfficialPathwayBriefModalProps
> = ({ isOpen, onClose, intakeCase, selectedPath, routingData }) => {
  const [copied, setCopied] = useState(false);
  const [isDraftingNote, setIsDraftingNote] = useState(false);
  const [agentNote, setAgentNote] = useState<CaregiverBilingualNote | null>(
    null
  );

  useEffect(() => {
    if (!isOpen) return;
    let mounted = true;
    setAgentNote(null);
    setIsDraftingNote(true);
    fetchAgentCaregiverNote(
      intakeCase,
      selectedPath,
      routingData.statutory_due_date
    )
      .then((n) => {
        if (mounted) setAgentNote(n);
      })
      .finally(() => {
        if (mounted) setIsDraftingNote(false);
      });
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, selectedPath.route_id, intakeCase.case_id]);

  if (!isOpen) return null;

  const meta = STATE_PROGRAMS[intakeCase.state_code];
  const childAlias = friendlyCaseName(
    intakeCase.case_id,
    intakeCase.child_Display_Label
  );
  const areaAlias = friendlyTractName(
    routingData.tract_context.census_tract_geoid,
    routingData.tract_context.tract_label
  );
  const note =
    agentNote ??
    buildCaregiverNote(intakeCase, selectedPath, routingData.statutory_due_date);

  const briefPlainText = `CARE PLAN ROUTE & FAMILY SUMMARY (${meta.program_name})
45-Day Deadline: ${routingData.statutory_due_date}
Child: ${childAlias} (${intakeCase.child_age_months}m) | Language: ${intakeCase.primary_home_language} | Area: ${areaAlias}

1. TIMELINE:
   Selected Route: ${humanizeDbProse(selectedPath.title)}
   Estimated Time: ${selectedPath.total_expected_days} Days (Saves ${selectedPath.days_saved_vs_counterfactual ?? 0}d vs ${routingData.counterfactual_status_quo.total_expected_days}d old fax route)

2. CARE TEAM STOPS:
   ${selectedPath.nodes
     .map(
       (n, i) =>
         `Stop ${i + 1}: ${cleanOrgName(n.synthetic_organization_name, n.provider_id)} — ${n.median_internal_wait_days}d wait, ${n.distance_km.toFixed(1)} km`
     )
     .join('\n   ')}

3. FAMILY ACTION NOTE (ENGLISH / ESPAÑOL):
   [EN] ${humanizeDbProse(note.english_title)}
   ${note.english_steps.map(humanizeDbProse).join('\n   ')}
   ${humanizeDbProse(note.english_reassurance)}

   [ES] ${humanizeDbProse(note.spanish_title)}
   ${note.spanish_steps.map(humanizeDbProse).join('\n   ')}
   ${humanizeDbProse(note.spanish_reassurance)}
`;

  const handleCopyBrief = async () => {
    await navigator.clipboard.writeText(briefPlainText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="brief-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white rounded-xl border border-slate-200 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>Referral Dispatched &amp; Added to Case Queue</span>
            </div>
            <h2
              id="brief-modal-title"
              className="text-lg font-display font-bold text-slate-900 mt-0.5"
            >
              Approved Route &amp; Bilingual Family Note — {childAlias}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <HintTooltip
              position="bottom"
              text="Copy the complete care route and bilingual family instructions."
            >
              <button
                type="button"
                onClick={handleCopyBrief}
                className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{copied ? 'Copied' : 'Copy Note'}</span>
              </button>
            </HintTooltip>

            <HintTooltip
              position="bottom"
              text="Print a clean handout for the family or clinic folder."
            >
              <button
                type="button"
                onClick={() => window.print()}
                className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Print</span>
              </button>
            </HintTooltip>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-xs text-slate-700">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg border border-slate-200 p-4 space-y-1.5">
              <div className="text-[11px] font-semibold text-indigo-700">
                1. Timeline vs. 45-Day Deadline
              </div>
              <div className="text-sm font-display font-bold text-slate-900">
                {humanizeDbProse(selectedPath.title)}
              </div>
              <div className="font-mono text-xs text-emerald-700 font-semibold tabular-nums">
                {selectedPath.total_expected_days} Days · Due {routingData.statutory_due_date} ({Math.abs(selectedPath.days_vs_45_limit)}d buffer)
              </div>
              <p className="text-slate-600">
                Saves <strong>{selectedPath.days_saved_vs_counterfactual ?? 0} days</strong> compared to the {routingData.counterfactual_status_quo.total_expected_days}-day fax path.
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 p-4 space-y-1.5">
              <div className="text-[11px] font-semibold text-indigo-700">
                2. Care Team Stops
              </div>
              <ol className="space-y-1.5">
                {selectedPath.nodes.map((node, idx) => (
                  <li
                    key={`${node.provider_id}-${idx}`}
                    className="flex items-start justify-between gap-2"
                  >
                    <span>
                      <strong className="font-mono text-slate-900">
                        Stop {idx + 1}:
                      </strong>{' '}
                      {cleanOrgName(
                        node.synthetic_organization_name,
                        node.provider_id
                      )}
                    </span>
                    <span className="font-mono text-slate-600 shrink-0 tabular-nums">
                      {node.median_internal_wait_days}d · {node.distance_km.toFixed(1)}km
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          {/* Bilingual Family Note */}
          <div className="rounded-lg border border-indigo-200 bg-indigo-50/30 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-900">
                3. Family Action Note (English &amp; Español)
              </div>
              <span className="text-[11px] text-slate-500">
                {isDraftingNote
                  ? 'Drafting bilingual note via ADK agent...'
                  : agentNote
                  ? 'Drafted by ADK agent'
                  : 'Plain-language text & handout'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-2">
                <div className="text-xs font-display font-bold text-slate-900">
                  English — {humanizeDbProse(note.english_title)}
                </div>
                <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
                  {note.english_steps.map((step, i) => (
                    <li key={i}>{humanizeDbProse(step)}</li>
                  ))}
                </ul>
                <p className="pt-2 border-t border-slate-100 text-[11px] font-medium text-emerald-800">
                  {humanizeDbProse(note.english_reassurance)}
                </p>
              </div>

              <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-2">
                <div className="text-xs font-display font-bold text-slate-900">
                  Español — {humanizeDbProse(note.spanish_title)}
                </div>
                <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
                  {note.spanish_steps.map((step, i) => (
                    <li key={i}>{humanizeDbProse(step)}</li>
                  ))}
                </ul>
                <p className="pt-2 border-t border-slate-100 text-[11px] font-medium text-emerald-800">
                  {humanizeDbProse(note.spanish_reassurance)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
