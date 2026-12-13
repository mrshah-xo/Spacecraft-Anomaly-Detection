"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type DetectionView = "lstm" | "baseline";
export type AlertReviewState = "acknowledged" | "dismissed";

interface MissionStore {
  /** Currently selected channel id in the Channel Explorer. */
  selectedChannelId: string | null;
  /** Per-channel selected LSTM run id (which run is loaded into the charts). */
  selectedRunByChannel: Record<string, string>;
  /** Whether the detection charts show the LSTM run or the z-score baseline. */
  detectionView: DetectionView;
  /**
   * Engineer review decisions, keyed `${runId}:${alertIndex}`. Persisted to
   * localStorage so the review board survives reloads.
   */
  reviewStatus: Record<string, AlertReviewState>;
  /**
   * Whether the full-screen mission console workspace replaces the narrative
   * page. `#console` in the URL is the source of truth (deep-linkable); the
   * hashchange listener in page.tsx keeps this flag in sync.
   */
  consoleOpen: boolean;

  selectChannel: (channelId: string | null) => void;
  selectRun: (channelId: string, runId: string) => void;
  /** Jump straight to a channel (and optionally a run) from the alert feed. */
  selectChannelAndRun: (channelId: string, runId?: string) => void;
  setDetectionView: (view: DetectionView) => void;
  setReviewStatus: (runId: string, alertIndex: number, state: AlertReviewState) => void;
  clearReviewStatus: (runId: string, alertIndex: number) => void;
  /** Flip console mode and keep the URL hash in step (Back button exits). */
  toggleConsole: () => void;
}

export const useMissionStore = create<MissionStore>()(
  persist(
    (set) => ({
      selectedChannelId: null,
      selectedRunByChannel: {},
      detectionView: "lstm",
      reviewStatus: {},
      consoleOpen: false,

      selectChannel: (channelId) => set({ selectedChannelId: channelId }),
      selectRun: (channelId, runId) =>
        set((s) => ({
          selectedChannelId: channelId,
          selectedRunByChannel: { ...s.selectedRunByChannel, [channelId]: runId },
          // loading a run switches the detection view back to LSTM
          detectionView: "lstm",
        })),
      selectChannelAndRun: (channelId, runId) =>
        set((s) => ({
          selectedChannelId: channelId,
          selectedRunByChannel: runId
            ? { ...s.selectedRunByChannel, [channelId]: runId }
            : s.selectedRunByChannel,
          detectionView: "lstm",
        })),
      setDetectionView: (view) => set({ detectionView: view }),
      setReviewStatus: (runId, alertIndex, state) =>
        set((s) => ({
          reviewStatus: { ...s.reviewStatus, [`${runId}:${alertIndex}`]: state },
        })),
      clearReviewStatus: (runId, alertIndex) =>
        set((s) => {
          const next = { ...s.reviewStatus };
          delete next[`${runId}:${alertIndex}`];
          return { reviewStatus: next };
        }),
      toggleConsole: () => {
        const next = !useMissionStore.getState().consoleOpen;
        set({ consoleOpen: next });
        try {
          // URL hash is the shareable source of truth. Setting the hash fires
          // the page-level hashchange listener (which re-syncs the store);
          // clearing it leaves the bare path so Back returns to the console.
          if (next && typeof window !== "undefined") {
            window.location.hash = "console";
          } else if (typeof window !== "undefined") {
            window.history.pushState(
              null,
              "",
              window.location.pathname + window.location.search,
            );
          }
        } catch {
          // history/hash APIs can throw in exotic embeds; mode still flips
        }
      },
    }),
    {
      name: "mission-review-status",
      partialize: (s) => ({ reviewStatus: s.reviewStatus }),
    },
  ),
);
