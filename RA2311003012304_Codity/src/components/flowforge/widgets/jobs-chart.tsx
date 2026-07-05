'use client';

import { useState, useRef, useCallback } from 'react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Brush,
} from 'recharts';
import { cn } from '@/lib/utils';
import { Download, ArrowClockwise } from '@phosphor-icons/react';
import { motion } from 'framer-motion';

interface Props {
  data: Array<{ timestamp: string; completed: number; failed: number; enqueued: number }>;
  onRangeChange?: (hours: number) => void;
  isLoading?: boolean;
}

type TimeRange = { label: string; hours: number };

const TIME_RANGES: TimeRange[] = [
  { label: '1h', hours: 1 },
  { label: '6h', hours: 6 },
  { label: '24h', hours: 24 },
  { label: '7d', hours: 168 },
  { label: '30d', hours: 720 },
];

function fmtTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function fmtTimeShort(iso: string): string {
  const d = new Date(iso);
  if (d.getDate() !== new Date().getDate()) {
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-zinc-900/95 backdrop-blur border border-zinc-800 rounded-xl p-3 shadow-xl shadow-black/20">
      <p className="text-xs text-zinc-400 mb-2 font-medium">{fmtTime(label)}</p>
      {payload.map((entry: any) => (
        <div key={entry.name} className="flex items-center gap-2 text-xs">
          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span className="text-zinc-300">{entry.name}:</span>
          <span className="font-semibold text-zinc-100">{entry.value.toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
};

export function JobsChart({ data, onRangeChange, isLoading }: Props) {
  const [activeRange, setActiveRange] = useState(24);
  const [isExporting, setIsExporting] = useState(false);
  const chartRef = useRef<HTMLDivElement>(null);

  const handleRangeChange = useCallback((hours: number) => {
    setActiveRange(hours);
    onRangeChange?.(hours);
  }, [onRangeChange]);

  const handleExport = useCallback(async () => {
    if (!chartRef.current) return;
    setIsExporting(true);

    try {
      // Get the SVG element from recharts
      const svgElement = chartRef.current.querySelector('svg');
      if (!svgElement) return;

      // Clone and prepare for export
      const clonedSvg = svgElement.cloneNode(true) as SVGSVGElement;
      clonedSvg.setAttribute('width', '1200');
      clonedSvg.setAttribute('height', '400');

      // Add background
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('width', '100%');
      rect.setAttribute('height', '100%');
      rect.setAttribute('fill', '#0f0f1a');
      clonedSvg.insertBefore(rect, clonedSvg.firstChild);

      // Convert to blob and download
      const svgData = new XMLSerializer().serializeToString(clonedSvg);
      const blob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `jobs-chart-${activeRange}h-${Date.now()}.svg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export failed:', err);
    } finally {
      setIsExporting(false);
    }
  }, [activeRange]);

  return (
    <div className="space-y-3">
      {/* Controls Bar */}
      <div className="flex items-center justify-between">
        {/* Time Range Selector */}
        <div className="flex items-center gap-1 p-0.5 bg-white/[0.02] rounded-lg border border-white/[0.04]">
          {TIME_RANGES.map((range) => (
            <button
              key={range.hours}
              onClick={() => handleRangeChange(range.hours)}
              className={cn(
                'px-2.5 py-1 text-[10px] font-medium rounded-md transition-all duration-150',
                activeRange === range.hours
                  ? 'bg-white/[0.08] text-zinc-100 shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-300 hover:bg-white/[0.03]',
              )}
            >
              {range.label}
            </button>
          ))}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => handleRangeChange(activeRange)}
            disabled={isLoading}
            className={cn(
              'p-1.5 rounded-md transition-all',
              'text-zinc-500 hover:text-zinc-300 hover:bg-white/[0.04]',
              isLoading && 'opacity-50',
            )}
            title="Refresh data"
          >
            <ArrowClockwise className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
          </button>
          <button
            onClick={handleExport}
            disabled={isExporting}
            className={cn(
              'p-1.5 rounded-md transition-all',
              'text-zinc-500 hover:text-zinc-300 hover:bg-white/[0.04]',
              isExporting && 'opacity-50',
            )}
            title="Export chart"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Chart */}
      <div ref={chartRef}>
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={data} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="completedGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.2} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="enqueuedGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#6366f1" stopOpacity={0.15} />
                <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="failedGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#ef4444" stopOpacity={0.15} />
                <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#27272a" strokeOpacity={0.5} />
            <XAxis
              dataKey="timestamp"
              tickFormatter={fmtTimeShort}
              stroke="#52525b"
              fontSize={10}
              tickMargin={8}
              axisLine={false}
              tickLine={false}
            />
            <YAxis stroke="#52525b" fontSize={10} axisLine={false} tickLine={false} />
            <Tooltip content={<CustomTooltip />} />
            <Area
              type="monotone"
              dataKey="enqueued"
              stroke="#6366f1"
              strokeWidth={1.5}
              fill="url(#enqueuedGrad)"
              dot={false}
              name="Enqueued"
              animationDuration={500}
            />
            <Area
              type="monotone"
              dataKey="completed"
              stroke="#10b981"
              strokeWidth={2}
              fill="url(#completedGrad)"
              dot={false}
              name="Completed"
              animationDuration={500}
            />
            <Area
              type="monotone"
              dataKey="failed"
              stroke="#ef4444"
              strokeWidth={1.5}
              fill="url(#failedGrad)"
              dot={false}
              name="Failed"
              animationDuration={500}
            />
            {/* Zoom/pan brush */}
            <Brush
              dataKey="timestamp"
              height={24}
              stroke="#3f3f46"
              fill="#18181b"
              tickFormatter={fmtTimeShort}
              travellerWidth={8}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
