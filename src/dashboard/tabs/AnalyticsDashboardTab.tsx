import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpDown,
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Flame,
  Globe,
  Layers,
  Search,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type { ApplicationDraft } from '../../types';
import type { ApplicationSubmission } from '../../services/db';
import {
  buildApplicationAnalytics,
  buildApplicationsCsv,
  formatFullDate,
  type DateRangeKey,
  type ScopeKey,
} from '../../services/analytics/applicationAnalytics';

interface Props {
  submissions: ApplicationSubmission[];
  drafts: ApplicationDraft[];
  onNavigate?: (tab: string) => void;
}

const PORTAL_COLORS = [
  '#0d9488', // teal-600
  '#0f172a', // slate-900
  '#10b981', // emerald-500
  '#334155', // slate-700
  '#14b8a6', // teal-500
  '#64748b', // slate-500
  '#047857', // emerald-700
  '#94a3b8', // slate-400
];

function ensureAbsoluteUrl(url?: string): string {
  if (!url) return '#';
  if (/^https?:\/\//i.test(url)) return url;
  return `https://${url}`;
}

export default function AnalyticsDashboardTab({ submissions, drafts, onNavigate }: Props) {
  const [dateRange, setDateRange] = useState<DateRangeKey>('30d');
  const [scope, setScope] = useState<ScopeKey>('all');
  const [chartStyle, setChartStyle] = useState<'bar' | 'trend'>('bar');
  const [selectedCompany, setSelectedCompany] = useState<string | null>(null);
  const [selectedPortal, setSelectedPortal] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'company' | 'fields'>('newest');

  const [hoveredDay, setHoveredDay] = useState<number | null>(null);
  const [hoveredPortal, setHoveredPortal] = useState<string | null>(null);
  const [hoveredHeatDate, setHoveredHeatDate] = useState<string | null>(null);

  const analytics = useMemo(
    () => buildApplicationAnalytics(submissions, drafts, { dateRange, scope }),
    [submissions, drafts, dateRange, scope]
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return analytics.records
      .filter(r => {
        if (selectedCompany && r.companyName.toLowerCase() !== selectedCompany.toLowerCase()) return false;
        if (selectedPortal && r.portalName !== selectedPortal) return false;
        if (selectedDate && r.dateKey !== selectedDate) return false;
        if (q) {
          return (
            r.companyName.toLowerCase().includes(q) ||
            r.jobTitle.toLowerCase().includes(q) ||
            r.portalName.toLowerCase().includes(q) ||
            r.domain.toLowerCase().includes(q) ||
            r.dateKey.includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'oldest') return a.timestamp - b.timestamp;
        if (sortBy === 'company') return a.companyName.localeCompare(b.companyName);
        if (sortBy === 'fields') return b.fieldsCount - a.fieldsCount;
        return b.timestamp - a.timestamp;
      });
  }, [analytics.records, selectedCompany, selectedPortal, selectedDate, searchQuery, sortBy]);

  const hasActiveFilter = Boolean(selectedCompany || selectedPortal || selectedDate || searchQuery.trim());

  const clearFilters = () => {
    setSelectedCompany(null);
    setSelectedPortal(null);
    setSelectedDate(null);
    setSearchQuery('');
  };

  const handleExportCsv = () => {
    const csv = buildApplicationsCsv(filteredRecords);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `autofillbot-analytics-${dateRange}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const { summary, dailySeries, heatmap, companies, portals, weekdays } = analytics;
  const maxDaily = Math.max(1, ...dailySeries.map(d => d.totalCount));
  const maxCompanyTotal = Math.max(1, ...companies.map(c => c.total));
  const maxWeekdayCount = Math.max(1, ...weekdays.map(w => w.count));

  // SVG Timeline dimensions
  const chartWidth = 680;
  const chartHeight = 220;
  const padLeft = 30;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 30;
  const innerWidth = chartWidth - padLeft - padRight;
  const innerHeight = chartHeight - padTop - padBottom;
  const yTicks = maxDaily <= 4
    ? Array.from({ length: maxDaily + 1 }, (_, i) => i)
    : [0, Math.ceil(maxDaily / 2), maxDaily];

  const barStep = dailySeries.length > 0 ? innerWidth / dailySeries.length : innerWidth;
  const barWidth = Math.max(3, Math.min(26, barStep * 0.68));
  const labelStride = Math.max(1, Math.ceil(dailySeries.length / 8));

  const trendPoints = dailySeries.map((d, idx) => {
    const x = padLeft + barStep * idx + barStep / 2;
    const y = padTop + innerHeight - (d.totalCount / maxDaily) * innerHeight;
    return { x, y, d };
  });
  const linePath = trendPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = trendPoints.length > 0
    ? `${linePath} L ${trendPoints[trendPoints.length - 1].x.toFixed(1)} ${(padTop + innerHeight).toFixed(1)} L ${trendPoints[0].x.toFixed(1)} ${(padTop + innerHeight).toFixed(1)} Z`
    : '';

  // SVG Donut chart geometry
  const donutSize = 168;
  const donutRadius = 62;
  const donutStroke = 20;
  const circumference = 2 * Math.PI * donutRadius;
  let runningOffset = 0;
  const donutSlices = portals.map((p, idx) => {
    const fraction = analytics.records.length > 0 ? p.total / analytics.records.length : 0;
    const dash = fraction * circumference;
    const slice = {
      ...p,
      color: PORTAL_COLORS[idx % PORTAL_COLORS.length],
      dash,
      offset: runningOffset,
    };
    runningOffset += dash;
    return slice;
  });

  const hoveredDayPoint = hoveredDay !== null ? dailySeries[hoveredDay] : null;
  const hoveredHeatCell = hoveredHeatDate ? heatmap.find(c => c.dateKey === hoveredHeatDate) : null;
  const isCompletelyEmpty = submissions.length === 0 && drafts.length === 0;

  const getHeatColor = (cell: typeof heatmap[number]) => {
    if (cell.isFuture) return 'bg-transparent border-transparent';
    switch (cell.level) {
      case 4: return 'bg-emerald-600 border-emerald-700/40';
      case 3: return 'bg-teal-600 border-teal-700/30';
      case 2: return 'bg-teal-400 border-teal-500/30';
      case 1: return 'bg-teal-200 border-teal-300/50';
      default: return 'bg-slate-100 border-slate-200/70';
    }
  };

  return (
    <div className="space-y-5">
      {/* Executive Header Band */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 text-white p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[11px] font-medium text-teal-300">
              <BarChart3 className="w-3.5 h-3.5 text-teal-400" strokeWidth={2} />
              <span>Interactive Insights</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white">
              Application analytics
            </h1>
            <p className="text-xs text-slate-300 max-w-xl">
              Track daily momentum, companies covered, hiring portal distribution, and autofill efficiency from your local application history.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Date Range Segmented Control */}
            <div className="p-0.5 bg-slate-800 border border-slate-700 rounded-lg flex items-center gap-0.5" role="group" aria-label="Date range">
              {([
                { id: '7d', label: '7D' },
                { id: '30d', label: '30D' },
                { id: '90d', label: '90D' },
                { id: 'all', label: 'All' },
              ] as Array<{ id: DateRangeKey; label: string }>).map(opt => (
                <button
                  key={opt.id}
                  onClick={() => {
                    setDateRange(opt.id);
                    setSelectedDate(null);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                    dateRange === opt.id
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Scope Toggle */}
            <div className="p-0.5 bg-slate-800 border border-slate-700 rounded-lg flex items-center gap-0.5" role="group" aria-label="Application scope">
              <button
                onClick={() => setScope('all')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  scope === 'all' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                All activity
              </button>
              <button
                onClick={() => setScope('applied')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  scope === 'applied' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Submitted only
              </button>
            </div>

            <button
              onClick={handleExportCsv}
              disabled={filteredRecords.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 border border-slate-700 rounded-lg text-xs font-medium transition-colors"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Export CSV</span>
            </button>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {isCompletelyEmpty ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-12 text-center shadow-xs space-y-4">
          <div className="w-12 h-12 rounded-xl bg-teal-50 border border-teal-200/70 text-teal-600 flex items-center justify-center mx-auto">
            <BarChart3 className="w-6 h-6" strokeWidth={1.75} />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-sm font-semibold text-slate-900">No application data yet</h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Once you start applying or save drafts on job portals, this dashboard will automatically chart your daily apply count, companies covered, streaks, and portal mix.
            </p>
          </div>
          {onNavigate && (
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                onClick={() => onNavigate('history')}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-medium transition-colors"
              >
                <span>Open Applications</span>
              </button>
              <button
                onClick={() => onNavigate('resume')}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg text-xs font-medium transition-colors"
              >
                <span>Upload Resume</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Cross-Filter Active Chips */}
          {hasActiveFilter && (
            <div className="flex flex-wrap items-center gap-2 px-3.5 py-2.5 rounded-xl bg-teal-50/70 border border-teal-200/80 text-xs">
              <span className="font-medium text-teal-900">Active filters:</span>
              {selectedDate && (
                <button
                  onClick={() => setSelectedDate(null)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-teal-200 text-teal-800 font-medium hover:bg-teal-100/50"
                >
                  <Calendar className="w-3 h-3" strokeWidth={1.75} />
                  <span>{formatFullDate(selectedDate)}</span>
                  <X className="w-3 h-3" strokeWidth={2} />
                </button>
              )}
              {selectedCompany && (
                <button
                  onClick={() => setSelectedCompany(null)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-teal-200 text-teal-800 font-medium hover:bg-teal-100/50"
                >
                  <Building2 className="w-3 h-3" strokeWidth={1.75} />
                  <span>{selectedCompany}</span>
                  <X className="w-3 h-3" strokeWidth={2} />
                </button>
              )}
              {selectedPortal && (
                <button
                  onClick={() => setSelectedPortal(null)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-teal-200 text-teal-800 font-medium hover:bg-teal-100/50"
                >
                  <Globe className="w-3 h-3" strokeWidth={1.75} />
                  <span>{selectedPortal}</span>
                  <X className="w-3 h-3" strokeWidth={2} />
                </button>
              )}
              {searchQuery.trim() && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-teal-200 text-teal-800 font-medium hover:bg-teal-100/50"
                >
                  <Search className="w-3 h-3" strokeWidth={1.75} />
                  <span>&ldquo;{searchQuery.trim()}&rdquo;</span>
                  <X className="w-3 h-3" strokeWidth={2} />
                </button>
              )}
              <button
                onClick={clearFilters}
                className="ml-auto text-[11px] font-semibold text-teal-700 hover:text-teal-900 underline"
              >
                Clear all
              </button>
            </div>
          )}

          {/* KPI Metric Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-500">Total applied</span>
                <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-600">
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} />
                </div>
              </div>
              <div className="mt-2.5 flex items-baseline justify-between gap-2">
                <span data-testid="kpi-total-applied" className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                  {summary.totalApplied}
                </span>
                {summary.deltaAppliedPct !== null && (
                  <span
                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold tabular-nums ${
                      summary.deltaAppliedPct > 0
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                        : summary.deltaAppliedPct < 0
                        ? 'bg-amber-50 text-amber-700 border border-amber-200/70'
                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}
                    title={`Previous period: ${summary.previousPeriodApplied} submitted`}
                  >
                    {summary.deltaAppliedPct >= 0 ? (
                      <TrendingUp className="w-3 h-3" strokeWidth={2} />
                    ) : (
                      <TrendingDown className="w-3 h-3" strokeWidth={2} />
                    )}
                    <span>{summary.deltaAppliedPct > 0 ? `+${summary.deltaAppliedPct}%` : `${summary.deltaAppliedPct}%`}</span>
                  </span>
                )}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                {summary.totalDrafts} in progress • {summary.completionRate}% completion
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-500">Companies covered</span>
                <div className="w-7 h-7 rounded-lg bg-teal-50 border border-teal-200/80 flex items-center justify-center text-teal-600">
                  <Building2 className="w-3.5 h-3.5" strokeWidth={2} />
                </div>
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span data-testid="kpi-companies-covered" className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                  {scope === 'applied' ? summary.totalCompaniesApplied : summary.totalCompaniesAll}
                </span>
                <span className="text-[11px] text-slate-400">
                  {summary.totalCompaniesApplied} applied
                </span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                Across {summary.uniquePortals} {summary.uniquePortals === 1 ? 'portal' : 'portals'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-500">Active days & streak</span>
                <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700">
                  <Flame className="w-3.5 h-3.5 text-teal-600" strokeWidth={2} />
                </div>
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                  {summary.activeDays}
                </span>
                <span className="text-[11px] font-medium text-teal-700 bg-teal-50 border border-teal-200/70 px-1.5 py-0.5 rounded tabular-nums">
                  {summary.currentStreak}d streak
                </span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500 truncate">
                {summary.bestDay
                  ? `Peak: ${summary.bestDay.count} on ${summary.bestDay.label}`
                  : 'No peak day yet'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-500">Fields autofilled / saved</span>
                <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700">
                  <Layers className="w-3.5 h-3.5 text-slate-600" strokeWidth={2} />
                </div>
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                  {summary.totalFieldsFilled}
                </span>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {summary.avgFieldsPerApp} avg/app
                </span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Tracked in selected range
              </div>
            </div>
          </div>

          {/* Primary Chart Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Daily Applications Chart */}
            <div className="lg:col-span-2 rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs flex flex-col">
              <div className="flex items-center justify-between gap-3 mb-3">
                <div>
                  <h2 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-teal-600" strokeWidth={2} />
                    <span>Applications over time</span>
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Click any day to filter the table below.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="hidden sm:flex items-center gap-2.5 text-[10px] font-medium text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-xs bg-emerald-500" />
                      <span>Submitted</span>
                    </span>
                    {scope === 'all' && (
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-xs bg-teal-300" />
                        <span>Draft</span>
                      </span>
                    )}
                  </div>
                  <div className="p-0.5 bg-slate-100 border border-slate-200 rounded-md flex items-center">
                    <button
                      onClick={() => setChartStyle('bar')}
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                        chartStyle === 'bar' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      Bar
                    </button>
                    <button
                      onClick={() => setChartStyle('trend')}
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                        chartStyle === 'trend' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      Trend
                    </button>
                  </div>
                </div>
              </div>

              <div className="relative flex-1 min-h-[220px]">
                <svg
                  viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                  className="w-full h-56 select-none overflow-visible"
                  role="img"
                  aria-label="Daily applications chart"
                >
                  <defs>
                    <linearGradient id="autofillbotAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0d9488" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#0d9488" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal gridlines */}
                  {yTicks.map(tick => {
                    const y = padTop + innerHeight - (tick / maxDaily) * innerHeight;
                    return (
                      <g key={tick}>
                        <line
                          x1={padLeft}
                          x2={chartWidth - padRight}
                          y1={y}
                          y2={y}
                          stroke="#e2e8f0"
                          strokeWidth="1"
                          strokeDasharray={tick === 0 ? undefined : '3 3'}
                        />
                        <text
                          x={padLeft - 8}
                          y={y + 3}
                          textAnchor="end"
                          fontSize="10"
                          fill="#64748b"
                          fontFamily="ui-monospace, SFMono-Regular, monospace"
                        >
                          {tick}
                        </text>
                      </g>
                    );
                  })}

                  {chartStyle === 'bar' ? (
                    dailySeries.map((d, idx) => {
                      const cx = padLeft + barStep * idx + barStep / 2;
                      const x = cx - barWidth / 2;
                      const appliedH = (d.appliedCount / maxDaily) * innerHeight;
                      const draftH = (d.draftCount / maxDaily) * innerHeight;
                      const totalH = appliedH + draftH;
                      const isSelected = selectedDate === d.dateKey;
                      const isHovered = hoveredDay === idx;

                      return (
                        <g
                          key={d.dateKey}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredDay(idx)}
                          onMouseLeave={() => setHoveredDay(null)}
                          onClick={() => setSelectedDate(prev => (prev === d.dateKey ? null : d.dateKey))}
                        >
                          {/* Hit area */}
                          <rect
                            x={padLeft + barStep * idx}
                            y={padTop}
                            width={barStep}
                            height={innerHeight}
                            fill={isSelected ? 'rgba(13, 148, 136, 0.12)' : isHovered ? 'rgba(15, 23, 42, 0.04)' : 'transparent'}
                            rx="3"
                          />
                          {totalH > 0 ? (
                            <>
                              {d.appliedCount > 0 && (
                                <rect
                                  x={x}
                                  y={padTop + innerHeight - appliedH}
                                  width={barWidth}
                                  height={appliedH}
                                  rx="2"
                                  fill={isSelected ? '#047857' : isHovered ? '#059669' : '#10b981'}
                                />
                              )}
                              {d.draftCount > 0 && (
                                <rect
                                  x={x}
                                  y={padTop + innerHeight - appliedH - draftH}
                                  width={barWidth}
                                  height={draftH}
                                  rx="2"
                                  fill={isSelected ? '#0f766e' : isHovered ? '#2dd4bf' : '#5eead4'}
                                />
                              )}
                            </>
                          ) : (
                            <rect
                              x={x}
                              y={padTop + innerHeight - 2}
                              width={barWidth}
                              height={2}
                              rx="1"
                              fill="#e2e8f0"
                            />
                          )}
                        </g>
                      );
                    })
                  ) : (
                    <>
                      {areaPath && <path d={areaPath} fill="url(#autofillbotAreaGrad)" />}
                      {linePath && (
                        <path
                          d={linePath}
                          fill="none"
                          stroke="#0d9488"
                          strokeWidth="2.25"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}
                      {trendPoints.map(({ x, y, d }, idx) => {
                        const isSelected = selectedDate === d.dateKey;
                        const isHovered = hoveredDay === idx;
                        return (
                          <g
                            key={d.dateKey}
                            className="cursor-pointer"
                            onMouseEnter={() => setHoveredDay(idx)}
                            onMouseLeave={() => setHoveredDay(null)}
                            onClick={() => setSelectedDate(prev => (prev === d.dateKey ? null : d.dateKey))}
                          >
                            <rect
                              x={padLeft + barStep * idx}
                              y={padTop}
                              width={barStep}
                              height={innerHeight}
                              fill="transparent"
                            />
                            {(d.totalCount > 0 || isHovered || isSelected) && (
                              <circle
                                cx={x}
                                cy={y}
                                r={isSelected || isHovered ? 5 : 3.2}
                                fill={isSelected ? '#047857' : '#ffffff'}
                                stroke={isSelected ? '#047857' : '#0d9488'}
                                strokeWidth="2"
                              />
                            )}
                          </g>
                        );
                      })}
                    </>
                  )}

                  {/* X-axis date labels */}
                  {dailySeries.map((d, idx) => {
                    if (idx % labelStride !== 0 && idx !== dailySeries.length - 1) return null;
                    const cx = padLeft + barStep * idx + barStep / 2;
                    return (
                      <text
                        key={`lbl-${d.dateKey}`}
                        x={cx}
                        y={chartHeight - 8}
                        textAnchor="middle"
                        fontSize="10"
                        fill="#64748b"
                      >
                        {d.shortLabel}
                      </text>
                    );
                  })}
                </svg>

                {hoveredDayPoint && (
                  <div className="absolute top-1 right-2 pointer-events-none rounded-lg bg-slate-900 text-white px-3 py-2 shadow-lg border border-slate-700 text-[11px] max-w-[220px]">
                    <div className="font-semibold text-white">{hoveredDayPoint.fullLabel}</div>
                    <div className="flex items-center gap-3 mt-1 text-slate-300 tabular-nums">
                      <span>Submitted: <strong className="text-emerald-400">{hoveredDayPoint.appliedCount}</strong></span>
                      {scope === 'all' && (
                        <span>Draft: <strong className="text-teal-300">{hoveredDayPoint.draftCount}</strong></span>
                      )}
                    </div>
                    {hoveredDayPoint.companies.length > 0 && (
                      <div className="mt-1 text-[10px] text-slate-400 truncate">
                        {hoveredDayPoint.companies.slice(0, 3).join(', ')}
                        {hoveredDayPoint.companies.length > 3 ? ` +${hoveredDayPoint.companies.length - 3}` : ''}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Hiring Portal Donut Chart */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs flex flex-col">
              <div className="mb-3">
                <h2 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-teal-600" strokeWidth={2} />
                  <span>Hiring portals</span>
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Click a portal to filter results.
                </p>
              </div>

              {portals.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-xs text-slate-400 py-8">
                  No applications in this range.
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-between gap-3">
                  <div className="relative flex items-center justify-center">
                    <svg width={donutSize} height={donutSize} viewBox={`0 0 ${donutSize} ${donutSize}`} className="-rotate-90">
                      <circle
                        cx={donutSize / 2}
                        cy={donutSize / 2}
                        r={donutRadius}
                        fill="none"
                        stroke="#f1f5f9"
                        strokeWidth={donutStroke}
                      />
                      {donutSlices.map(slice => {
                        const isActive = selectedPortal === slice.portal;
                        const isDimmed = (selectedPortal && !isActive) || (hoveredPortal && hoveredPortal !== slice.portal);
                        return (
                          <circle
                            key={slice.portal}
                            cx={donutSize / 2}
                            cy={donutSize / 2}
                            r={donutRadius}
                            fill="none"
                            stroke={slice.color}
                            strokeWidth={isActive || hoveredPortal === slice.portal ? donutStroke + 3 : donutStroke}
                            strokeDasharray={`${Math.max(1, slice.dash - 2)} ${circumference}`}
                            strokeDashoffset={-slice.offset}
                            opacity={isDimmed ? 0.35 : 1}
                            className="cursor-pointer transition-all duration-150"
                            onMouseEnter={() => setHoveredPortal(slice.portal)}
                            onMouseLeave={() => setHoveredPortal(null)}
                            onClick={() => setSelectedPortal(prev => (prev === slice.portal ? null : slice.portal))}
                          />
                        );
                      })}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                      <span className="text-xl font-semibold text-slate-900 font-mono tabular-nums">
                        {hoveredPortal
                          ? portals.find(p => p.portal === hoveredPortal)?.total || 0
                          : selectedPortal
                          ? portals.find(p => p.portal === selectedPortal)?.total || 0
                          : analytics.records.length}
                      </span>
                      <span className="text-[10px] text-slate-500 max-w-[84px] truncate">
                        {hoveredPortal || selectedPortal || 'Total'}
                      </span>
                    </div>
                  </div>

                  <div className="w-full space-y-1 max-h-36 overflow-y-auto pr-1">
                    {donutSlices.map(slice => {
                      const isSelected = selectedPortal === slice.portal;
                      return (
                        <button
                          key={slice.portal}
                          onMouseEnter={() => setHoveredPortal(slice.portal)}
                          onMouseLeave={() => setHoveredPortal(null)}
                          onClick={() => setSelectedPortal(prev => (prev === slice.portal ? null : slice.portal))}
                          className={`w-full flex items-center justify-between px-2 py-1 rounded-md text-[11px] transition-colors ${
                            isSelected ? 'bg-teal-50 text-teal-900 font-semibold' : 'hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: slice.color }} />
                            <span className="truncate">{slice.portal}</span>
                          </span>
                          <span className="font-mono tabular-nums text-slate-600 shrink-0 ml-2">
                            {slice.total} <span className="text-slate-400">({slice.sharePct}%)</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Secondary Row: Companies Ranking + 12-Week Heatmap & Weekdays */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Companies Covered */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-teal-600" strokeWidth={2} />
                    <span>Companies covered</span>
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {companies.length} unique {companies.length === 1 ? 'company' : 'companies'} — click to filter timeline.
                  </p>
                </div>
              </div>

              {companies.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-xs text-slate-400 py-8">
                  No companies recorded in this range.
                </div>
              ) : (
                <div className="space-y-2 max-h-[290px] overflow-y-auto pr-1">
                  {companies.map(c => {
                    const widthPct = Math.max(4, Math.round((c.total / maxCompanyTotal) * 100));
                    const isSelected = selectedCompany?.toLowerCase() === c.key;
                    const initials = c.company.slice(0, 2).toUpperCase();
                    return (
                      <button
                        key={c.key}
                        onClick={() => setSelectedCompany(prev => (prev?.toLowerCase() === c.key ? null : c.company))}
                        className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                          isSelected
                            ? 'bg-teal-50/70 border-teal-300'
                            : 'bg-slate-50/60 border-slate-200/60 hover:border-slate-300 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`w-6 h-6 rounded-md text-[10px] font-semibold flex items-center justify-center shrink-0 ${
                              isSelected ? 'bg-teal-600 text-white' : 'bg-slate-200/80 text-slate-700'
                            }`}>
                              {initials}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 truncate">{c.company}</div>
                              <div className="text-[10px] text-slate-500 truncate">
                                {c.portals.join(', ')} • Last: {c.lastDateLabel}
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="text-xs font-semibold font-mono tabular-nums text-slate-900">{c.applied}</span>
                            <span className="text-[10px] text-slate-500 ml-1">
                              applied{c.drafts > 0 ? ` • ${c.drafts} draft` : ''}
                            </span>
                          </div>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-200/70 overflow-hidden flex">
                          {c.applied > 0 && (
                            <div
                              className="h-full bg-emerald-500"
                              style={{ width: `${(c.applied / c.total) * widthPct}%` }}
                            />
                          )}
                          {c.drafts > 0 && (
                            <div
                              className="h-full bg-teal-300"
                              style={{ width: `${(c.drafts / c.total) * widthPct}%` }}
                            />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 12-Week Heatmap + Weekday Strip */}
            <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div>
                    <h2 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-teal-600" strokeWidth={2} />
                      <span>12-week activity heatmap</span>
                    </h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {hoveredHeatCell
                        ? `${hoveredHeatCell.label}: ${hoveredHeatCell.count} application${hoveredHeatCell.count === 1 ? '' : 's'}${hoveredHeatCell.companies.length ? ` (${hoveredHeatCell.companies.slice(0, 2).join(', ')})` : ''}`
                        : 'Hover or click a day cell to inspect.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 text-[10px] text-slate-400 shrink-0">
                    <span>Less</span>
                    <span className="w-2.5 h-2.5 rounded-xs bg-slate-100 border border-slate-200" />
                    <span className="w-2.5 h-2.5 rounded-xs bg-teal-200" />
                    <span className="w-2.5 h-2.5 rounded-xs bg-teal-400" />
                    <span className="w-2.5 h-2.5 rounded-xs bg-teal-600" />
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                    <span>More</span>
                  </div>
                </div>

                <div className="flex gap-2">
                  <div className="flex flex-col justify-between text-[9px] font-medium text-slate-400 py-0.5">
                    <span>Mon</span>
                    <span>Wed</span>
                    <span>Fri</span>
                    <span>Sun</span>
                  </div>
                  <div className="grid grid-flow-col grid-rows-7 gap-1 flex-1">
                    {heatmap.map(cell => {
                      const isSelected = selectedDate === cell.dateKey;
                      return (
                        <button
                          key={cell.dateKey}
                          disabled={cell.isFuture}
                          onMouseEnter={() => setHoveredHeatDate(cell.dateKey)}
                          onMouseLeave={() => setHoveredHeatDate(null)}
                          onClick={() => setSelectedDate(prev => (prev === cell.dateKey ? null : cell.dateKey))}
                          title={`${cell.label}: ${cell.count}`}
                          aria-label={`${cell.label}: ${cell.count} applications`}
                          className={`aspect-square rounded-[3px] border transition-transform ${getHeatColor(cell)} ${
                            isSelected ? 'ring-2 ring-slate-900 scale-110 z-10' : 'hover:scale-110'
                          } disabled:pointer-events-none`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Weekday Distribution Strip */}
              <div className="pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-semibold text-slate-700">Activity by weekday</span>
                  <span className="text-[10px] text-slate-400">Selected range</span>
                </div>
                <div className="grid grid-cols-7 gap-2 items-end h-16">
                  {weekdays.map(day => {
                    const heightPct = day.count > 0 ? Math.max(14, Math.round((day.count / maxWeekdayCount) * 100)) : 6;
                    return (
                      <div key={day.label} className="flex flex-col items-center gap-1 h-full justify-end">
                        <div className="w-full flex-1 flex items-end justify-center">
                          <div
                            className={`w-full max-w-[28px] rounded-t transition-all ${
                              day.count > 0 ? 'bg-teal-600/85' : 'bg-slate-100'
                            }`}
                            style={{ height: `${heightPct}%` }}
                            title={`${day.label}: ${day.count}`}
                          />
                        </div>
                        <span className="text-[10px] text-slate-500 font-medium">{day.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Timeline Table */}
          <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-xs font-semibold text-slate-900">Application log</h2>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  Showing {filteredRecords.length} of {analytics.records.length} {analytics.records.length === 1 ? 'record' : 'records'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Filter company, role, date..."
                    className="text-xs pl-8 pr-7 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:outline-none focus:border-teal-500 w-52"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3 h-3" strokeWidth={2} />
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                  <select
                    value={sortBy}
                    onChange={e => setSortBy(e.target.value as any)}
                    className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 font-medium focus:outline-none focus:border-teal-500"
                  >
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                    <option value="company">Company (A-Z)</option>
                    <option value="fields">Most fields</option>
                  </select>
                </div>
              </div>
            </div>

            {filteredRecords.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No records match the current filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-semibold text-slate-600">
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Company</th>
                      <th className="px-4 py-2.5">Role</th>
                      <th className="px-4 py-2.5">Portal</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Fields</th>
                      <th className="px-4 py-2.5 text-right">Link</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRecords.map(r => (
                      <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-2.5 whitespace-nowrap text-slate-600 font-mono text-[11px] tabular-nums">
                          {r.dateLabel}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-900 whitespace-nowrap">
                          <button
                            onClick={() => setSelectedCompany(prev => (prev === r.companyName ? null : r.companyName))}
                            className="hover:text-teal-700 transition-colors"
                          >
                            {r.companyName}
                          </button>
                        </td>
                        <td className="px-4 py-2.5 text-slate-700 max-w-[240px] truncate" title={r.jobTitle}>
                          {r.jobTitle}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <button
                            onClick={() => setSelectedPortal(prev => (prev === r.portalName ? null : r.portalName))}
                            className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-medium text-slate-700 hover:bg-slate-200/70"
                          >
                            {r.portalName}
                          </button>
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          {r.isSubmitted ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" strokeWidth={2} />
                              <span>Submitted</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-teal-50 text-teal-700 border border-teal-200">
                              <Clock className="w-3 h-3 text-teal-600" strokeWidth={1.75} />
                              <span>{r.status.replace(/_/g, ' ')}</span>
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                          {r.fieldsCount}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {r.url ? (
                            <a
                              href={ensureAbsoluteUrl(r.url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center p-1 rounded text-slate-400 hover:text-teal-700 hover:bg-teal-50 transition-colors"
                              title="Open posting"
                            >
                              <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.75} />
                            </a>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
