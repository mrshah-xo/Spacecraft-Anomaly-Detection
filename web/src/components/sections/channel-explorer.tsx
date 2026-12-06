"use client";

import { ChannelDetail } from "@/components/channels/channel-detail";
import { ChannelList } from "@/components/channels/channel-list";
import { SectionHeading } from "@/components/sections/section-heading";
import { useDeployment } from "@/hooks/use-mission-data";

export function ChannelExplorer() {
  const { data: deployment } = useDeployment();
  const isSnapshot = deployment === "snapshot";

  return (
    <section id="channels" className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
      <SectionHeading
        index="02"
        kicker="Channels"
        title={isSnapshot ? "Inspect every channel, explore real detections" : "Inspect every channel, run detection live"}
        className="mb-6"
        description={
          isSnapshot
            ? "Pick a channel to see its raw train/test telemetry and labeled anomalies, with precomputed LSTM runs and the z-score baseline served from the real dataset."
            : "Pick a channel to see its raw train/test telemetry and labeled anomalies. Queue an LSTM run (turbo, fast or the paper config) and watch it progress, or compare against the always-available z-score baseline."
        }
      />
      <div className="grid items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-6">
        <aside aria-label="Channel list">
          <ChannelList />
        </aside>
        <div aria-label="Channel detail">
          <ChannelDetail />
        </div>
      </div>
    </section>
  );
}
