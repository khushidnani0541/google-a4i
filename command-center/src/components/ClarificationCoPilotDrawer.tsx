import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Database,
  GitBranch,
  MapPin,
  Send,
  X,
} from 'lucide-react';
import type {
  AgentToolCallBadge,
  CanonicalIntakeCase,
  ChatMessage,
  ManualWhatIfResponse,
  RoutingRecommendationResponse,
  StateCode,
} from '../types/domain';
import { sendClarificationChat } from '../services/api';
import {
  cleanOrgName,
  friendlyCaseName,
  humanizeDbProse,
} from '../utils/uiAliases';
import { HintTooltip } from './HintTooltip';

interface ClarificationCoPilotDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeState: StateCode;
  activeCoordinatorId: string;
  activeCase: CanonicalIntakeCase;
  routingSummary: RoutingRecommendationResponse;
  whatIfSummary?: ManualWhatIfResponse;
  inspectedHistoricalChainId?: string;
}

function buildDynamicPrompts(
  childAlias: string,
  hubAlias: string,
  language: string
): string[] {
  return [
    `Why were closer evaluation centers skipped for ${childAlias}?`,
    `Why verify ${language} home language directly instead of census estimates?`,
    `Why does ${hubAlias} cause late cases despite a short internal wait?`,
    `What happens if ${childAlias}'s referral arrives by paper fax?`,
  ];
}

function friendlyToolName(rawName: string): string {
  if (rawName.includes('GQL')) return 'Multi-Stop Route Check';
  if (rawName.includes('Spatial')) return 'Travel Distance Check';
  return 'Neighborhood & Roster Lookup';
}

function ToolCallExpandable({ badge }: { badge: AgentToolCallBadge }) {
  const [expanded, setExpanded] = useState(false);

  const Icon =
    badge.tool_name.includes('GQL')
      ? GitBranch
      : badge.tool_name.includes('Spatial')
      ? MapPin
      : Database;

  return (
    <div className="rounded border border-slate-200 bg-slate-50 text-xs overflow-hidden">
      <HintTooltip
        position="top"
        text="Click to inspect the underlying database query."
        className="w-full"
      >
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-800 truncate">
            <Icon className="w-3.5 h-3.5 text-indigo-600 shrink-0" aria-hidden="true" />
            <span className="truncate">{friendlyToolName(badge.tool_name)}</span>
          </span>
          {expanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
          )}
        </button>
      </HintTooltip>
      <div className="px-2.5 pb-1.5 text-[11px] text-slate-600">
        {humanizeDbProse(badge.summary)}
      </div>
      {expanded && (
        <pre className="px-2.5 py-2 bg-slate-900 text-slate-100 font-mono text-[10px] overflow-x-auto leading-relaxed border-t border-slate-800">
          {badge.gql_or_sql_preview}
        </pre>
      )}
    </div>
  );
}

