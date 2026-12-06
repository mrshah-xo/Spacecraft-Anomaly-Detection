"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Component,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AlertTriangle,
  MousePointer2,
  RotateCcw,
  Satellite,
  Scan,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useProgress } from "@react-three/drei";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SectionHeading } from "@/components/sections/section-heading";
import type { RoverMetrics, ViewportHandle } from "./rover-viewport";

const RoverViewport = dynamic(
  () => import("./rover-viewport").then((m) => m.RoverViewport),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          Loading 3D module&hellip;
        </p>
      </div>
    ),
  },
);

type Mission = "MSL" | "SMAP";

interface RegistryResponse {
  note: string;
  meta: { lastReviewedAt: string; evidenceBasis: string };
  mappings: unknown[];
  counts: { verified: number; unverified: number; total: number };
}

function useWebglAvailable(): boolean | null {
  const [available, setAvailable] = useState<boolean | null>(null);
  useEffect(() => {
    // Probe one frame after mount so the result is a client-only fact; the
    // rAF callback keeps setState out of the effect body (react-hooks rule).
    let raf = 0;
    const probe = () => {
      try {
        const canvas = document.createElement("canvas");
        const gl =
          canvas.getContext("webgl2") ||
          canvas.getContext("webgl") ||
          canvas.getContext("experimental-webgl");
        setAvailable(Boolean(gl));
      } catch {
        setAvailable(false);
      }
    };
    raf = requestAnimationFrame(probe);
    return () => cancelAnimationFrame(raf);
  }, []);
  return available;
}

function useRegistry() {
  const [registry, setRegistry] = useState<RegistryResponse | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch("/api/mappings")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: RegistryResponse) => {
        if (alive) setRegistry(data);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);
  return { registry, failed };
}

class SceneBoundary extends Component<
  { children: ReactNode; onError: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error: unknown) {
    console.error("[explorer] 3D scene failed:", error);
    this.props.onError();
  }
  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

/** Simplified, clearly-labeled schematic used when WebGL or the model fails. */
function SchematicFallback({ reason }: { reason: string }) {
  return (
    <div
      className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center"
      role="img"
      aria-label={`Schematic placeholder of the rover. ${reason}`}
    >
      <svg width="240" height="130" viewBox="0 0 240 130" fill="none" aria-hidden>
        <rect x="70" y="58" width="96" height="26" rx="3" stroke="#9f9f9f" strokeWidth="1.5" />
        <line x1="150" y1="58" x2="164" y2="30" stroke="#9f9f9f" strokeWidth="1.5" />
        <rect x="158" y="20" width="22" height="12" rx="2" stroke="#9f9f9f" strokeWidth="1.5" />
        <circle cx="88" cy="94" r="12" stroke="#9f9f9f" strokeWidth="1.5" />
        <circle cx="118" cy="94" r="12" stroke="#9f9f9f" strokeWidth="1.5" />
        <circle cx="148" cy="94" r="12" stroke="#9f9f9f" strokeWidth="1.5" />
        <line x1="70" y1="71" x2="46" y2="88" stroke="#9f9f9f" strokeWidth="1.5" />
        <line x1="166" y1="66" x2="196" y2="66" stroke="#6c7a89" strokeWidth="1.5" strokeDasharray="3 3" />
      </svg>
      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
        Schematic placeholder — not the 3D model
      </p>
      <p className="max-w-sm text-sm text-muted-foreground">{reason}</p>
    </div>
  );
}

function LoadingOverlay({ progress }: { progress: number }) {
  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-card">
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
        Loading Curiosity model
      </p>
      <div className="h-1 w-44 overflow-hidden rounded-sm bg-muted" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100} aria-label="Model download progress">
        <div
          className="h-full bg-foreground transition-[width] duration-200"
          style={{ width: `${Math.max(4, Math.round(progress))}%` }}
        />
      </div>
      <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
        {Math.round(progress)}%
      </p>
    </div>
  );
}

