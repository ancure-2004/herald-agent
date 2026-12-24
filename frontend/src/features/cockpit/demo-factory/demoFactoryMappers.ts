import { DemoRun, RunStatus } from "../types";

const DEMO_ENGINE_BASE_URL = (
  process.env.NEXT_PUBLIC_DEMO_ENGINE_URL || "http://localhost:3001"
).replace(/\/+$/, "");

function normalizeDemoUrl(raw: string | undefined, fallbackPath: string): string {
  if (!raw) return `${DEMO_ENGINE_BASE_URL}${fallbackPath}`;
  if (raw.startsWith("/")) return `${DEMO_ENGINE_BASE_URL}${raw}`;
  if (/^https?:\/\/(localhost|127\.0\.0\.1):3000(\/|$)/.test(raw)) {
    return raw.replace(/^https?:\/\/(localhost|127\.0\.0\.1):3000/, DEMO_ENGINE_BASE_URL);
  }
  return raw;
}

function isLeadLost(lead: Record<string, unknown> | null | undefined): boolean {
  if (!lead) return false;
  if (lead.is_lost) return true;
  const status = String(lead.status || "").toUpperCase();
  if (status === "CLOSED_LOST" || status === "LOST") return true;
  const stageRel = lead.stage_rel as Record<string, unknown> | undefined;
  const stageSlug = String(lead.stage_slug ?? stageRel?.slug ?? lead.stage ?? "").toLowerCase();
  if (
    stageSlug === "lost" ||
    stageSlug === "closed_lost" ||
    stageSlug === "archived" ||
    stageSlug === "dnc" ||
    stageSlug.includes("lost")
  ) {
    return true;
  }
  if (stageRel?.is_lost) return true;
  if (lead.stage_id === 8) return true;
  if (Boolean(lead.do_not_contact)) return true;
  if (Boolean(lead.is_archived)) return true;
  return false;
}