function renderSimpleMarkdown(md: string) {
  const cleaned = humanizeDbProse(md);
  return cleaned.split('\n').map((line, i) => {
    if (!line.trim()) {
      return <div key={i} className="h-1.5" />;
    }
    const tokens = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <p key={i} className="text-xs text-slate-800 leading-relaxed">
        {tokens.map((tok, j) => {
          if (tok.startsWith('**') && tok.endsWith('**')) {
            return (
              <strong key={j} className="font-semibold text-slate-950">
                {tok.slice(2, -2).replace(/`/g, '')}
              </strong>
            );
          }
          return <React.Fragment key={j}>{tok.replace(/`/g, '')}</React.Fragment>;
        })}
      </p>
    );
  });
}

export const ClarificationCoPilotDrawer: React.FC<
  ClarificationCoPilotDrawerProps
> = ({
  isOpen,
  onClose,
  activeState,
  activeCoordinatorId,
  activeCase,
  routingSummary,
  whatIfSummary,
  inspectedHistoricalChainId,
}) => {
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);

  const childAlias = friendlyCaseName(
    activeCase.case_id,
    activeCase.child_Display_Label
  );
  const hubAlias = cleanOrgName(activeCoordinatorId, activeCoordinatorId);
  const dynamicPrompts = buildDynamicPrompts(
    childAlias,
    hubAlias,
    activeCase.primary_home_language
  );

  const [messages, setMessages] = useState<ChatMessage[]>([]);

  if (!isOpen) return null;

  const handleAsk = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isSending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toTimeString().slice(0, 5),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsSending(true);

    try {
      const response = await sendClarificationChat({
        message: trimmed,
        active_state: activeState,
        active_coordinator_id: activeCoordinatorId,
        active_case: activeCase,
        routing_summary: routingSummary,
        what_if_summary: whatIfSummary,
        inspected_historical_chain_id: inspectedHistoricalChainId,
      });

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: response.reply_markdown,
        timestamp: new Date().toTimeString().slice(0, 5),
        tool_calls: response.tool_calls_executed,
        source: response.source,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `Unable to reach assistant service: ${
            err instanceof Error ? err.message : String(err)
          }.`,
          timestamp: new Date().toTimeString().slice(0, 5),
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <aside
      aria-label="Coordinator Clarification Co-Pilot"
      className="w-full lg:w-88 shrink-0 bg-white border-l border-slate-200 flex flex-col h-[calc(100vh-5.75rem)] sticky top-[5.75rem]"
    >
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-display font-bold text-slate-900">
            Routing Co-Pilot
          </h2>
          <p className="text-[11px] text-slate-500">
            {childAlias} · {hubAlias}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Clarification Co-Pilot drawer"
          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Quick Questions */}
      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 space-y-1.5">
        <div className="text-[11px] font-semibold text-slate-600">
          Suggested Questions
        </div>
        <div className="flex flex-col gap-1.5">
          {dynamicPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isSending}
              onClick={() => handleAsk(prompt)}
              className="text-left text-[11px] font-medium text-indigo-800 bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 rounded-md px-2.5 py-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
        {messages.length === 0 && !isSending && (
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-600 leading-relaxed">
            Ask a question below or click a suggested prompt to query the live ADK agent for{' '}
            <strong className="font-semibold text-slate-900">{childAlias}</strong>.
          </div>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`space-y-1.5 ${
              m.role === 'user' ? 'flex flex-col items-end' : ''
            }`}
          >
            <div className="text-[10px] text-slate-400 font-mono">
              {m.role === 'user'
                ? 'You'
                : m.source === 'gemini'
                ? 'Co-Pilot · Gemini'
                : m.source === 'adk'
                ? 'Co-Pilot · ADK'
                : 'Co-Pilot'}{' '}
              · {m.timestamp}
            </div>
            <div
              className={`rounded-lg p-3 space-y-1.5 max-w-full ${
                m.role === 'user'
                  ? 'bg-indigo-700 text-white text-xs'
                  : 'bg-white border border-slate-200'
              }`}
            >
              {m.role === 'user' ? (
                <p className="text-xs leading-relaxed">{m.content}</p>
              ) : (
                renderSimpleMarkdown(m.content)
              )}
            </div>

            {m.tool_calls && m.tool_calls.length > 0 && (
              <div className="space-y-1.5 w-full">
                {m.tool_calls.map((tc, idx) => (
                  <ToolCallExpandable key={`${m.id}-tc-${idx}`} badge={tc} />
                ))}
              </div>
            )}
          </div>
        ))}
        {isSending && (
          <div className="text-xs text-slate-500">Checking routes...</div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleAsk(input);
        }}
        className="p-3 border-t border-slate-200 bg-white flex items-center gap-2"
      >
        <label htmlFor="copilot-chat-input" className="sr-only">
          Ask Co-Pilot a routing question
        </label>
        <input
          id="copilot-chat-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about clinics, waits, or delays..."
          className="flex-1 h-9 rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
        />
        <button
          type="submit"
          disabled={isSending || !input.trim()}
          aria-label="Send question to Co-Pilot"
          className="h-9 px-3 rounded-lg bg-indigo-700 text-white text-xs font-semibold hover:bg-indigo-800 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Ask</span>
        </button>
      </form>
    </aside>
  );
};
