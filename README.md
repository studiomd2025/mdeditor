# Chroma90 — 1990s HD & De-Synthetic Color Lab

Fast, non-destructive client-side photo editor built with **React + TypeScript + Vite + WebGL2**.

## Key Features
- **Real-time WebGL2 Shader Pipeline**: Adjust sliders at 60fps with zero server round-trips.
- **1990s HD Look Preset**: Neutral-cool white balance, solid black anchor, balanced S-curve contrast, vivid-yet-natural color punch, soft highlight roll-off, and fine luminance-weighted film grain.
- **Grounded / De-Synthetic Controls**: Subtle resolution-aware micro-softening to calm hyper-sharp AI edges, organic film grain overlay, highlight roll-off, and synthetic chroma taming.
- **Core Grading Sliders**: Exposure, Contrast, Saturation, Warmth, Tint, Softness, Grain, plus Highlight Roll-off, Chroma Taming, and Black Anchor.
- **Before / After Comparison**: Hold-to-compare on the canvas, Spacebar / Compare toggle, and draggable Split Wipe divider.
- **Cross-Device Presets & Sync**:
  - Instant `localStorage` auto-save for custom presets and active edit state.
  - Portable `.json` recipe export/import & clipboard copy/paste.
  - Optional **Supabase** cloud sync across mobile and desktop (see `.env.example` and `supabase/schema.sql`).
- **Full-Resolution Export**: Offscreen WebGL2 rendering to lossless PNG or configurable-quality JPEG.

## Getting Started

```bash
npm install
npm run dev
```

To enable optional cloud sync:
1. Copy `.env.example` to `.env` and add your Supabase URL and anon key.
2. Run `supabase/schema.sql` in your Supabase SQL Editor.
