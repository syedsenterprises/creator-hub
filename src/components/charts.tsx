"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

function useWidth<T extends HTMLElement>(initial = 720) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setWidth(Math.max(240, element.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

export interface ChartSeries {
  id: string;
  label: string;
  color: string;
  values: number[];
}

function smoothPath(points: { x: number; y: number }[]) {
  if (!points.length) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    const midX = (previous.x + current.x) / 2;
    path += ` C ${midX} ${previous.y}, ${midX} ${current.y}, ${current.x} ${current.y}`;
  }
  return path;
}

export function LineChart({
  series,
  labels,
  height = 240,
  valueFormat = (value) => value.toLocaleString(),
  xFormat = (label) => label,
  showLegend = true,
  area = true,
  className,
}: {
  series: ChartSeries[];
  labels: string[];
  height?: number;
  valueFormat?: (value: number) => string;
  xFormat?: (label: string) => string;
  showLegend?: boolean;
  area?: boolean;
  className?: string;
}) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const gradientId = useId().replace(/:/g, "");
  const padding = { top: 14, right: 12, bottom: 26, left: 46 };
  const plotWidth = Math.max(10, width - padding.left - padding.right);
  const plotHeight = Math.max(10, height - padding.top - padding.bottom);
  const count = Math.max(...series.map((item) => item.values.length), 0);
  const max = Math.max(1, ...series.flatMap((item) => item.values));
  const roundedMax = useMemo(() => {
    const magnitude = Math.pow(10, Math.max(0, Math.floor(Math.log10(max)) - 1));
    return Math.ceil(max / magnitude) * magnitude;
  }, [max]);

  const xFor = (index: number) =>
    padding.left + (count <= 1 ? plotWidth / 2 : (index / (count - 1)) * plotWidth);
  const yFor = (value: number) => padding.top + plotHeight - (value / roundedMax) * plotHeight;

  const ticks = [0, 1, 2, 3].map((index) => (roundedMax / 3) * index);
  const labelIndexes = Array.from(
    new Set(
      [0, Math.round((count - 1) * 0.25), Math.round((count - 1) * 0.5), Math.round((count - 1) * 0.75), count - 1].filter(
        (index) => index >= 0 && index < count,
      ),
    ),
  );

  return (
    <div className={cn("w-full", className)} ref={ref}>
      {showLegend && series.length > 1 ? (
        <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {series.map((item) => (
            <span key={item.id} className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
              <span className="h-2 w-2 rounded-full" style={{ background: item.color }} />
              {item.label}
            </span>
          ))}
        </div>
      ) : null}
      <div className="relative" style={{ height }}>
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`Chart with ${series.length} series`}
          className="overflow-visible"
          onPointerMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            const relative = event.clientX - rect.left - padding.left;
            const index = Math.round((relative / plotWidth) * Math.max(count - 1, 1));
            setHover(Math.max(0, Math.min(count - 1, index)));
          }}
          onPointerLeave={() => setHover(null)}
        >
          <defs>
            {series.map((item, index) => (
              <linearGradient key={item.id} id={`${gradientId}-${index}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={item.color} stopOpacity={0.16} />
                <stop offset="100%" stopColor={item.color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          {ticks.map((tick, index) => {
            const y = yFor(tick);
            return (
              <g key={index}>
                <line x1={padding.left} x2={width - padding.right} y1={y} y2={y} stroke="#EDF0F4" strokeWidth={1} />
                <text x={padding.left - 8} y={y + 3.5} textAnchor="end" fontSize={10} fill="#94A3B8">
                  {valueFormat(tick)}
                </text>
              </g>
            );
          })}
          {series.map((item, seriesIndex) => {
            const points = item.values.map((value, index) => ({ x: xFor(index), y: yFor(value) }));
            const line = smoothPath(points);
            const areaPath = points.length
              ? `${line} L ${xFor(points.length - 1)} ${padding.top + plotHeight} L ${xFor(0)} ${padding.top + plotHeight} Z`
              : "";
            return (
              <g key={item.id}>
                {area && series.length <= 2 ? (
                  <path d={areaPath} fill={`url(#${gradientId}-${seriesIndex})`} />
                ) : null}
                <path
                  d={line}
                  fill="none"
                  stroke={item.color}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {count === 1 ? <circle cx={xFor(0)} cy={yFor(item.values[0] ?? 0)} r={3} fill={item.color} /> : null}
              </g>
            );
          })}
          {hover !== null ? (
            <g>
              <line
                x1={xFor(hover)}
                x2={xFor(hover)}
                y1={padding.top}
                y2={padding.top + plotHeight}
                stroke="#CBD5E1"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              {series.map((item) => (
                <circle
                  key={item.id}
                  cx={xFor(hover)}
                  cy={yFor(item.values[hover] ?? 0)}
                  r={3.5}
                  fill="#FFFFFF"
                  stroke={item.color}
                  strokeWidth={2}
                />
              ))}
            </g>
          ) : null}
          {labelIndexes.map((index) => (
            <text
              key={index}
              x={xFor(index)}
              y={height - 6}
              textAnchor={index === 0 ? "start" : index === count - 1 ? "end" : "middle"}
              fontSize={10}
              fill="#94A3B8"
            >
              {xFormat(labels[index] ?? "")}
            </text>
          ))}
        </svg>
        {hover !== null ? (
          <div
            className="pointer-events-none absolute z-10 min-w-[120px] -translate-x-1/2 rounded-lg border border-line bg-white/95 px-2.5 py-2 text-[11px] shadow-pop backdrop-blur"
            style={{
              left: Math.max(64, Math.min(width - 64, xFor(hover))),
              top: 0,
            }}
          >
            <p className="font-medium text-slate-500">{labels[hover] ? xFormat(labels[hover]) : ""}</p>
            {series.map((item) => (
              <p key={item.id} className="mt-1 flex items-center justify-between gap-3 whitespace-nowrap text-slate-700">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: item.color }} />
                  {item.label}
                </span>
                <span className="num font-semibold text-ink">{valueFormat(item.values[hover] ?? 0)}</span>
              </p>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function Sparkline({
  values,
  color = "#4F46E5",
  width = 84,
  height = 28,
  className,
}: {
  values: number[];
  color?: string;
  width?: number;
  height?: number;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  const max = Math.max(1, ...values);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const points = values.map((value, index) => ({
    x: values.length <= 1 ? width / 2 : (index / (values.length - 1)) * width,
    y: height - 2 - ((value - min) / span) * (height - 4),
  }));
  const line = smoothPath(points);
  const areaPath = points.length
    ? `${line} L ${width} ${height} L 0 ${height} Z`
    : "";
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={className} aria-hidden>
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.18} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#spark-${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      {points.length ? <circle cx={points[points.length - 1].x} cy={points[points.length - 1].y} r={2} fill={color} /> : null}
    </svg>
  );
}

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

export function Donut({
  segments,
  size = 164,
  thickness = 16,
  centerLabel,
  centerSub,
}: {
  segments: DonutSegment[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerSub?: string;
}) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Revenue mix donut chart">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#F1F5F9" strokeWidth={thickness} />
        {total > 0
          ? segments.map((segment) => {
              const length = (segment.value / total) * circumference;
              const dash = Math.max(0, length - 2);
              const element = (
                <circle
                  key={segment.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={segment.color}
                  strokeWidth={thickness}
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={-offset}
                  strokeLinecap="round"
                  transform={`rotate(-90 ${size / 2} ${size / 2})`}
                />
              );
              offset += length;
              return element;
            })
          : null}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-lg font-semibold tracking-[-0.02em] text-ink num">{centerLabel}</span>
        {centerSub ? <span className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.08em] text-muted">{centerSub}</span> : null}
      </div>
    </div>
  );
}

export function BarList({
  rows,
  valueFormat = (value) => value.toLocaleString(),
  className,
}: {
  rows: { label: string; value: number; color?: string; meta?: string }[];
  valueFormat?: (value: number) => string;
  className?: string;
}) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <div className={cn("space-y-3", className)}>
      {rows.map((row) => (
        <div key={row.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <span className="truncate text-xs font-medium text-slate-700">{row.label}</span>
            <span className="shrink-0 text-xs font-semibold text-ink num">{valueFormat(row.value)}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${Math.max(2, (row.value / max) * 100)}%`, background: row.color ?? "#4F46E5" }}
            />
          </div>
          {row.meta ? <p className="mt-0.5 text-[10px] text-muted">{row.meta}</p> : null}
        </div>
      ))}
    </div>
  );
}
