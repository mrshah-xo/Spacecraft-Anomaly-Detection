"use client";

import { ChannelDetail } from "@/components/channels/channel-detail";
import { ChannelList } from "@/components/channels/channel-list";

export function ChannelExplorer() {
  return (
    <section id="channels" className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="mb-6 max-w-2xl">
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-emerald-400">
          Channel Explorer
        </p>
        <h2 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
          Inspect every channel, run detection live
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Pick a channel to see its raw train/test telemetry and labeled anomalies.
          Queue an LSTM run (turbo, fast or the paper config) and watch it progress,
          or compare against the always-available z-score baseline.
        </p>
      </div>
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
