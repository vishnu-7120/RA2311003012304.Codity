'use client';

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { motion } from 'framer-motion';
import {
  AlertTriangle, Brain, RefreshCcw, Sparkles, TrendingUp,
  Clock, Activity, Lightbulb,
} from 'lucide-react';
import { useState } from 'react';

export function AiFailureSummary() {
  const [refreshing, setRefreshing] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['ai-failure-summary'],
    queryFn: () => apiClient.get<{
      summary: string;
      generatedAt: string;
      metrics: { failedToday: number; totalToday: number; failureRate: number };
    }>('/api/v1/insights/ai-summary'),
    refetchInterval: 120_000,
  });

  async function handleRefresh() {
    setRefreshing(true);
    await refetch();
    setTimeout(() => setRefreshing(false), 1000);
  }

  function renderBold(text: string): React.ReactNode[] {
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={i} className="font-semibold text-zinc-100">{part.slice(2, -2)}</strong>;
      }
      return part;
    });
  }

  function parseSummary(text: string) {
    const lines = text.split('\n').filter(Boolean);
    const sections: { heading: string; items: string[] }[] = [];
    let current: { heading: string; items: string[] } | null = null;
    for (const line of lines) {
      if (line.startsWith('### ')) {
        if (current) sections.push(current);
        current = { heading: line.replace(/^###\s*/, '').trim(), items: [] };
      } else if (line.startsWith('- ') || line.startsWith('* ')) {
        if (current) current.items.push(line.replace(/^[-*]\s*/, ''));
      } else if (line.trim()) {
        if (!current) current = { heading: '', items: [] };
        current.items.push(line.trim());
      }
    }
    if (current) sections.push(current);
    return sections;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="bento-card overflow-hidden"
    >
      <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-bento-border">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-500/20 to-blue-500/20 flex items-center justify-center">
            <Brain className="w-4 h-4 text-purple-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-zinc-200">AI Failure Summary</h3>
              <Sparkles className="w-3 h-3 text-amber-400" />
            </div>
            <p className="text-[10px] text-zinc-500">Gemini-powered failure analysis</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {data?.metrics && (
            <div className="flex items-center gap-1.5 text-[10px]">
              <AlertTriangle className={data.metrics.failedToday > 0 ? 'w-3 h-3 text-red-400' : 'w-3 h-3 text-emerald-400'} />
              <span className={data.metrics.failedToday > 0 ? 'text-red-400 font-semibold' : 'text-emerald-400 font-semibold'}>
                {data.metrics.failedToday} failed
              </span>
            </div>
          )}
          <button
            onClick={handleRefresh}
            className="p-1.5 rounded-md hover:bg-zinc-800/50 text-zinc-500 hover:text-zinc-300 transition-all"
          >
            <RefreshCcw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="p-5">
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <div className="flex flex-col items-center gap-2">
              <div className="w-6 h-6 border-2 border-purple-400/30 border-t-purple-400 rounded-full animate-spin" />
              <span className="text-xs text-zinc-500">AI is analyzing failures…</span>
            </div>
          </div>
        ) : data ? (
          <div className="space-y-3">
            {data.metrics.failedToday > 0 ? (
              <>
                <div className="flex items-center gap-3 text-xs text-zinc-400 pb-2 border-b border-bento-border">
                  <span className="flex items-center gap-1">
                    <TrendingUp className="w-3 h-3" />
                    Rate: <span className="text-zinc-200 font-semibold">{data.metrics.failureRate.toFixed(1)}%</span>
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {data.metrics.failedToday}/{data.metrics.totalToday} jobs
                  </span>
                  <span className="flex items-center gap-1 ml-auto">
                    <Activity className="w-3 h-3" />
                    <span className="text-zinc-600">{new Date(data.generatedAt).toLocaleTimeString()}</span>
                  </span>
                </div>
                <div className="prose prose-invert prose-sm max-w-none">
                  {parseSummary(data.summary).map((section, i) => (
                    <div key={i} className="mb-3">
                      {section.heading && (
                        <h4 className="text-xs font-bold text-zinc-200 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                          <Lightbulb className="w-3 h-3 text-amber-400" />
                          {section.heading}
                        </h4>
                      )}
                      <ul className="space-y-1">
                        {section.items.map((item, j) => (
                          <li key={j} className="text-xs text-zinc-300 leading-relaxed flex items-start gap-2">
                            <span className="w-1 h-1 rounded-full bg-purple-400/60 mt-1.5 flex-shrink-0" />
                            {renderBold(item)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center py-6 text-zinc-500">
                <div className="w-12 h-12 rounded-full bg-emerald-500/10 flex items-center justify-center mb-3">
                  <TrendingUp className="w-6 h-6 text-emerald-400" />
                </div>
                <p className="text-sm font-medium text-zinc-300">No failures to analyze</p>
                <p className="text-xs mt-1">All jobs are processing normally. AI summary will activate when failures are detected.</p>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </motion.div>
  );
}
