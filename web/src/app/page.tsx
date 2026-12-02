"use client";

import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { Hero } from "@/components/sections/hero";
import { AlertFeed } from "@/components/sections/alert-feed";
import { ChannelExplorer } from "@/components/sections/channel-explorer";
import { ResultsDashboard } from "@/components/sections/results-dashboard";
import { MethodSection } from "@/components/sections/method-section";
import { ReadmeGenerator } from "@/components/sections/readme-generator";
import { DesignDirections } from "@/components/sections/design-directions";
import { NewcomerGuide } from "@/components/sections/newcomer-guide";
import { SpacecraftExplorer } from "@/components/3d/spacecraft-explorer";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">
        <Hero />
        <NewcomerGuide />
        <SpacecraftExplorer />
        <AlertFeed />
        <ChannelExplorer />
        <ResultsDashboard />
        <MethodSection />
        <ReadmeGenerator />
        <DesignDirections />
      </main>
      <SiteFooter />
    </div>
  );
}
