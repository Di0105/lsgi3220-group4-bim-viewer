# LSGI3220 Group 4 · Residential Floor BIM Viewer

Interactive web viewer for the Group 4 Part A model of the LSGI3220 Building Information Modelling & 3D GIS group project (PolyU LSGS, Semester 1 2026/27).

**Live viewer:** https://di0105.github.io/lsgi3220-group4-bim-viewer/

The floor (Flats A to H and the shared lift core) was modelled by hand in Autodesk Revit 2024. The geometry, room boundaries and coordinates come straight from the Revit model, so every reading in the browser matches the original file.

## Features

- **Room tool.** All 60 rooms grouped by flat, with search. Selecting a room highlights its boundary and shows its area, centroid coordinates, extent and share of the flat area.
- **Coordinates in millimetres.** The cursor readout reports Revit internal coordinates (X east, Y north, Z up).
- **Measure.** Click two points to read the distance in millimetres.
- **Flat and layer filters.** Isolate any flat and switch walls, floors, openings, curtain walls, furniture, fixtures and room zones on or off.
- **Horizontal section.** Cut the floor at any height to read the plan in 3D.
- **Solar presets.** Hong Kong sun positions for 21 June 14:45 and 21 December 15:00, matching the Revit solar studies.
- **openBIM download.** The full model is available as an IFC4 file.

## Run locally

```bash
npm install
npm run dev
```

## Data

| File | Content |
| --- | --- |
| `public/data/model.bin` | Triangulated geometry grouped by category |
| `public/data/manifest.json` | Element index, room polygons and quantity summary |
| `public/data/LSGI3220_Group4_PartA.ifc` | IFC4 export of the Revit model |

Built with [three.js](https://threejs.org) and [Vite](https://vitejs.dev).
