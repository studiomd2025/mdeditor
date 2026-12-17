import React, { useState } from 'react';
import { BookmarkPlus, Film, Sliders, Sparkles, Trash2, Wand2 } from 'lucide-react';
import { EditAdjustments, Preset } from '../types/editor';
import { SliderControl } from './SliderControl';

interface ControlPanelProps {
  adjustments: EditAdjustments;
  presets: Preset[];
  activePresetId: string | null;
  onUpdateAdjustment: (key: keyof EditAdjustments, value: number) => void;
  onApplyPreset: (preset: Preset) => void;
  onSavePresetClick: () => void;
  onDeleteCustomPreset: (id: string) => void;
}

type MobileTab = 'looks' | 'color' | 'desynth';

export const ControlPanel: React.FC<ControlPanelProps> = ({
  adjustments,
  presets,
  activePresetId,
  onUpdateAdjustment,
  onApplyPreset,
  onSavePresetClick,
  onDeleteCustomPreset,
}) => {
  const [mobileTab, setMobileTab] = useState<MobileTab>('looks');

  const builtIn = presets.filter((p) => p.category === 'built-in');
  const custom = presets.filter((p) => p.category === 'custom');

  return (
    <aside className="control-panel">
      {/* Mobile-only segmented tabs */}
      <div className="mobile-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'looks'}
          className={`mobile-tab ${mobileTab === 'looks' ? 'is-active' : ''}`}
          onClick={() => setMobileTab('looks')}
        >
          <Sparkles size={14} />
          <span>Looks</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'color'}
          className={`mobile-tab ${mobileTab === 'color' ? 'is-active' : ''}`}
          onClick={() => setMobileTab('color')}
        >
          <Sliders size={14} />
          <span>Color</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'desynth'}
          className={`mobile-tab ${mobileTab === 'desynth' ? 'is-active' : ''}`}
          onClick={() => setMobileTab('desynth')}
        >
          <Wand2 size={14} />
          <span>De-Synth</span>
        </button>
      </div>

      <div className="panel-scroll">
        {/* PRESETS / LOOKS */}
        <section className={`panel-section ${mobileTab === 'looks' ? 'mobile-visible' : 'mobile-hidden'}`}>
          <div className="section-header">
            <div className="section-title-group">
              <Film size={14} />
              <h2>Signature Looks</h2>
            </div>
            <button
              type="button"
              className="mini-action-btn"
              onClick={onSavePresetClick}
              title="Save current settings as a custom preset"
            >
              <BookmarkPlus size={13} />
              <span>Save Look</span>
            </button>
          </div>

          <div className="preset-grid">
            {builtIn.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`preset-card ${active ? 'is-active' : ''}`}
                  onClick={() => onApplyPreset(preset)}
                  title={preset.description}
                >
                  <div className="preset-card-top">
                    <span className="preset-name">{preset.name}</span>
                    {active && <span className="preset-dot" />}
                  </div>
                  <p className="preset-desc">{preset.description}</p>
                </button>
              );
            })}
          </div>

          {custom.length > 0 && (
            <div className="custom-presets-block">
              <div className="subsection-label">Saved Custom Recipes</div>
              <div className="custom-preset-list">
                {custom.map((preset) => {
                  const active = activePresetId === preset.id;
                  return (
                    <div key={preset.id} className={`custom-preset-pill ${active ? 'is-active' : ''}`}>
                      <button
                        type="button"
                        className="custom-preset-apply"
                        onClick={() => onApplyPreset(preset)}
                      >
                        {preset.name}
                      </button>
                      <button
                        type="button"
                        className="custom-preset-delete"
                        onClick={() => onDeleteCustomPreset(preset.id)}
                        title="Delete preset"
                        aria-label={`Delete ${preset.name}`}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* CORE COLOR & LIGHT */}
        <section className={`panel-section ${mobileTab === 'color' ? 'mobile-visible' : 'mobile-hidden'}`}>
          <div className="section-header">
            <div className="section-title-group">
              <Sliders size={14} />
              <h2>Light &amp; Color</h2>
            </div>
          </div>

          <SliderControl
            label="Exposure"
            value={adjustments.exposure}
            min={-100}
            max={100}
            bipolar
            onChange={(v) => onUpdateAdjustment('exposure', v)}
            onReset={() => onUpdateAdjustment('exposure', 0)}
          />
          <SliderControl
            label="Contrast"
            value={adjustments.contrast}
            min={-100}
            max={100}
            bipolar
            onChange={(v) => onUpdateAdjustment('contrast', v)}
            onReset={() => onUpdateAdjustment('contrast', 0)}
          />
          <SliderControl
            label="Saturation"
            value={adjustments.saturation}
            min={-100}
            max={100}
            bipolar
            onChange={(v) => onUpdateAdjustment('saturation', v)}
            onReset={() => onUpdateAdjustment('saturation', 0)}
          />
          <SliderControl
            label="Warmth"
            hint="Cool ↔ Warm"
            value={adjustments.warmth}
            min={-100}
            max={100}
            bipolar
            onChange={(v) => onUpdateAdjustment('warmth', v)}
            onReset={() => onUpdateAdjustment('warmth', 0)}
          />
          <SliderControl
            label="Tint"
            hint="Green ↔ Magenta"
            value={adjustments.tint}
            min={-100}
            max={100}
            bipolar
            onChange={(v) => onUpdateAdjustment('tint', v)}
            onReset={() => onUpdateAdjustment('tint', 0)}
          />
        </section>

        {/* DE-SYNTHETIC / GROUNDED & FILM DYNAMICS */}
        <section className={`panel-section ${mobileTab === 'desynth' ? 'mobile-visible' : 'mobile-hidden'}`}>
          <div className="section-header">
            <div className="section-title-group">
              <Wand2 size={14} />
              <h2>Grounded / De-Synthetic</h2>
            </div>
          </div>

          <SliderControl
            label="Softness"
            hint="Micro edge-taming"
            value={adjustments.softness}
            min={0}
            max={100}
            onChange={(v) => onUpdateAdjustment('softness', v)}
            onReset={() => onUpdateAdjustment('softness', 0)}
          />
          <SliderControl
            label="Grain"
            hint="Fine organic film"
            value={adjustments.grain}
            min={0}
            max={100}
            onChange={(v) => onUpdateAdjustment('grain', v)}
            onReset={() => onUpdateAdjustment('grain', 0)}
          />
          <SliderControl
            label="Highlight Roll-off"
            hint="Soft sky/skin shoulder"
            value={adjustments.highlightRolloff}
            min={0}
            max={100}
            onChange={(v) => onUpdateAdjustment('highlightRolloff', v)}
            onReset={() => onUpdateAdjustment('highlightRolloff', 0)}
          />
          <SliderControl
            label="Chroma Taming"
            hint="Reels in AI neon"
            value={adjustments.chromaTame}
            min={0}
            max={100}
            onChange={(v) => onUpdateAdjustment('chromaTame', v)}
            onReset={() => onUpdateAdjustment('chromaTame', 0)}
          />
          <SliderControl
            label="Black Anchor"
            hint="Solid 90s blacks"
            value={adjustments.blackAnchor}
            min={-50}
            max={50}
            bipolar
            onChange={(v) => onUpdateAdjustment('blackAnchor', v)}
            onReset={() => onUpdateAdjustment('blackAnchor', 0)}
          />
          <SliderControl
            label="Chromatic Aberration"
            hint="90s lens edge fringe"
            value={adjustments.chromaticAberration}
            min={0}
            max={100}
            onChange={(v) => onUpdateAdjustment('chromaticAberration', v)}
            onReset={() => onUpdateAdjustment('chromaticAberration', 0)}
          />
        </section>
      </div>
    </aside>
  );
};
