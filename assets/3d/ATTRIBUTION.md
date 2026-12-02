# 3D asset attribution — Curiosity Rover (MSL)

## Asset

- File shipped to the browser: `web/public/models/curiosity.glb`
- Original NASA file: `Curiosity Rover (MSL) (Clean).blend` (the "Clean" variant;
  the "Dirty" dust variant was not used)
- SHA256 of the shipped GLB:
  `d3a49687a5c022bcefc1124b58ce26486cea526ebadceed4965e2ff3586ae99e`
- Size: 6.77 MB; ~56k unique vertices, ~146k render vertices, 95 named mesh
  objects, 5 embedded 1024x1024 PNG base-color textures, glTF 2.0 with no
  required extensions.

## Provenance and license

- Source repository: https://github.com/nasa/NASA-3D-Resources (official NASA
  GitHub mirror of NASA 3D Resources, https://nasa3d.arc.nasa.gov)
- Cloned commit: `11ebb4ee043715aefbba6aeec8a61746fad67fa7` (2025-06-03)
- Path in repo: `3D Models/Curiosity Rover (MSL)/Curiosity Rover (MSL) (Clean).blend`
- Contributor: NASA Jet Propulsion Laboratory (per the repository README
  contributors table)
- License statement actually present in the repository README: "These assets
  are free and without copyright." (NASA 3D Resources collection statement)
- Usage guidelines referenced by that README:
  https://www.nasa.gov/nasa-brand-center/images-and-media
- Download date: 2026-12-02
- The repository `meta.json` lists "NASA Open Source Agreement Version 1.3" as
  repository-level metadata; the operative statement for the 3D collection is
  the README sentence above, which the NASA 3D Resources site applies to its
  models. Recorded here verbatim for the license audit.

## Processing applied

1. Headless export with Blender 4.2.3 LTS (`blender -b ... --python-expr`),
   glTF exporter settings: GLB format, Y-up, animations/cameras/lights
   excluded. Blender reported 95 mesh objects; node names are the original
   engineering object names (examples: `antenna_HG_01`, `APXS`, `arm_01.001`,
   `body`, `Chassis`, `ChemCam`, `CheMin`, `DAN_L`, `Drill`,
   `Dust Removal Tool`, `HazCam - front`, `MAHLI`).
2. `gltf-transform prune` (6.94 MB to 6.89 MB) and `gltf-transform dedup`
   (6.89 MB to 6.77 MB).
3. Textures kept at their original 1024x1024 PNG resolution; no texture
   recompression applied (no Draco/meshopt/KTX codecs are used, so the viewer
   needs no decoder extensions).

Steps NOT performed: no polygon reduction, no texture resizing, no node
renaming, no material edits. The shipped geometry and names are NASA's.

## Registry boundary

The mesh/node names above justify displaying geometry names on hover in the
explorer. They do NOT justify channel-to-component mappings: the SMAP/MSL
anomaly dataset ships anonymized channel IDs with no subsystem metadata, so
the mapping registry (`web/src/lib/component-mappings.ts`) contains zero
verified entries and the UI must keep showing "Component mapping not
verified". Nothing in the 3D view highlights a physical part.