function MissionNotice() {
  return (
    <div className="flex h-full flex-col items-start justify-center gap-3 px-6 sm:px-10">
      <span className="flex h-10 w-10 items-center justify-center rounded-md border border-border bg-muted">
        <Satellite className="h-5 w-5 text-muted-foreground" aria-hidden />
      </span>
      <h3 className="font-display text-base font-semibold">SMAP is a satellite mission</h3>
      <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
        No SMAP 3D model is bundled in this demo, and showing the Curiosity
        rover here would misrepresent the mission identity. SMAP telemetry
        (54 channels) stays fully investigable as data in the views below.
      </p>
      <div className="mt-1 flex gap-2">
        <Button asChild variant="outline" size="sm" className="h-9 font-mono text-[11px] uppercase tracking-wider">
          <Link href="#channels">Open channels</Link>
        </Button>
        <Button asChild variant="outline" size="sm" className="h-9 font-mono text-[11px] uppercase tracking-wider">
          <Link href="#alerts">Open alerts</Link>
        </Button>
      </div>
    </div>
  );
}

/**
 * True once the section has approached the viewport (600px margin, latched).
 * The WebGL scene mounts only then — an off-screen canvas initialized at page
 * load pins a software rasterizer at 100% CPU for every visitor.
 */
function useNearViewport(ref: React.RefObject<HTMLElement | null>): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      // No observer support: activate via rAF so setState stays out of the
      // effect body (same pattern as the WebGL probe below).
      const raf = requestAnimationFrame(() => setNear(true));
      return () => cancelAnimationFrame(raf);
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return near;
}

