"use client";

import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { Loader2 } from "lucide-react";

interface DemoFactoryPipelineGraphProps {
  pipelineMode: "idle" | "running" | "completed";
  activeNode: 1 | 2 | 3 | 4 | 5 | null;
  runsCount: number;
  readyRunsCount: number;
  recordedVideosCount?: number;
}

export const DemoFactoryPipelineGraph: React.FC<DemoFactoryPipelineGraphProps> = ({
  pipelineMode,
  activeNode,
  runsCount,
  readyRunsCount,
  recordedVideosCount,
}) => {
  const graphRef = useRef<HTMLDivElement | null>(null);
  const node1Ref = useRef<HTMLDivElement | null>(null);
  const node2Ref = useRef<HTMLDivElement | null>(null);
  const node3Ref = useRef<HTMLDivElement | null>(null);
  const node4Ref = useRef<HTMLDivElement | null>(null);
  const node5Ref = useRef<HTMLDivElement | null>(null);

  const [coords, setCoords] = useState<{
    p1Out: { x: number; y: number };
    p2In: { x: number; y: number };
    p2Out: { x: number; y: number };
    p3In: { x: number; y: number };
    p3Out: { x: number; y: number };
    p4In: { x: number; y: number };
    p4Out: { x: number; y: number };
    p5In: { x: number; y: number };
  }>({
    p1Out: { x: 170, y: 72 },
    p2In: { x: 260, y: 72 },
    p2Out: { x: 425, y: 72 },
    p3In: { x: 515, y: 168 },
    p3Out: { x: 595, y: 204 },
    p4In: { x: 495, y: 272 },
    p4Out: { x: 330, y: 272 },
    p5In: { x: 245, y: 272 },
  });

  const updateCoordinates = useCallback(() => {
    const g = graphRef.current;
    const r1 = node1Ref.current;
    const r2 = node2Ref.current;
    const r3 = node3Ref.current;
    const r4 = node4Ref.current;
    const r5 = node5Ref.current;

    if (!g || !r1 || !r2 || !r3 || !r4 || !r5) {
      return;
    }

    setCoords({
      p1Out: { x: r1.offsetLeft + r1.offsetWidth, y: r1.offsetTop + r1.offsetHeight / 2 },
      p2In: { x: r2.offsetLeft, y: r2.offsetTop + r2.offsetHeight / 2 },
      p2Out: { x: r2.offsetLeft + r2.offsetWidth, y: r2.offsetTop + r2.offsetHeight / 2 },
      p3In: { x: r3.offsetLeft, y: r3.offsetTop + r3.offsetHeight / 2 },
      p3Out: { x: r3.offsetLeft + r3.offsetWidth / 2, y: r3.offsetTop + r3.offsetHeight },
      p4In: { x: r4.offsetLeft + r4.offsetWidth, y: r4.offsetTop + r4.offsetHeight / 2 },
      p4Out: { x: r4.offsetLeft, y: r4.offsetTop + r4.offsetHeight / 2 },
      p5In: { x: r5.offsetLeft + r5.offsetWidth, y: r5.offsetTop + r5.offsetHeight / 2 },
    });
  }, []);

  useLayoutEffect(() => {
    updateCoordinates();
    const rafId = requestAnimationFrame(() => {
      updateCoordinates();
    });
    return () => cancelAnimationFrame(rafId);
  }, [updateCoordinates]);

  useEffect(() => {
    updateCoordinates();
    window.addEventListener("resize", updateCoordinates);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && graphRef.current) {
      ro = new ResizeObserver(() => {
        updateCoordinates();
      });
      ro.observe(graphRef.current);
      if (node1Ref.current) ro.observe(node1Ref.current);
      if (node2Ref.current) ro.observe(node2Ref.current);
      if (node3Ref.current) ro.observe(node3Ref.current);
      if (node4Ref.current) ro.observe(node4Ref.current);
      if (node5Ref.current) ro.observe(node5Ref.current);
    }

    return () => {
      window.removeEventListener("resize", updateCoordinates);
      if (ro) ro.disconnect();
    };
  }, [updateCoordinates]);

  type NodeVisual = "active" | "completed" | "idle";
  const getNodeVisual = (nodeIndex: 1 | 2 | 3 | 4 | 5): NodeVisual => {
    if (pipelineMode === "idle") return "idle";
    if (pipelineMode === "completed") return "completed";
    if (activeNode === nodeIndex) return "active";
    if (activeNode !== null && nodeIndex < activeNode) return "completed";
    return "idle";
  };

  const renderNodeIndicator = (nodeIndex: 1 | 2 | 3 | 4 | 5) => {
    const visual = getNodeVisual(nodeIndex);
    if (visual === "active") {
      return <Loader2 className="w-3.5 h-3.5 text-indigo-500 animate-spin shrink-0" />;
    }
    if (visual === "completed") {
      if (nodeIndex === 5) {
        return <span className="w-2 h-2 rounded-full bg-sky-500 shrink-0 shadow-[0_0_6px_rgba(14,165,233,0.7)]" />;
      }
      return <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 shadow-[0_0_6px_rgba(16,185,129,0.7)]" />;
    }
    return <span className="w-1.5 h-1.5 rounded-full bg-slate-300 dark:bg-zinc-600 shrink-0" />;
  };

  const nodeCardClass = (nodeIndex: 1 | 2 | 3 | 4 | 5) => {
    if (getNodeVisual(nodeIndex) === "active") {
      return "border-indigo-500 dark:border-indigo-400 ring-2 ring-indigo-500/25 shadow-indigo-500/10";
    }
    if (nodeIndex === 5 && pipelineMode === "completed") {
      return "border-zinc-900 dark:border-sky-500/50 ring-2 ring-zinc-900/10 dark:ring-sky-500/40";
    }
    return "border-slate-200/90 dark:border-zinc-800";
  };

  const isCurveActive = (k: number) =>
    pipelineMode === "running" && (activeNode === k || activeNode === k + 1);

  const curveClass = (k: number) => {
    if (pipelineMode === "completed") return "stroke-emerald-500/60 dark:stroke-emerald-400/50";
    if (pipelineMode === "idle") return "stroke-slate-400 dark:stroke-zinc-600";
    return isCurveActive(k)
      ? "stroke-indigo-500 dark:stroke-indigo-400 transition-all duration-300"
      : "stroke-slate-400 dark:stroke-zinc-600";
  };

  const pillClass = (k: number) =>
    `absolute -translate-x-1/2 -translate-y-1/2 z-20 border shadow-2xs text-[9px] font-medium px-2 py-0.5 rounded-full font-mono pointer-events-none whitespace-nowrap ${
      isCurveActive(k)
        ? "border-indigo-500/50 text-indigo-600 dark:text-indigo-300 bg-indigo-50/90 dark:bg-indigo-950/90"
        : "bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300"
    }`;

  const getBezierLeftToRight = (start: { x: number; y: number }, end: { x: number; y: number }) => {
    const dx = Math.max(25, (end.x - start.x) * 0.5);
    return `M ${start.x} ${start.y} C ${start.x + dx} ${start.y}, ${end.x - dx} ${end.y}, ${end.x} ${end.y}`;
  };

  const getBezierDownToLeft = (start: { x: number; y: number }, end: { x: number; y: number }) => {
    const dy = Math.max(30, (end.y - start.y) * 0.6);
    const dx = Math.max(35, (start.x - end.x) * 0.5);
    return `M ${start.x} ${start.y} C ${start.x} ${start.y + dy}, ${end.x + dx} ${end.y}, ${end.x} ${end.y}`;
  };

  const getBezierRightToLeft = (start: { x: number; y: number }, end: { x: number; y: number }) => {
    const dx = Math.max(25, (start.x - end.x) * 0.5);
    return `M ${start.x} ${start.y} C ${start.x - dx} ${start.y}, ${end.x + dx} ${end.y}, ${end.x} ${end.y}`;
  };

  const mid1_2 = {
    x: (coords.p1Out.x + coords.p2In.x) / 2,
    y: (coords.p1Out.y + coords.p2In.y) / 2,
  };

  const mid2_3 = {
    x: (coords.p2Out.x + coords.p3In.x) / 2,
    y: (coords.p2Out.y + coords.p3In.y) / 2,
  };

  const getDownToLeftMidpoint = (start: { x: number; y: number }, end: { x: number; y: number }) => {
    const dy = Math.max(30, (end.y - start.y) * 0.6);
    const dx = Math.max(35, (start.x - end.x) * 0.5);
    const p0 = start;
    const p1 = { x: start.x, y: start.y + dy };
    const p2 = { x: end.x + dx, y: end.y };
    const p3 = end;
    return {
      x: 0.125 * p0.x + 0.375 * p1.x + 0.375 * p2.x + 0.125 * p3.x,
      y: 0.125 * p0.y + 0.375 * p1.y + 0.375 * p2.y + 0.125 * p3.y,
    };
  };
  const mid3_4 = getDownToLeftMidpoint(coords.p3Out, coords.p4In);

  const mid4_5 = {
    x: (coords.p4Out.x + coords.p5In.x) / 2,
    y: (coords.p4Out.y + coords.p5In.y) / 2,
  };

  return (
    <div
      className="col-span-12 lg:col-span-7 relative h-[400px] w-full bg-transparent border-none shadow-none pr-4 select-none overflow-x-auto lg:overflow-visible"
    >
      <div ref={graphRef} className="min-w-[650px] lg:min-w-0 w-full h-full relative">
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-0 overflow-visible">
          <defs>
            <marker
              id="dag-arrow-flush"
              markerWidth="8"
              markerHeight="8"
              refX="7"
              refY="4"
              orient="auto"
            >
              <polygon
                points="0 1, 7 4, 0 7"
                className="fill-slate-400 dark:fill-zinc-500"
              />
            </marker>
          </defs>

          <path
            d={getBezierLeftToRight(coords.p1Out, coords.p2In)}
            fill="none"
            strokeWidth="1.75"
            className={curveClass(1)}
            strokeDasharray={isCurveActive(1) ? "5 4" : undefined}
            markerEnd="url(#dag-arrow-flush)"
          >
            {isCurveActive(1) && (
              <animate attributeName="stroke-dashoffset" from="18" to="0" dur="0.7s" repeatCount="indefinite" />
            )}
          </path>

          <path
            d={getBezierLeftToRight(coords.p2Out, coords.p3In)}
            fill="none"
            strokeWidth="1.75"
            className={curveClass(2)}
            strokeDasharray={isCurveActive(2) ? "5 4" : undefined}
            markerEnd="url(#dag-arrow-flush)"
          >
            {isCurveActive(2) && (
              <animate attributeName="stroke-dashoffset" from="18" to="0" dur="0.7s" repeatCount="indefinite" />
            )}
          </path>

          <path
            d={getBezierDownToLeft(coords.p3Out, coords.p4In)}
            fill="none"
            strokeWidth="1.75"
            className={curveClass(3)}
            strokeDasharray={isCurveActive(3) ? "5 4" : undefined}
            markerEnd="url(#dag-arrow-flush)"
          >
            {isCurveActive(3) && (
              <animate attributeName="stroke-dashoffset" from="18" to="0" dur="0.7s" repeatCount="indefinite" />
            )}
          </path>

          <path
            d={getBezierRightToLeft(coords.p4Out, coords.p5In)}
            fill="none"
            strokeWidth="1.75"
            className={curveClass(4)}
            strokeDasharray={isCurveActive(4) ? "5 4" : undefined}
            markerEnd="url(#dag-arrow-flush)"
          >
            {isCurveActive(4) && (
              <animate attributeName="stroke-dashoffset" from="18" to="0" dur="0.7s" repeatCount="indefinite" />
            )}
          </path>
        </svg>

        <span style={{ left: `${mid1_2.x}px`, top: `${mid1_2.y}px` }} className={pillClass(1)}>
          synthesized
        </span>
        <span style={{ left: `${mid2_3.x}px`, top: `${mid2_3.y}px` }} className={pillClass(2)}>
          compiled
        </span>
        <span style={{ left: `${mid3_4.x}px`, top: `${mid3_4.y}px` }} className={pillClass(3)}>
          verified
        </span>
        <span style={{ left: `${mid4_5.x}px`, top: `${mid4_5.y}px` }} className={pillClass(4)}>
          mp4 ready
        </span>

        {/* Node 1: 1. Clinic Research */}
        <div
          ref={node1Ref}
          className={`absolute left-[0%] top-[36px] z-10 bg-white dark:bg-zinc-900 rounded-2xl border px-3.5 py-2.5 shadow-md shadow-slate-900/5 hover:shadow-lg transition-all w-[155px] xl:w-[165px] ${nodeCardClass(1)}`}
        >
          <div className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center justify-between">
            <span className="truncate">1. Clinic Research</span>
            {renderNodeIndicator(1)}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
            Payload &amp; Schema
          </div>
          <span className="bg-slate-100 dark:bg-zinc-800 text-emerald-700 dark:text-emerald-400 text-[10px] font-mono font-medium px-2 py-0.5 rounded-md mt-1.5 inline-block">
            {runsCount} synthesized
          </span>
          <div className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-white dark:bg-zinc-900 border-2 border-slate-400 dark:border-zinc-500 z-20" />
        </div>

        {/* Node 2: 2. 3x Theme Compiler */}
        <div
          ref={node2Ref}
          className={`absolute left-[41%] top-[36px] z-10 bg-white dark:bg-zinc-900 rounded-2xl border px-3.5 py-2.5 shadow-md shadow-slate-900/5 hover:shadow-lg transition-all w-[155px] xl:w-[165px] ${nodeCardClass(2)}`}
        >
          <div className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center justify-between">
            <span className="truncate">2. 3x Theme Compiler</span>
            {renderNodeIndicator(2)}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
            Modern · Premium · Warm
          </div>
          <span className="bg-slate-100 dark:bg-zinc-800 text-emerald-700 dark:text-emerald-400 text-[10px] font-mono font-medium px-2 py-0.5 rounded-md mt-1.5 inline-block">
            {readyRunsCount * 3} routes
          </span>
          <div className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-white dark:bg-zinc-900 border-2 border-slate-400 dark:border-zinc-500 z-20" />
          <div className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-white dark:bg-zinc-900 border-2 border-slate-400 dark:border-zinc-500 z-20" />
        </div>

        {/* Node 3: 3. HTTP 200 Audit */}
        <div
          ref={node3Ref}
          className={`absolute left-[74%] top-[132px] z-10 bg-white dark:bg-zinc-900 rounded-2xl border px-3.5 py-2.5 shadow-md shadow-slate-900/5 hover:shadow-lg transition-all w-[155px] xl:w-[165px] ${nodeCardClass(3)}`}
        >
          <div className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center justify-between">
            <span className="truncate">3. HTTP 200 Audit</span>
            {renderNodeIndicator(3)}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
            Route Verification
          </div>
          <span className="bg-slate-100 dark:bg-zinc-800 text-emerald-700 dark:text-emerald-400 text-[10px] font-mono font-medium px-2 py-0.5 rounded-md mt-1.5 inline-block">
            {readyRunsCount} 200 OK
          </span>
          <div className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-white dark:bg-zinc-900 border-2 border-slate-400 dark:border-zinc-500 z-20" />
          <div className="absolute left-1/2 -bottom-1.5 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-white dark:bg-zinc-900 border-2 border-slate-400 dark:border-zinc-500 z-20" />
        </div>

        {/* Node 4: 4. Playwright 9:16 */}
        <div
          ref={node4Ref}
          className={`absolute left-[46%] top-[236px] z-10 bg-white dark:bg-zinc-900 rounded-2xl border px-3.5 py-2.5 shadow-md shadow-slate-900/5 hover:shadow-lg transition-all w-[155px] xl:w-[165px] ${nodeCardClass(4)}`}
        >
          <div className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center justify-between">
            <span className="truncate">4. Playwright 9:16</span>
            {renderNodeIndicator(4)}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
            Mobile Walkthrough
          </div>
          <span className="bg-slate-100 dark:bg-zinc-800 text-emerald-700 dark:text-emerald-400 text-[10px] font-mono font-medium px-2 py-0.5 rounded-md mt-1.5 inline-block">
            {recordedVideosCount ?? readyRunsCount} mp4s
          </span>
          <div className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-white dark:bg-zinc-900 border-2 border-slate-400 dark:border-zinc-500 z-20" />
          <div className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-white dark:bg-zinc-900 border-2 border-slate-400 dark:border-zinc-500 z-20" />
        </div>

        {/* Node 5: 5. Outbox Sync */}
        <div
          ref={node5Ref}
          className={`absolute left-[3%] top-[236px] z-10 bg-white dark:bg-zinc-900 rounded-2xl border px-3.5 py-2.5 shadow-md shadow-slate-900/5 hover:shadow-lg transition-all w-[155px] xl:w-[165px] ${nodeCardClass(5)}`}
        >
          <div className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center justify-between">
            <span className="truncate">5. Outbox Sync</span>
            {renderNodeIndicator(5)}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
            Attached to CRM
          </div>
          <span className="bg-slate-100 dark:bg-zinc-800 text-sky-700 dark:text-sky-400 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md mt-1.5 inline-block">
            {readyRunsCount} ready to send
          </span>
          <div className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-white dark:bg-zinc-900 border-2 border-zinc-900 dark:border-sky-400 z-20" />
        </div>
      </div>
    </div>
  );
};
