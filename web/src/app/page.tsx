"use client";

import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { Hero } from "@/components/sections/hero";
import { MissionOverview } from "@/components/sections/mission-overview";
import { MethodSection } from "@/components/sections/method-section";
import { ResultsDashboard } from "@/components/sections/results-dashboard";
import { AlertFeed } from "@/components/sections/alert-feed";
import { ChannelExplorer } from "@/components/sections/channel-explorer";
import { NewcomerGuide } from "@/components/sections/newcomer-guide";
import { ReadmeGenerator } from "@/components/sections/readme-generator";
import { DesignDirections } from "@/components/sections/design-directions";
import { SpacecraftExplorer } from "@/components/3d/spacecraft-explorer";

/*
 * Armstrong page map (DESIGN.md section 5): the page reads as a numbered
 * drawing sheet. Each section is one chapter with an index, in the order a
 * newcomer needs it: what the data is, how detection works, what the scores
 * say, then the live tools, then the handbook and appendices.
 *
 *   00  hero        mission
 *   01  #overview   dataset
 *   02  #method     method
 *   03  #results    results
 *   04  #alerts     alerts
 *   05  #channels   channels
 *   06  #explorer   explorer (3D)
 *   07  #guide      guide
 *   08  #readme     handoff (appendix)
 *   09  #design     colophon (appendix)
 */
export default function Home() {
  return (
    <div className="relative flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">
        <Hero />
        <MissionOverview />
        <MethodSection />
        <ResultsDashboard />
        <AlertFeed />
        <ChannelExplorer />
        <SpacecraftExplorer />
        <NewcomerGuide />
        <ReadmeGenerator />
        <DesignDirections />
      </main>
      <SiteFooter />
    </div>
  );
}
