# MD Editor — 90s HD & De-Synthetic Color Lab

Fast, non-destructive client-side photo editor & installable PWA built with **React + TypeScript + Vite + WebGL2**.

## Key Features
- **Real-time WebGL2 Shader Pipeline**: Adjust sliders at 60fps with zero server round-trips.
- **Signature 90s & De-Synthetic Looks**: *1990s HD Look*, *Grounded / De-Synthetic*, *90s HD + Grounded*, and *Broadcast ’94* with Snapseed-style Recipe Info, Duplicate, Reset-to-Default, and Custom Look Edit/Delete.
- **90s Color Bias**: Collapsible targeted controls for Blue/Cyan punch, Magenta/Pink richness, and Orange/Amber taming.
- **Grounded / De-Synthetic & Optics**: Micro-softening, fine 35mm film grain, highlight roll-off, synthetic chroma taming, solid black anchor, and radial chromatic aberration.
- **Multi-Image Batch Filmstrip & ZIP Export**: Upload multiple photos, preview & apply grades across selected frames, and export all selected full-res photos as a `.zip` via JSZip.
- **Cross-Device Cloud Sync**: Auto-save locally, export/import `.json` recipes, or sign in via Supabase Magic Link to sync presets and active edits across desktop and mobile.
- **PWA Support**: Includes `manifest.json` and `sw.js` for installable mobile/desktop usage.
