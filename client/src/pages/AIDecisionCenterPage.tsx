import { useState, type FormEvent } from 'react';
import { Sparkles } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { SplitText } from '../components/reactbits/SplitText';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusBadge, riskToTone } from '../components/ui/StatusBadge';
import { useAuth } from '../features/auth/AuthContext';
import { useDecisions, useGenerateAIBrief } from '../hooks/useMedRelayQueries';
import type { LayoutOutletContext } from '../layouts/AppLayout';

export function AIDecisionCenterPage() {
  const { selectedFacilityId } = useOutletContext<LayoutOutletContext>();
  const { principal, can } = useAuth();
  const [question, setQuestion] = useState(
    'What are the highest-priority shortages and safe redistribution actions right now?'
  );

  const decisionsQuery = useDecisions({ facilityId: selectedFacilityId || undefined });
  const aiBriefMutation = useGenerateAIBrief();

  if (!principal) {
    return (
      <EmptyState
        title="Sign in to view AI Decision Center"
        description="Calculated operational decisions and grounded Gemini summaries require an authenticated session."
      />
    );
  }

  if (decisionsQuery.isLoading) return <TableSkeleton rows={4} cols={4} />;
  if (decisionsQuery.error) {
    return (
      <ErrorState
        message={
          decisionsQuery.error instanceof Error
            ? decisionsQuery.error.message
            : 'Failed to load operational decisions'
        }
        onRetry={() => void decisionsQuery.refetch()}
      />
    );
  }

  const decisions = decisionsQuery.data?.decisions ?? [];

  const handleAskGemini = (e: FormEvent) => {
    e.preventDefault();
    if (question.trim().length < 5) return;
    aiBriefMutation.mutate({
      facilityId: selectedFacilityId || undefined,
      question: question.trim(),
    });
  };

  return (
    <div className="max-w-7xl space-y-6">
      <div className="border-b border-border pb-4">
        <h1 className="text-xl font-semibold tracking-tight text-navy-950">
          <SplitText text="AI Decision Center" />
        </h1>
        <p className="mt-1 text-sm text-navy-600">
          Prioritised supply alerts, root causes, and recommended operational actions.
        </p>
      </div>

      {/* Operational Brief Panel */}
      <div className="bg-surface border border-border rounded-md p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-navy-950">
              Executive Supply Summary
            </h2>
          </div>
          {aiBriefMutation.data && (
            <StatusBadge
              label={
                aiBriefMutation.data.source === 'gemini_ai'
                  ? 'AI Summary'
                  : 'Standard Summary'
              }
              tone={aiBriefMutation.data.source === 'gemini_ai' ? 'healthy' : 'moderate'}
            />
          )}
        </div>

        <form onSubmit={handleAskGemini} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            minLength={5}
            maxLength={500}
            aria-label="Ask an operational supply question"
            className="flex-1 px-3 py-1.5 text-xs border border-border rounded bg-canvas focus:outline-none focus:ring-2 focus:ring-teal-700"
          />
          {can('ai_decision:generate') && (
            <button
              type="submit"
              disabled={aiBriefMutation.isPending}
              className="px-3.5 py-1.5 rounded bg-teal-700 text-white text-xs font-medium hover:bg-teal-600 disabled:opacity-50 shrink-0"
            >
              {aiBriefMutation.isPending ? 'Generating Explanation…' : 'Generate AI Explanation'}
            </button>
          )}
        </form>

        {aiBriefMutation.data && (
          <div className="bg-canvas border border-border rounded p-4 space-y-4 text-xs">
            {aiBriefMutation.data.fallbackReason && (
              <div className="p-2 rounded bg-risk-moderateBg border border-risk-moderate/25 text-navy-900">
                Using deterministic fallback: {aiBriefMutation.data.fallbackReason}
              </div>
            )}

            <div>
              <div className="text-sm font-semibold text-navy-950">
                {aiBriefMutation.data.explanation.headline}
              </div>
              <p className="mt-1 text-navy-800">{aiBriefMutation.data.explanation.situation}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="font-semibold text-navy-700 uppercase text-[11px]">Root Causes</div>
                <ul className="mt-1 list-disc list-inside space-y-0.5 text-navy-800">
                  {aiBriefMutation.data.explanation.rootCauses.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="font-semibold text-navy-700 uppercase text-[11px]">
                  Recommended Actions
                </div>
                <ul className="mt-1 list-disc list-inside space-y-0.5 text-navy-900 font-medium">
                  {aiBriefMutation.data.explanation.recommendedActions.map((a, idx) => (
                    <li key={idx}>{a}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="font-semibold text-navy-700 uppercase text-[11px]">
                  Operational Impact
                </div>
                <p className="mt-1 text-navy-800">
                  {aiBriefMutation.data.explanation.operationalImpact}
                </p>
              </div>
              <div>
                <div className="font-semibold text-navy-700 uppercase text-[11px]">
                  Confidence &amp; Uncertainties
                </div>
                <p className="mt-1 text-navy-800">
                  {aiBriefMutation.data.explanation.confidenceExplanation}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Deterministic Calculated Decisions */}
      <div className="space-y-4">
        <h2 className="text-sm font-semibold text-navy-950">
          Calculated Operational Recommendations ({decisions.length})
        </h2>

        {decisions.length === 0 ? (
          <EmptyState
            title="No active operational alerts"
            description="All monitored facility-medicine pairs are within healthy thresholds."
          />
        ) : (
          <div className="space-y-4">
            {decisions.map((dec) => (
              <article
                key={dec.id}
                className="bg-surface border border-border rounded-md p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                  <div>
                    <div className="text-sm font-semibold text-navy-950">{dec.medicineName}</div>
                    <div className="text-xs text-navy-600">
                      {dec.facilityName} · Category: {dec.category.replace('_', ' ')}
                    </div>
                  </div>
                  <StatusBadge label={dec.priority} tone={riskToTone(dec.priority)} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <div className="font-semibold text-navy-700 uppercase tracking-wider text-[11px]">
                      What Is Happening?
                    </div>
                    <p className="mt-1 text-navy-950">{dec.what}</p>
                  </div>
                  <div>
                    <div className="font-semibold text-navy-700 uppercase tracking-wider text-[11px]">
                      Why Is It Happening?
                    </div>
                    <p className="mt-1 text-navy-800">{dec.why}</p>
                  </div>
                  <div>
                    <div className="font-semibold text-navy-700 uppercase tracking-wider text-[11px]">
                      What Is the Operational Impact?
                    </div>
                    <p className="mt-1 text-navy-800">{dec.impact}</p>
                  </div>
                  <div>
                    <div className="font-semibold text-teal-700 uppercase tracking-wider text-[11px]">
                      What Action Is Recommended?
                    </div>
                    <p className="mt-1 text-navy-950 font-medium">{dec.action}</p>
                  </div>
                </div>

                <div className="bg-canvas border border-border rounded p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-navy-700 mb-2">
                    What Data Supports the Recommendation? (Calculated Evidence)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    {Object.entries(dec.evidence).map(([k, v]) => (
                      <div key={k}>
                        <div className="text-[11px] text-navy-600 font-mono">{k}</div>
                        <div className="font-semibold text-navy-950">{String(v ?? '—')}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