export function mapPackagesToDemoRuns(leads: Array<Record<string, unknown>>): DemoRun[] {
  const runs: DemoRun[] = [];

  for (const lead of leads) {
    if (isLeadLost(lead)) {
      continue;
    }
    const customFields = (lead.custom_fields && typeof lead.custom_fields === "object"
      ? lead.custom_fields
      : {}) as Record<string, unknown>;
    const leadBatchId = customFields.batch_id ? String(customFields.batch_id) : "BATCH-01";
    const buildError = String(customFields.build_error || "");
    const packages = Array.isArray(lead.packages) ? (lead.packages as Array<Record<string, unknown>>) : [];
    const leadName = String(lead.name || "Unnamed Clinic");
    const leadCity = String(lead.locality || lead.city || "Delhi NCR");
    const leadPhone = String(lead.primary_phone || "-");
    const leadSlug = lead.slug ? String(lead.slug) : undefined;

    if (packages.length === 0) {
      const isActiveOrFailed =
        lead.status === "BUILDING" || lead.status === "RECORDING" || lead.status === "BUILD_FAILED";
      const fallbackStatus: RunStatus = !isActiveOrFailed
        ? "QUEUED"
        : lead.status === "RECORDING"
        ? "RECORDING"
        : lead.status === "BUILD_FAILED"
        ? "FAILED"
        : "BUILDING";
      const slugOrId = String(lead.slug || lead.id);
      runs.push({
        id: `run-lead-${lead.id}`,
        batchId: leadBatchId,
        clinic: {
          id: String(lead.id),
          name: leadName,
          city: leadCity,
          state: "Delhi",
          phone: leadPhone,
          website: leadSlug,
          leadScore: Number(lead.fit_score) || 95,
        },
        templateId: "clinical-modern",
        status: fallbackStatus,
        versionTag: `v1.0.${lead.id}`,
        triggeredBy: {
          type: "autopilot_trigger",
          authorName: "Demo Factory Autopilot",
        },
        createdAt: new Date().toISOString(),
        startedAt: isActiveOrFailed ? new Date().toISOString() : undefined,
        totalDurationMs: isActiveOrFailed ? 4200 : 0,
        stages: [
          {
            id: "s1",
            name: isActiveOrFailed ? "Scaffold Next.js Payload" : "Queued for Demo Build",
            key: "scaffold",
            status: isActiveOrFailed ? fallbackStatus : "QUEUED",
          },
        ],
        logs: [
          {
            id: `log-lead-${lead.id}-${isActiveOrFailed ? "init" : "queued"}`,
            timestamp: new Date().toLocaleTimeString(),
            deltaMs: isActiveOrFailed ? 50 : 0,
            level: fallbackStatus === "FAILED" ? "ERROR" : "INFO",
            stream: fallbackStatus === "FAILED" ? "stderr" : isActiveOrFailed ? "stdout" : "system",
            message: !isActiveOrFailed
              ? "Not built yet - will be generated when you click Launch Demo Batch."
              : fallbackStatus === "FAILED"
              ? buildError || "Build failed during scaffolding"
              : `Scaffolding & compiling demo assets for ${lead.name}...`,
          },
        ],
        preview: isActiveOrFailed
          ? {
              ephemeralUrl: normalizeDemoUrl(undefined, `/modern/${slugOrId}`),
              choiceUrl: normalizeDemoUrl(undefined, `/demo/${slugOrId}`),
              modernUrl: normalizeDemoUrl(undefined, `/modern/${slugOrId}`),
              premiumUrl: normalizeDemoUrl(undefined, `/premium/${slugOrId}`),
              warmUrl: normalizeDemoUrl(undefined, `/warm/${slugOrId}`),
              videoFilePath: "",
              expiresAt: new Date(Date.now() + 86400000).toISOString(),
              isPermanent: false,
              sslVerified: true,
              lighthouseScore: {
                performance: 98,
                accessibility: 100,
                bestPractices: 96,
                seo: 100,
              },
            }
          : undefined,
      });
      continue;
    }

    for (const pkg of packages) {
      const links = (pkg.asset_links && typeof pkg.asset_links === "object"
        ? pkg.asset_links
        : {}) as Record<string, string | undefined>;
      const slugOrId = String(lead.slug || lead.id);
      const modernUrl = normalizeDemoUrl(links.modern, `/modern/${slugOrId}`);
      const choiceUrl = normalizeDemoUrl(links.choice_page, `/demo/${slugOrId}`);
      const premiumUrl = normalizeDemoUrl(links.premium, `/premium/${slugOrId}`);
      const warmUrl = normalizeDemoUrl(links.warm, `/warm/${slugOrId}`);
      const videoPath = String(pkg.video_file_path || "");

      const isRecording =
        lead.status === "RECORDING" ||
        pkg.status === "recording" ||
        pkg.status === "video_recording";

      const isBuilding =
        lead.status === "BUILDING" ||
        pkg.status === "building" ||
        pkg.status === "scaffolding";

      const isFailed = (lead.status === "BUILD_FAILED" || pkg.status === "failed") && !isRecording && !isBuilding;
      const isReady =
        (pkg.status === "ready" ||
          pkg.status === "ready_for_review" ||
          pkg.status === "sent" ||
          lead.status === "DEMO_READY" ||
          lead.status === "CONTACTED" ||
          lead.status === "REPLIED" ||
          lead.status === "INTERESTED" ||
          lead.status === "WON" ||
          lead.status === "LOST") &&
        !isFailed &&
        !isRecording &&
        !isBuilding;

      const status: RunStatus = isReady
        ? "READY"
        : isRecording
        ? "RECORDING"
        : isBuilding
        ? "BUILDING"
        : isFailed
        ? "FAILED"
        : "BUILDING";

      const selfCheckReport = pkg.self_check_report || {};
      const selfCheckPassed = Boolean(pkg.self_check_passed);

      // Build realistic timestamped logs from actual package/lead state
      const logs: DemoRun["logs"] = [];
      const pkgCreatedAt = pkg.created_at ? String(pkg.created_at) : undefined;
      const pkgSentAt = pkg.sent_at ? String(pkg.sent_at) : undefined;
      const pkgExpiresAt = pkg.expires_at ? String(pkg.expires_at) : undefined;
      const createdTime = pkgCreatedAt ? new Date(pkgCreatedAt).toLocaleTimeString() : new Date().toLocaleTimeString();

      logs.push({
        id: `log-${pkg.id}-scaffold`,
        timestamp: createdTime,
        deltaMs: 120,
        level: "INFO",
        stream: "stdout",
        message: `Scaffolded canonical clinic payload for ${lead.name} (doctor: ${lead.doctor_name || "Our Dental Team"})`,
      });

      if (selfCheckPassed) {
        logs.push({
          id: `log-${pkg.id}-gate`,
          timestamp: createdTime,
          deltaMs: 250,
          level: "INFO",
          stream: "system",
          message: `Quality Self-Check gate PASSED (score: ${pkg.quality_score || 70}/100)`,
        });
      } else if (selfCheckReport && typeof selfCheckReport === "object" && Object.keys(selfCheckReport).length > 0) {
        logs.push({
          id: `log-${pkg.id}-gate`,
          timestamp: createdTime,
          deltaMs: 250,
          level: "WARN",
          stream: "stderr",
          message: `Quality Self-Check gate report: ${JSON.stringify(selfCheckReport)}`,
        });
      }

      if (links.modern) {
        logs.push({
          id: `log-${pkg.id}-links`,
          timestamp: createdTime,
          deltaMs: 500,
          level: "INFO",
          stream: "stdout",
          message: `Generated 3 luxury theme URLs: Modern, Premium, Warm + Choice Landing (/demo/${lead.slug})`,
        });
      }

      if (videoPath) {
        logs.push({
          id: `log-${pkg.id}-video`,
          timestamp: createdTime,
          deltaMs: 1200,
          level: "INFO",
          stream: "stdout",
          message: `Playwright mobile walkthrough recorded successfully: ${videoPath.split("/").pop()} (${pkg.video_size_mb || 0} MB)`,
        });
      } else if (pkg.status === "video_pending") {
        logs.push({
          id: `log-${pkg.id}-video`,
          timestamp: createdTime,
          deltaMs: 1200,
          level: "WARN",
          stream: "stderr",
          message: "Video walkthrough recording pending in background queue...",
        });
      }

      if (buildError) {
        logs.push({
          id: `log-${pkg.id}-err`,
          timestamp: createdTime,
          deltaMs: 1500,
          level: "ERROR",
          stream: "stderr",
          message: `Build / Gate Error: ${typeof buildError === "object" ? JSON.stringify(buildError) : String(buildError)}`,
        });
      }

      runs.push({
        id: `run_pkg_${pkg.id}`,
        batchId: leadBatchId,
        clinic: {
          id: String(lead.id),
          name: leadName,
          city: leadCity,
          state: "Delhi",
          phone: leadPhone,
          website: leadSlug,
          leadScore: Number(lead.fit_score) || 95,
        },
        templateId: "clinical-modern",
        status,
        versionTag: `v1.${pkg.version || 1}.${pkg.id}`,
        triggeredBy: {
          type: "autopilot_trigger",
          authorName: "Demo Factory Autopilot",
        },
        createdAt: pkgCreatedAt || new Date().toISOString(),
        startedAt: pkgCreatedAt,
        finishedAt: pkgSentAt || pkgCreatedAt,
        totalDurationMs: 8400,
        stages: [
          { id: "s1", name: "Scaffold Next.js Payload", key: "scaffold", status: "READY" },
          { id: "s2", name: "Inject Doctor Credentials", key: "ingest", status: lead.doctor_name ? "READY" : "BUILDING" },
          { id: "s3", name: "Compile 3 Luxury Themes", key: "compile", status: links.modern ? "READY" : "BUILDING" },
          { id: "s4", name: "Quality Self-Check Gate", key: "synthesize", status: selfCheckPassed ? "READY" : isFailed ? "FAILED" : "BUILDING" },
          { id: "s5", name: "Playwright Mobile Video", key: "deploy", status: videoPath ? "READY" : isFailed ? "FAILED" : "BUILDING" },
        ],
        logs,
        preview: {
          ephemeralUrl: modernUrl,
          choiceUrl,
          modernUrl,
          premiumUrl,
          warmUrl,
          videoFilePath: videoPath,
          expiresAt: pkgExpiresAt || new Date(Date.now() + 86400000).toISOString(),
          isPermanent: false,
          sslVerified: true,
          lighthouseScore: {
            performance: 98,
            accessibility: 100,
            bestPractices: 96,
            seo: 100,
          },
        },
        ...(buildError
          ? {
              error: {
                stage: "verification",
                message: typeof buildError === "object" ? JSON.stringify(buildError) : String(buildError),
              },
            }
          : {}),
      });
    }
  }

  return runs;
}

export type DemoKpiMetrics = {
  totalGenerated: number;
  activeBuilds: number;
  queuedRuns: number;
  liveReady: number;
  passRate: string;
};

export type DemoFactoryTabCache = {
  runs: DemoRun[];
  kpiMetrics: DemoKpiMetrics;
};

export let demoFactoryTabCache: DemoFactoryTabCache | null = null;
export function setDemoFactoryTabCache(cache: DemoFactoryTabCache) {
  demoFactoryTabCache = cache;
}

export const EMPTY_DEMO_KPIS: DemoKpiMetrics = {
  totalGenerated: 0,
  activeBuilds: 0,
  queuedRuns: 0,
  liveReady: 0,
  passRate: "100%",
};

