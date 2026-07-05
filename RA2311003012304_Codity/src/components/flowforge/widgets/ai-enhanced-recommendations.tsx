'use client';

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { motion } from 'framer-motion';
import { Sparkles, Brain, AlertCircle, Info, RefreshCcw, Lightbulb } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useState } from 'react';

interface AIRecommendations {
  healthAssessment: string;
  recommendations: Array<{ title: string; description: string; priority: string }>;
  generatedAt: string;
}

export function AiEnhancedRecommendations() {
  const [refreshing, setRefreshing] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['ai-recommendations'],
    queryFn: () => apiClient.get<AIRecommendations>('/api/v1/insights/ai-recommendations'),
    refetchInterval: 180_000,
  });

  async function handleRefresh() {
    setRefreshing(true);
    await refetch();
    setTimeout(() => setRefreshing(false), 1000);
  }

  const priorityColors: Record<string, string> = {
    HIGH: 'bg-red-500/10 text-red-400 border-red-500/20',
    MEDIUM: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    LOW: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  };

  const priorityIcons: Record<string, React.ComponentType<{ className?: string }>> = {
    HIGH: AlertCircle,
    MEDIUM: AlertCircle,
    LOW: Info,
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="bento-card overflow-hidden"
    >
      <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-bento-border">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-500/20 to-purple-500/20 flex items-center justify-center">
            <Lightbulb className="w-4 h-4 text-amber-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-zinc-200">AI Recommendations</h3>
              <Sparkles className="w-3 h-3 text-amber-400" />
            </div>
            <p className="text-[10px] text-zinc-500">Gemini-powered operational intelligence</p>
          </div>
        </div>
        <button
          onClick={handleRefresh}
          className="p-1.5 rounded-md hover:bg-zinc-800/50 text-zinc-500 hover:text-zinc-300 transition-all"
        >
          <RefreshCcw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="p-5">
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <div className="flex flex-col items-center gap-2">
              <div className="w-6 h-6 border-2 border-amber-400/30 border-t-amber-400 rounded-full animate-spin" />
              <span className="text-xs text-zinc-500">AI is analyzing metrics…</span>
            </div>
          </div>
        ) : data ? (
          <div className="space-y-4">
            <div className="bg-gradient-to-r from-blue-500/5 to-purple-500/5 rounded-xl p-4 border border-blue-500/10">
              <div className="flex items-start gap-3">
                <Brain className="w-5 h-5 text-purple-400 mt-0.5 flex-shrink-0" />
                <div>
                  <h4 className="text-xs font-bold text-zinc-200 uppercase tracking-wider mb-1">System Health</h4>
                  <p className="text-xs text-zinc-300 leading-relaxed">{data.healthAssessment}</p>
                </div>
              </div>
            </div>
            <div className="space-y-2">
              {data.recommendations.map((rec, i) => {
                const PrioIcon = priorityIcons[rec.priority] || Info;
                return (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.08 }}
                    className={cn(
                      'rounded-xl p-3.5 border transition-all hover:scale-[1.01]',
                      priorityColors[rec.priority] || 'bg-zinc-800/30 text-zinc-400 border-zinc-800',
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <PrioIcon className="w-4 h-4 mt-0.5 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-sm font-semibold text-zinc-200">{rec.title}</h4>
                          <span className={cn(
                            'text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full flex-shrink-0',
                            rec.priority === 'HIGH' ? 'bg-red-500/15 text-red-400' :
                            rec.priority === 'MEDIUM' ? 'bg-amber-500/15 text-amber-400' :
                            'bg-emerald-500/15 text-emerald-400',
                          )}>
                            {rec.priority}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 mt-1 leading-relaxed">{rec.description}</p>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
            <p className="text-[10px] text-zinc-600 text-center">
              Generated {new Date(data.generatedAt).toLocaleTimeString()}
            </p>
          </div>
        ) : null}
      </div>
    </motion.div>
  );
}
