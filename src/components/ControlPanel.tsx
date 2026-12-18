import React, { useState } from 'react';
import {
  Activity,
  BookmarkPlus,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Copy,
  Film,
  Info,
  Palette,
  Pencil,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { ScalarAdjustmentKey } from '../presets/builtInPresets';
import {
  ColorGrading3Way,
  CurvePoint,
  EditAdjustments,
  GradeWheel,
  Preset,
  ToneCurves,
} from '../types/editor';
import { ColorGradingWheels } from './ColorGradingWheels';
import { CurveEditor } from './CurveEditor';
import { SliderControl } from './SliderControl';

interface ControlPanelProps {
  adjustments: EditAdjustments;
  presets: Preset[];
  activePresetId: string | null;
  onUpdateAdjustment: (key: ScalarAdjustmentKey, value: number) => void;
  onUpdateCurveChannel: (channel: keyof ToneCurves, points: CurvePoint[]) => void;
  onUpdateColorGradeWheel: (band: keyof ColorGrading3Way, wheel: GradeWheel) => void;
  onApplyPreset: (preset: Preset) => void;
  onSavePresetClick: () => void;
  onShowRecipeInfo: (preset: Preset) => void;
  onDuplicatePreset: (preset: Preset) => void;
  onEditCustomPreset: (preset: Preset) => void;
  onDeleteCustomPreset: (id: string) => void;
  onResetBuiltInPreset: (preset: Preset) => void;
}

type MobileTab = 'looks' | 'color' | 'grade' | 'desynth';

export const ControlPanel: React.FC<ControlPanelProps> = ({
  adjustments,
  presets,
  activePresetId,
  onUpdateAdjustment,
  onUpdateCurveChannel,
  onUpdateColorGradeWheel,
  onApplyPreset,
  onSavePresetClick,
  onShowRecipeInfo,
  onDuplicatePreset,
  onEditCustomPreset,
  onDeleteCustomPreset,
  onResetBuiltInPreset,
}) => {
  const [mobileTab, setMobileTab] = useState<MobileTab>('looks');
  const [biasExpanded, setBiasExpanded] = useState(true);
  const [curvesExpanded, setCurvesExpanded] = useState(true);
  const [wheelsExpanded, setWheelsExpanded] = useState(true);

  const builtIn = presets.filter((p) => p.category === 'built-in');
  const custom = presets.filter((p) => p.category === 'custom');

  return (
    <aside className="control-panel">
      {/* Mobile-only 4-tab bar */}
      <div className="mobile-tabs mobile-tabs-4" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'looks'}
          className={`mobile-tab ${mobileTab === 'looks' ? 'is-active' : ''}`}
          onClick={() => setMobileTab('looks')}
        >
          <Sparkles size={12} />
          <span>LOOKS</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'color'}
          className={`mobile-tab ${mobileTab === 'color' ? 'is-active' : ''}`}
          onClick={() => setMobileTab('color')}
        >
          <Sliders size={12} />
          <span>COLOR</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'grade'}
          className={`mobile-tab ${mobileTab === 'grade' ? 'is-active' : ''}`}
          onClick={() => setMobileTab('grade')}
        >
          <Activity size={12} />
          <span>CURVES</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'desynth'}
          className={`mobile-tab ${mobileTab === 'desynth' ? 'is-active' : ''}`}
          onClick={() => setMobileTab('desynth')}
        >
          <Wand2 size={12} />
          <span>DE-SYNTH</span>
        </button>
      </div>

      <div className="panel-scroll">
        {/* SIGNATURE & CUSTOM LOOKS */}
        <section className={`panel-section ${mobileTab === 'looks' ? 'mobile-visible' : 'mobile-hidden'}`}>
          <div className="section-header">
            <div className="section-title-group">
              <Film size={13} />
              <h2>Signature Looks</h2>
            </div>
            <button
              type="button"
              className="mini-action-btn"
              onClick={onSavePresetClick}
              title="Save current settings as a custom look"
            >
              <BookmarkPlus size={12} />
              <span>SAVE LOOK</span>
            </button>
          </div>

          <div className="preset-grid">
            {builtIn.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <div key={preset.id} className={`preset-card ${active ? 'is-active' : ''}`}>
                  <button
                    type="button"
                    className="preset-card-main"
                    onClick={() => onApplyPreset(preset)}
                    title={preset.description}
                  >
                    <div className="preset-card-top">
                      <span className="preset-name">{preset.name}</span>
                      {active && <span className="preset-dot" />}
                    </div>
                    <p className="preset-desc">{preset.description}</p>
                  </button>

                  <div className="preset-card-actions">
                    <button
                      type="button"
                      className="card-icon-btn"
                      onClick={() => onShowRecipeInfo(preset)}
                      title="Recipe Info"
                      aria-label={`Recipe info for ${preset.name}`}
                    >
                      <Info size={12} />
                    </button>
                    <button
                      type="button"
                      className="card-icon-btn"
                      onClick={() => onDuplicatePreset(preset)}
                      title="Duplicate to Custom Looks"
                      aria-label={`Duplicate ${preset.name}`}
                    >
                      <Copy size={12} />
                    </button>
                    <button
                      type="button"
                      className="card-icon-btn"
                      onClick={() => onResetBuiltInPreset(preset)}
                      title="Reset to default recipe"
                      aria-label={`Reset ${preset.name} to default`}
                    >
                      <RotateCcw size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {custom.length > 0 && (
            <div className="custom-presets-block">
              <div className="subsection-label">CUSTOM RECIPES ({custom.length})</div>
              <div className="custom-preset-stack">
                {custom.map((preset) => {
                  const active = activePresetId === preset.id;
                  return (
                    <div key={preset.id} className={`custom-preset-row ${active ? 'is-active' : ''}`}>
                      <button
                        type="button"
                        className="custom-preset-apply"
                        onClick={() => onApplyPreset(preset)}
                        title={preset.description || preset.name}
                      >
                        <span className="custom-preset-name">{preset.name}</span>
                        {active && <span className="preset-dot" />}
                      </button>

                      <div className="custom-preset-actions">
                        <button
                          type="button"
                          className="card-icon-btn"
                          onClick={() => onShowRecipeInfo(preset)}
                          title="Recipe Info"
                          aria-label={`Recipe info for ${preset.name}`}
                        >
                          <Info size={12} />
                        </button>
                        <button
                          type="button"
                          className="card-icon-btn"
                          onClick={() => onEditCustomPreset(preset)}
                          title="Edit look"
                          aria-label={`Edit ${preset.name}`}
                        >
                          <Pencil size={12} />
                        </button>
                        <button
                          type="button"
                          className="card-icon-btn"
                          onClick={() => onDuplicatePreset(preset)}
                          title="Duplicate look"
                          aria-label={`Duplicate ${preset.name}`}
                        >
                          <Copy size={12} />
                        </button>
                        <button
                          type="button"
                          className="card-icon-btn danger"
                          onClick={() => onDeleteCustomPreset(preset.id)}
                          title="Delete look"
                          aria-label={`Delete ${preset.name}`}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* CORE COLOR & LIGHT + COLLAPSIBLE 90S COLOR BIAS */}
        <section className={`panel-section ${mobileTab === 'color' ? 'mobile-visible' : 'mobile-hidden'}`}>
          <div className="section-header">
            <div className="section-title-group">
              <Sliders size={13} />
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
            hint="COOL ↔ WARM"
            value={adjustments.warmth}
            min={-100}
            max={100}
            bipolar
            onChange={(v) => onUpdateAdjustment('warmth', v)}
            onReset={() => onUpdateAdjustment('warmth', 0)}
          />
          <SliderControl
            label="Tint"
            hint="GRN ↔ MAG"
            value={adjustments.tint}
            min={-100}
            max={100}
            bipolar
            onChange={(v) => onUpdateAdjustment('tint', v)}
            onReset={() => onUpdateAdjustment('tint', 0)}
          />

          {/* Collapsible 90s Color Bias */}
          <div className="collapsible-block">
            <button
              type="button"
              className="collapsible-trigger"
              onClick={() => setBiasExpanded((v) => !v)}
              aria-expanded={biasExpanded}
            >
              <span className="section-title-group">
                <Palette size={13} />
                <span>90s Color Bias</span>
              </span>
              {biasExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>

            {biasExpanded && (
              <div className="collapsible-body">
                <SliderControl
                  label="Blue / Cyan Punch"
                  hint="COOL DENSITY"
                  value={adjustments.blueCyanPunch}
                  min={0}
                  max={100}
                  onChange={(v) => onUpdateAdjustment('blueCyanPunch', v)}
                  onReset={() => onUpdateAdjustment('blueCyanPunch', 0)}
                />
                <SliderControl
                  label="Magenta / Pink Richness"
                  hint="VELVET CHROMA"
                  value={adjustments.magentaRichness}
                  min={0}
                  max={100}
                  onChange={(v) => onUpdateAdjustment('magentaRichness', v)}
                  onReset={() => onUpdateAdjustment('magentaRichness', 0)}
                />
                <SliderControl
                  label="Orange / Amber Taming"
                  hint="CAST CONTROL"
                  value={adjustments.orangeTame}
                  min={0}
                  max={100}
                  onChange={(v) => onUpdateAdjustment('orangeTame', v)}
                  onReset={() => onUpdateAdjustment('orangeTame', 0)}
                />
              </div>
            )}
          </div>
        </section>

        {/* TONE CURVES & 3-WAY COLOR GRADING */}
        <section className={`panel-section ${mobileTab === 'grade' ? 'mobile-visible' : 'mobile-hidden'}`}>
          <div className="collapsible-block">
            <button
              type="button"
              className="collapsible-trigger"
              onClick={() => setCurvesExpanded((v) => !v)}
              aria-expanded={curvesExpanded}
            >
              <span className="section-title-group">
                <Activity size={13} />
                <span>Tone Curves</span>
              </span>
              {curvesExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>

            {curvesExpanded && (
              <div className="collapsible-body">
                <CurveEditor
                  curves={adjustments.curves}
                  onChangeChannel={onUpdateCurveChannel}
                />
              </div>
            )}
          </div>

          <div className="collapsible-block">
            <button
              type="button"
              className="collapsible-trigger"
              onClick={() => setWheelsExpanded((v) => !v)}
              aria-expanded={wheelsExpanded}
            >
              <span className="section-title-group">
                <CircleDot size={13} />
                <span>Color Grading (3-Way)</span>
              </span>
              {wheelsExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>

            {wheelsExpanded && (
              <div className="collapsible-body">
                <ColorGradingWheels
                  colorGrade={adjustments.colorGrade}
                  onChangeWheel={onUpdateColorGradeWheel}
                />
              </div>
            )}
          </div>
        </section>

        {/* DE-SYNTHETIC / GROUNDED & OPTICS */}
        <section className={`panel-section ${mobileTab === 'desynth' ? 'mobile-visible' : 'mobile-hidden'}`}>
          <div className="section-header">
            <div className="section-title-group">
              <Wand2 size={13} />
              <h2>Grounded / De-Synthetic</h2>
            </div>
          </div>

          <SliderControl
            label="Softness"
            hint="EDGE TAMING"
            value={adjustments.softness}
            min={0}
            max={100}
            onChange={(v) => onUpdateAdjustment('softness', v)}
            onReset={() => onUpdateAdjustment('softness', 0)}
          />
          <SliderControl
            label="Grain"
            hint="35MM FILM"
            value={adjustments.grain}
            min={0}
            max={100}
            onChange={(v) => onUpdateAdjustment('grain', v)}
            onReset={() => onUpdateAdjustment('grain', 0)}
          />
          <SliderControl
            label="Highlight Roll-off"
            hint="SHOULDER"
            value={adjustments.highlightRolloff}
            min={0}
            max={100}
            onChange={(v) => onUpdateAdjustment('highlightRolloff', v)}
            onReset={() => onUpdateAdjustment('highlightRolloff', 0)}
          />
          <SliderControl
            label="Chroma Taming"
            hint="REEL AI NEON"
            value={adjustments.chromaTame}
            min={0}
            max={100}
            onChange={(v) => onUpdateAdjustment('chromaTame', v)}
            onReset={() => onUpdateAdjustment('chromaTame', 0)}
          />
          <SliderControl
            label="Black Anchor"
            hint="SOLID BLACKS"
            value={adjustments.blackAnchor}
            min={-50}
            max={50}
            bipolar
            onChange={(v) => onUpdateAdjustment('blackAnchor', v)}
            onReset={() => onUpdateAdjustment('blackAnchor', 0)}
          />
          <SliderControl
            label="Chromatic Aberration"
            hint="LENS FRINGE"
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