export function SpacecraftExplorer() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const nearViewport = useNearViewport(sectionRef);
  const [mission, setMission] = useState<Mission>("MSL");
  const [metrics, setMetrics] = useState<RoverMetrics | null>(null);
  const [handle, setHandle] = useState<ViewportHandle | null>(null);
  const [hoverMesh, setHoverMesh] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const webgl = useWebglAvailable();
  const { registry, failed: registryFailed } = useRegistry();
  const { active: loadingActive, progress } = useProgress();

  const showViewport = mission === "MSL" && webgl === true && !loadFailed;
  const showLoading = showViewport && loadingActive && progress < 100;

  const onMetrics = useMemo(() => (m: RoverMetrics) => setMetrics(m), []);
  const onHandle = useMemo(() => (h: ViewportHandle) => setHandle(h), []);
  const onHoverMesh = useMemo(
    () => (name: string | null) => setHoverMesh(name),
    [],
  );

  return (
    <section id="explorer" ref={sectionRef} className="scroll-mt-16 py-16 sm:py-20" aria-labelledby="explorer-title">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading
          id="explorer-title"
          index="06"
          kicker="Explorer"
          title="Inspect the rover in context"
          className="mb-8"
          description="The 3D model is an explanatory instrument for MSL channels, not a live spacecraft feed and not a diagnostic tool. Channels in this dataset are anonymized, so no physical part is ever highlighted: the explorer shows the rover in context while investigation stays at channel level."
        />

        {/* Mission selector */}
        <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Mission selector">
          <Button
            variant={mission === "MSL" ? "default" : "outline"}
            size="sm"
            className="h-9 min-w-11 font-mono text-[11px] uppercase tracking-wider"
            aria-pressed={mission === "MSL"}
            onClick={() => setMission("MSL")}
          >
            MSL · Curiosity rover
          </Button>
          <Button
            variant={mission === "SMAP" ? "default" : "outline"}
            size="sm"
            className="h-9 min-w-11 font-mono text-[11px] uppercase tracking-wider"
            aria-pressed={mission === "SMAP"}
            onClick={() => setMission("SMAP")}
          >
            SMAP · Satellite
          </Button>
          <span className="ml-1 hidden font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground md:inline">
            Historical replay — not a live connection
          </span>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          {/* Viewport card */}
          <Card className="overflow-hidden">
            <div className="relative h-[380px] sm:h-[480px] lg:h-[540px]">
              {mission === "SMAP" ? (
                <MissionNotice />
              ) : webgl === false ? (
                <SchematicFallback reason="WebGL is unavailable in this browser, so the interactive model cannot be displayed." />
              ) : loadFailed ? (
                <SchematicFallback reason="The 3D model failed to load. The rover data itself is unaffected; retry may restore the interactive view." />
              ) : !nearViewport ? (
                <p className="flex h-full items-center justify-center px-6 text-center font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
                  3D module on standby &mdash; scroll to activate
                </p>
              ) : (
                <SceneBoundary onError={() => setLoadFailed(true)} key={attempt}>
                  <RoverViewport
                    metrics={metrics}
                    onMetrics={onMetrics}
                    onHandle={onHandle}
                    onHoverMesh={onHoverMesh}
                  />
                </SceneBoundary>
              )}

              {showLoading ? <LoadingOverlay progress={progress} /> : null}

              {/* Camera controls */}
              {showViewport ? (
                <div className="absolute right-3 top-3 z-20 flex flex-col gap-1.5">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-11 w-11 bg-card"
                    aria-label="Zoom in"
                    onClick={() => handle?.zoomIn()}
                  >
                    <ZoomIn className="h-4 w-4" aria-hidden />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-11 w-11 bg-card"
                    aria-label="Zoom out"
                    onClick={() => handle?.zoomOut()}
                  >
                    <ZoomOut className="h-4 w-4" aria-hidden />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-11 w-11 bg-card"
                    aria-label="Reset camera"
                    onClick={() => handle?.reset()}
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden />
                  </Button>
                </div>
              ) : null}

              {/* Hover readout: mesh names only, never a component claim.
                  Solid background bar; no glass or blur in the chrome. */}
              {showViewport ? (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20">
                  <p className="border-t border-border bg-background px-4 py-2 font-mono text-[10px] tabular-nums text-muted-foreground">
                    {hoverMesh ? (
                      <span className="block truncate">
                        <span className="text-foreground">MESH</span> {hoverMesh}
                        {" — model geometry name; not a verified component mapping"}
                      </span>
                    ) : (
                      <span className="block truncate">
                        Drag to rotate · wheel/pinch to zoom · buttons operate the camera
                      </span>
                    )}
                  </p>
                </div>
              ) : null}
            </div>

            <div className="border-t border-border px-4 py-2.5">
              <p className="font-mono text-[10px] leading-relaxed text-muted-foreground">
                Curiosity Rover (MSL) · NASA/JPL-Caltech · NASA 3D Resources —
                free and without copyright. Optimized GLB; attribution in
                assets/3d/ATTRIBUTION.md.
              </p>
            </div>
          </Card>

          {/* Right rail */}
          <div className="flex flex-col gap-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 font-display text-sm font-semibold">
                  <Scan className="h-4 w-4 text-muted-foreground" aria-hidden />
                  Component mapping status
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    <AlertTriangle className="h-3 w-3" aria-hidden />
                    Not verified
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    {registry ? `${registry.counts.verified} verified / ${registry.counts.total} entries` : registryFailed ? "registry unavailable" : "loading registry…"}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {registry?.note ??
                    "The channel-to-component registry is fetched from /api/mappings. Until a verified mapping with evidence exists, no part of the model is highlighted."}
                </p>
                {registry ? (
                  <dl className="space-y-1.5 border-t border-border pt-2.5 font-mono text-[10px] leading-relaxed text-muted-foreground">
                    <div className="flex gap-2">
                      <dt className="shrink-0 uppercase tracking-wider">Basis</dt>
                      <dd className="min-w-0">{registry.meta.evidenceBasis}</dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="shrink-0 uppercase tracking-wider">Reviewed</dt>
                      <dd className="tabular-nums">{registry.meta.lastReviewedAt}</dd>
                    </div>
                  </dl>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 font-display text-sm font-semibold">
                  <MousePointer2 className="h-4 w-4 text-muted-foreground" aria-hidden />
                  How to operate
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                  <li>Drag horizontally to rotate; vertical page scrolling stays free on touch screens.</li>
                  <li>Zoom with the wheel, pinch, or the zoom buttons; reset restores the framed view.</li>
                  <li>Hovering a mesh shows its internal geometry name only. Names are not component identities, and nothing glows without a verified mapping.</li>
                  <li>Model does not load or WebGL is missing? A labeled schematic takes its place; channel data is unaffected.</li>
                </ul>
                <div className="mt-3 flex items-center gap-2 border-t border-border pt-3 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  <VolumeX className="h-3.5 w-3.5" aria-hidden />
                  <span>Alert sound off · visual-only alerts complete</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </section>
  );
}
