# ADR-0004: Curiosity GLB from NASA 3D Resources rendered via React Three Fiber

- Status: accepted
- Date: 2026-12-02
- Scope: Phase 7 (3D explorer) of SYSTEM-ARCHITECTURE-DOC; DESIGN-DOC
  sections 4, 6.1

## Context

The specification requires a realistic Curiosity rover model as the first
3D showcase, with license/attribution confirmed before committing the asset
(SYSTEM-ARCHITECTURE-DOC section 7), Three.js via React Three Fiber with
glTF/GLB assets as the recommended stack (section 4), and hard honesty
rules: unmapped channels must never trigger a guessed component glow, and
SMAP telemetry must never be presented with the Curiosity model.

The packaged SMAP/MSL anomaly dataset ships anonymized channel IDs with no
subsystem metadata (docs/DATASET-AUDIT.md), so no verified
channel-to-component mapping can exist today.

## Decision

1. Rendering stack: `three` 0.187 + `@react-three/fiber` 9 + `@react-three/drei`
   10 (the recommended stack). No Draco/meshopt/KTX codecs: the GLB uses
   standard accessors and plain PNG textures, so the viewer needs no decoder
   fetched from third-party CDNs.
2. Asset: NASA 3D Resources "Curiosity Rover (MSL) (Clean)" by NASA/JPL-Caltech,
   from github.com/nasa/NASA-3D-Resources @ `11ebb4e`, whose README states the
   collection is "free and without copyright". Converted headless with Blender
   4.2.3 LTS (GLB export, mesh-only), then `gltf-transform prune` + `dedup`.
   Shipped at `web/public/models/curiosity.glb` (6.77 MB, SHA256
   `d3a49687a5c022bcefc1124b58ce26486cea526ebadceed4965e2ff3586ae99e`,
   ~146k render vertices, 95 named mesh objects, 5x 1024x1024 PNG textures).
   Full provenance: `assets/3d/ATTRIBUTION.md`.
3. Mapping honesty: the component-mapping registry
   (`web/src/lib/component-mappings.ts`, served by `GET /api/mappings`)
   contains zero verified entries; the explorer shows an explicit "Not
   verified" state, hovering reports geometry names only ("model geometry
   name; not a verified component mapping"), and nothing highlights a part.
4. Mission guard: the mission selector renders the rover only for MSL. The
   SMAP option shows an explicit "SMAP is a satellite mission" notice with
   links to channel-level views; no satellite asset is faked.
5. Resilience states: WebGL probe with labeled schematic fallback, error
   boundary with retry for model-load failure, download progress overlay,
   camera reset/zoom buttons that work without drag gestures, and
   `touch-action: pan-y` on the canvas so one-finger page scrolling is never
   trapped (DESIGN-DOC section 6.1).

## Consequences

- The repository grows by ~6.8 MB (asset committed; no Git LFS needed, well
  below GitHub limits). Accepted for a self-contained demo.
- The asset is NASA's geometry and naming, unmodified except for format
  conversion and unused-node pruning; if NASA updates the model, re-run the
  recorded conversion steps and update the SHA256 in ATTRIBUTION.md.
- Because the registry is empty by design, the "highlight mapped component"
  behavior from section 8 of SYSTEM-ARCHITECTURE-DOC is implemented as data
  plumbing (registry API + status panel) but has no live entries; adding the
  first verified mapping will require evidence review, not new rendering code.
- SMAP keeps no 3D representation at all in this demo; a future SMAP visual
  requires its own asset or a clearly labeled schematic, per section 7.

## Exit-triggers

Revisit this decision if: (a) mid-range mobile profiling shows the 546-draw
call model hurts frame times (then consider mesh joining below a
name-preserving threshold or texture compression); (b) NASA changes license
terms; (c) a verified mapping source appears (then extend the registry and
add component highlighting gated on `status === "verified"`).
