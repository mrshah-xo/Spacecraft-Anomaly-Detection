"use client";

import { useEffect } from "react";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { BackToTop } from "@/components/layout/back-to-top";
import { Hero } from "@/components/sections/hero";
import { MissionOverview } from "@/components/sections/mission-overview";
import { MethodSection } from "@/components/sections/method-section";
import { ResultsDashboard } from "@/components/sections/results-dashboard";
import { AlertFeed } from "@/components/sections/alert-feed";
import { ChannelExplorer } from "@/components/sections/channel-explorer";
import { NewcomerGuide } from "@/components/sections/newcomer-guide";
import { PartDivider } from "@/components/sections/section-heading";
import { SpacecraftExplorer } from "@/components/3d/spacecraft-explorer";
import { ConsoleWorkspace } from "@/components/console/console-workspace";
import { useMissionStore } from "@/lib/store";

/*
 * ASTRO page map (DESIGN.md section 5): the page is organized into five
 * named parts, each a categorized group of numbered chapters. The order is
 * the order a newcomer needs it: the mission, the data, how detection
 * works, the hands-on tools, then the handbook.
 *
 *   00  hero        mission
 *   PART I   — MISSION
 *   01  #overview   dataset
 *   PART II  — DATA
 *   02  #channels   channel explorer
 *   PART III — DETECTION
 *   03  #method     method
 *   04  #results    results
 *   05  #alerts     alerts
 *   PART IV  — TOOLS
 *   06  #explorer   explorer (3D)
 *   PART V  — HANDBOOK
 *   07  #guide      newcomer guide
 *
 * `#console` swaps all of the above for the dedicated mission console —
 * the operator workspace (status strip, channels, analysis, inspector).
 * The URL hash is the source of truth: it is deep-linkable and the browser
 * Back button exits the console like navigating back from an app view.
 */
export default function Home() {
  const consoleOpen = useMissionStore((s) => s.consoleOpen);

  // Keep the store in step with the URL hash: covers deep links (/ #console),
  // reloads inside the console, and the Back button after exiting.
  useEffect(() => {
    const syncFromHash = () => {
      const open = window.location.hash === "#console";
      if (useMissionStore.getState().consoleOpen !== open) {
        useMissionStore.setState({ consoleOpen: open });
      }
    };
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  if (consoleOpen) {
    // App frame: lock the viewport so the three panes scroll independently.
    // `relative` pins every absolutely-positioned descendant (sr-only labels,
    // etc.) to this frame so its overflow-hidden actually clips them — without
    // it, sr-only spans resolve against the root and stretch the document into
    // a scrollable black void below the console (bug seen in production).
    return (
      <div className="relative flex h-dvh flex-col overflow-hidden bg-background text-foreground">
        <SiteHeader />
        <ConsoleWorkspace />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col">
      <SiteHeader />
      {/* #main: skip-link target (header offers "Skip to content") */}
      <main id="main" className="flex-1">
        <Hero />
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
          <PartDivider part="I" label="Mission" className="mt-12" />
          <MissionOverview />
          <PartDivider part="II" label="Data" className="mt-14" />
          <ChannelExplorer />
          <PartDivider part="III" label="Detection" className="mt-14" />
          <MethodSection />
          <ResultsDashboard />
          <AlertFeed />
          <PartDivider part="IV" label="Tools" className="mt-14" />
          <SpacecraftExplorer />
          <PartDivider part="V" label="Handbook" className="mt-14" />
          <NewcomerGuide />
        </div>
      </main>
      <SiteFooter />
      <BackToTop />
    </div>
  );
}
