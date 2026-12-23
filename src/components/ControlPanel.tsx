import React, { useRef, useState } from 'react';
import {
  Activity,
  Aperture,
  ArrowLeftRight,
  BookmarkPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleDot,
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  Film,
  Info,
  LayoutGrid,
  List,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { hexToRgb, rgbToHex } from '../engine/slotEffects';
import { useLookPreviews } from '../hooks/useLookPreviews';
import { ScalarAdjustmentKey } from '../presets/builtInPresets';
import {
  ColorGrading3Way,
  CurvePoint,
  EditAdjustments,
  GradeWheel,
  Preset,
  SelectivePoint,
  ToneCurves,
} from '../types/editor';
import { ColorGradingWheels } from './ColorGradingWheels';
import { CurveEditor } from './CurveEditor';
import { SliderControl } from './SliderControl';

interface ControlPanelProps {
  adjustments: EditAdjustments;
  presets: Preset[];
  activePresetId: string | null;
  hiddenBuiltInCount: number;
  selectedSelectiveId: string | null;
  isPlacingSelective: boolean;
  showSelectiveMask: boolean;
  showSelectivePins: boolean;
  onSelectSelectiveId: (id: string | null) => void;
  onTogglePlacingSelective: () => void;
  onToggleSelectiveMask: () => void;
  onToggleSelectivePins: () => void;
  onAddSelectivePoint: (x: number, y: number, mode?: 'auto' | 'manual') => void;
  onUpdateSelectivePoint: (id: string, patch: Partial<SelectivePoint>, label?: string) => void;
  onRemoveSelectivePoint: (id: string) => void;
  onUpdateAdjustment: (key: ScalarAdjustmentKey, value: number) => void;
  onUpdateCurveChannel: (channel: keyof ToneCurves, points: CurvePoint[]) => void;
  onUpdateColorGradeWheel: (band: keyof ColorGrading3Way, wheel: GradeWheel) => void;
  onUpdateDuotone: (
    patch: Partial<
      Pick<
        EditAdjustments,
        | 'duotoneEnabled'
        | 'duotoneIntensity'
        | 'duotoneShadowColor'
        | 'duotoneMidtoneColor'
        | 'duotoneHighlightColor'
      >
    >
  ) => void;
  onApplyPreset: (preset: Preset) => void;
  onSavePresetClick: () => void;
  onShowRecipeInfo: (preset: Preset) => void;
  onDuplicatePreset: (preset: Preset) => void;
  onEditCustomPreset: (preset: Preset) => void;
  onDeletePreset: (id: string) => void;
  onRestoreBuiltInPresets: () => void;
  onResetBuiltInPreset: (preset: Preset) => void;
}

type MobileTab = 'looks' | 'color' | 'grade' | 'optics' | 'desynth';
type LooksViewMode = 'grid' | 'list';

const LOOKS_VIEW_KEY = 'mdeditor.looksViewMode.v1';
const SIDEBAR_WIDTH_KEY = 'mdeditor.sidebarWidth.v1';

function loadInitialLooksViewMode(): LooksViewMode {
  try {
    return localStorage.getItem(LOOKS_VIEW_KEY) === 'list' ? 'list' : 'grid';
  } catch {
    return 'grid';
  }
}

function loadInitialSidebarWidth(): number {
  try {
    const raw = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY));
    if (Number.isFinite(raw) && raw >= 260 && raw <= 580) return raw;
  } catch {
    // Ignore storage failures
  }
  return 365;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  adjustments,
  presets,
  activePresetId,
  hiddenBuiltInCount,
  selectedSelectiveId,
  isPlacingSelective,
  showSelectiveMask,
  showSelectivePins,
  onSelectSelectiveId,
  onTogglePlacingSelective,
  onToggleSelectiveMask,
  onToggleSelectivePins,
  onAddSelectivePoint,
  onUpdateSelectivePoint,
  onRemoveSelectivePoint,
  onUpdateAdjustment,
  onUpdateCurveChannel,
  onUpdateColorGradeWheel,
  onUpdateDuotone,
  onApplyPreset,
  onSavePresetClick,
  onShowRecipeInfo,
  onDuplicatePreset,
  onEditCustomPreset,
  onDeletePreset,
  onRestoreBuiltInPresets,
  onResetBuiltInPreset,
}) => {
  const [mobileTab, setMobileTab] = useState<MobileTab>('looks');
  const [looksViewMode, setLooksViewMode] = useState<LooksViewMode>(() => loadInitialLooksViewMode());
  const [looksExpanded, setLooksExpanded] = useState(true);
  const [colorExpanded, setColorExpanded] = useState(true);
  const [biasExpanded, setBiasExpanded] = useState(true);
  const [curvesExpanded, setCurvesExpanded] = useState(true);
  const [wheelsExpanded, setWheelsExpanded] = useState(true);
  const [duotoneExpanded, setDuotoneExpanded] = useState(true);
  const [opticsExpanded, setOpticsExpanded] = useState(true);
  const [selectiveExpanded, setSelectiveExpanded] = useState(true);
  const [detailExpanded, setDetailExpanded] = useState(true);
  const [desynthExpanded, setDesynthExpanded] = useState(true);

  const lookPreviews = useLookPreviews(presets);
  const selectivePoints = adjustments.selectivePoints ?? [];
  const activeSelectivePoint =
    selectivePoints.find((p) => p.id === selectedSelectiveId) ?? selectivePoints[0] ?? null;

  const handleSetLooksViewMode = (mode: LooksViewMode) => {
    setLooksViewMode(mode);
    try {
      localStorage.setItem(LOOKS_VIEW_KEY, mode);
    } catch {
      // Ignore storage failures
    }
  };

  // Resizable bottom drawer height for stacked / mobile layout (<= 900px)
  const [panelHeight, setPanelHeight] = useState<number>(270);
  const lastOpenHeightRef = useRef<number>(270);
  const dragResizeRef = useRef<{ startY: number; startHeight: number } | null>(null);

  // Resizable right sidebar width for desktop layout (> 900px)
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => loadInitialSidebarWidth());
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const dragSidebarRef = useRef<{ startX: number; startWidth: number } | null>(null);

  const builtIn = presets.filter((p) => p.category === 'built-in');
  const custom = presets.filter((p) => p.category === 'custom');

  const isCollapsed = panelHeight <= 72;
  const minPanelHeight = 56;
  const getMaxPanelHeight = () => Math.max(240, Math.round(window.innerHeight * 0.72));

  const handleSidebarPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('.sidebar-collapse-btn')) return;
    if (sidebarCollapsed) return;
    dragSidebarRef.current = { startX: e.clientX, startWidth: sidebarWidth };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleSidebarPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragSidebarRef.current) return;
    const dx = dragSidebarRef.current.startX - e.clientX;
    const maxW = Math.min(580, Math.round(window.innerWidth * 0.56));
    const next = Math.min(maxW, Math.max(260, Math.round(dragSidebarRef.current.startWidth + dx)));
    setSidebarWidth(next);
  };

  const handleSidebarPointerUp = () => {
    if (!dragSidebarRef.current) return;
    dragSidebarRef.current = null;
    try {
      localStorage.setItem(SIDEBAR_WIDTH_KEY, String(sidebarWidth));
    } catch {
      // Ignore storage failures
    }
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('.sheet-collapse-btn')) return;
    dragResizeRef.current = { startY: e.clientY, startHeight: panelHeight };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragResizeRef.current) return;
    const dy = dragResizeRef.current.startY - e.clientY;
    const next = Math.min(
      getMaxPanelHeight(),
      Math.max(minPanelHeight, Math.round(dragResizeRef.current.startHeight + dy))
    );
    setPanelHeight(next);
    if (next > 110) {
      lastOpenHeightRef.current = next;
    }
  };

  const handleResizePointerUp = () => {
    dragResizeRef.current = null;
  };

  const toggleCollapsed = () => {
    if (isCollapsed) {
      setPanelHeight(Math.max(220, lastOpenHeightRef.current));
    } else {
      if (panelHeight > 110) lastOpenHeightRef.current = panelHeight;
      setPanelHeight(minPanelHeight);
    }
  };

  const selectMobileTab = (tab: MobileTab) => {
    setMobileTab(tab);
    if (isCollapsed) {
      setPanelHeight(Math.max(220, lastOpenHeightRef.current));
    }
  };

  return (
    <aside
      className={`control-panel ${isCollapsed ? 'is-collapsed' : ''} ${sidebarCollapsed ? 'is-sidebar-collapsed' : ''}`}
      style={
        {
          '--mobile-panel-height': `${panelHeight}px`,
          '--desktop-sidebar-width': `${sidebarCollapsed ? 28 : sidebarWidth}px`,
        } as React.CSSProperties
      }
    >
      {/* Desktop draggable left-edge resizer + collapse button */}
      <div
        className="sidebar-resizer"
        onPointerDown={handleSidebarPointerDown}
        onPointerMove={handleSidebarPointerMove}
        onPointerUp={handleSidebarPointerUp}
        onPointerCancel={handleSidebarPointerUp}
        onDoubleClick={() => setSidebarCollapsed((v) => !v)}
        title="Drag left/right to resize sidebar (or double-click to collapse)"
      >
        <div className="sidebar-grip" />
        <button
          type="button"
          className="sidebar-collapse-btn"
          onClick={() => setSidebarCollapsed((v) => !v)}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar to expand photo'}
          title={sidebarCollapsed ? 'Show controls sidebar' : 'Collapse sidebar to expand photo'}
        >
          {sidebarCollapsed ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
        </button>
      </div>
      {/* Mobile/stacked draggable resize handle */}
      <div
        className="sheet-resizer"
        onPointerDown={handleResizePointerDown}
        onPointerMove={handleResizePointerMove}
        onPointerUp={handleResizePointerUp}
        onPointerCancel={handleResizePointerUp}
        onDoubleClick={toggleCollapsed}
        title="Drag up/down to resize controls (or tap chevron to collapse)"
      >
        <div className="sheet-grip" />
        <button
          type="button"
          className="sheet-collapse-btn"
          onClick={toggleCollapsed}
          aria-label={isCollapsed ? 'Expand controls' : 'Collapse controls to view more photo'}
          title={isCollapsed ? 'Expand controls' : 'Minimize controls'}
        >
          {isCollapsed ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>

      {/* Mobile-only 5-tab bar */}
      <div className="mobile-tabs mobile-tabs-5" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'looks'}
          className={`mobile-tab ${mobileTab === 'looks' ? 'is-active' : ''}`}
          onClick={() => selectMobileTab('looks')}
        >
          <Sparkles size={12} />
          <span>LOOKS</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'color'}
          className={`mobile-tab ${mobileTab === 'color' ? 'is-active' : ''}`}
          onClick={() => selectMobileTab('color')}
        >
          <Sliders size={12} />
          <span>TUNE</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'grade'}
          className={`mobile-tab ${mobileTab === 'grade' ? 'is-active' : ''}`}
          onClick={() => selectMobileTab('grade')}
        >
          <Palette size={12} />
          <span>COLOR</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'optics'}
          className={`mobile-tab ${mobileTab === 'optics' ? 'is-active' : ''}`}
          onClick={() => selectMobileTab('optics')}
        >
          <Aperture size={12} />
          <span>OPTICS</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'desynth'}
          className={`mobile-tab ${mobileTab === 'desynth' ? 'is-active' : ''}`}
          onClick={() => selectMobileTab('desynth')}
        >
          <Wand2 size={12} />
          <span>SYNTH</span>
        </button>
      </div>

      <div className="panel-scroll">
        {/* SIGNATURE & CUSTOM LOOKS */}
        <section className={`panel-section ${mobileTab === 'looks' ? 'mobile-visible' : 'mobile-hidden'}`}>
          <div className="collapsible-block">
            <div
              role="button"
              tabIndex={0}
              className="collapsible-trigger collapsible-trigger-row"
              onClick={() => setLooksExpanded((v) => !v)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setLooksExpanded((v) => !v);
                }
              }}
              aria-expanded={looksExpanded}
            >
              <span className="section-title-group">
                <Film size={13} />
                <span>Looks ({presets.length})</span>
              </span>

              <div className="looks-header-controls" onClick={(e) => e.stopPropagation()}>
                <div className="view-mode-switch" role="group" aria-label="Looks view mode">
                  <button
                    type="button"
                    className={`view-mode-btn ${looksViewMode === 'grid' ? 'is-active' : ''}`}
                    onClick={() => handleSetLooksViewMode('grid')}
                    title="Grid view with 4:3 portrait previews"
                    aria-label="Grid view"
                    aria-pressed={looksViewMode === 'grid'}
                  >
                    <LayoutGrid size={12} />
                  </button>
                  <button
                    type="button"
                    className={`view-mode-btn ${looksViewMode === 'list' ? 'is-active' : ''}`}
                    onClick={() => handleSetLooksViewMode('list')}
                    title="Compact list view (no previews)"
                    aria-label="List view"
                    aria-pressed={looksViewMode === 'list'}
                  >
                    <List size={12} />
                  </button>
                </div>

                <button
                  type="button"
                  className="mini-action-btn"
                  onClick={onSavePresetClick}
                  title="Save current settings as a custom look"
                >
                  <BookmarkPlus size={12} />
                  <span>SAVE</span>
                </button>
              </div>

              <span className="trigger-chevron" aria-hidden="true">
                {looksExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </span>
            </div>

            {looksExpanded && (
              <div className="collapsible-body">
                <div className="looks-scroll-area">
            <div className={looksViewMode === 'grid' ? 'preset-grid' : 'preset-list'}>
              {builtIn.map((preset) => {
                const active = activePresetId === preset.id;
                const previewSrc = lookPreviews[preset.id] || '/samples/sample-portrait-1990.jpg';

                if (looksViewMode === 'list') {
                  return (
                    <div key={preset.id} className={`custom-preset-row ${active ? 'is-active' : ''}`}>
                      <button
                        type="button"
                        className="custom-preset-apply"
                        onClick={() => onApplyPreset(preset)}
                        title={preset.description}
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
                        <button
                          type="button"
                          className="card-icon-btn danger"
                          onClick={() => onDeletePreset(preset.id)}
                          title="Delete look"
                          aria-label={`Delete ${preset.name}`}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={preset.id} className={`preset-card ${active ? 'is-active' : ''}`}>
                    <button
                      type="button"
                      className="preset-card-main"
                      onClick={() => onApplyPreset(preset)}
                      title={preset.description}
                    >
                      <div className="preset-thumb-box">
                        <img
                          src={previewSrc}
                          alt={`${preset.name} preview`}
                          loading="lazy"
                        />
                        {active && <span className="preset-thumb-active-pill">ACTIVE</span>}
                      </div>
                      <div className="preset-card-body">
                        <div className="preset-card-top">
                          <span className="preset-name">{preset.name}</span>
                          {active && <span className="preset-dot" />}
                        </div>
                        <p className="preset-desc">{preset.description}</p>
                      </div>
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
                      <button
                        type="button"
                        className="card-icon-btn danger"
                        onClick={() => onDeletePreset(preset.id)}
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

            {hiddenBuiltInCount > 0 && (
              <button
                type="button"
                className="btn btn-ghost restore-looks-btn"
                onClick={onRestoreBuiltInPresets}
              >
                <RotateCcw size={12} />
                <span>Restore {hiddenBuiltInCount} Deleted Default Look(s)</span>
              </button>
            )}

            {custom.length > 0 && (
              <div className="custom-presets-block">
                <div className="subsection-label">CUSTOM RECIPES ({custom.length})</div>
                <div className={looksViewMode === 'grid' ? 'preset-grid' : 'custom-preset-stack'}>
                  {custom.map((preset) => {
                    const active = activePresetId === preset.id;
                    const previewSrc = lookPreviews[preset.id] || '/samples/sample-portrait-1990.jpg';

                    if (looksViewMode === 'list') {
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
                              onClick={() => onDeletePreset(preset.id)}
                              title="Delete look"
                              aria-label={`Delete ${preset.name}`}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={preset.id} className={`preset-card ${active ? 'is-active' : ''}`}>
                        <button
                          type="button"
                          className="preset-card-main"
                          onClick={() => onApplyPreset(preset)}
                          title={preset.description || preset.name}
                        >
                          <div className="preset-thumb-box">
                            <img
                              src={previewSrc}
                              alt={`${preset.name} preview`}
                              loading="lazy"
                            />
                            {active && <span className="preset-thumb-active-pill">ACTIVE</span>}
                          </div>
                          <div className="preset-card-body">
                            <div className="preset-card-top">
                              <span className="preset-name">{preset.name}</span>
                              {active && <span className="preset-dot" />}
                            </div>
                            <p className="preset-desc">{preset.description || 'Custom look'}</p>
                          </div>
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
                            onClick={() => onDeletePreset(preset.id)}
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
          </div>
              </div>
            )}
          </div>
        </section>

        {/* TUNE IMAGE: ADJUST + TONE CURVES */}
        <section className={`panel-section ${mobileTab === 'color' ? 'mobile-visible' : 'mobile-hidden'}`}>
          <div style={{ fontSize: '9px', fontWeight: 700, letterSpacing: '0.12em', opacity: 0.55, marginBottom: '6px', paddingLeft: '2px' }}>
            TUNE IMAGE
          </div>
          <div className="collapsible-block">
            <button
              type="button"
              className="collapsible-trigger"
              onClick={() => setColorExpanded((v) => !v)}
              aria-expanded={colorExpanded}
            >
              <span className="section-title-group">
                <Sliders size={13} />
                <span>Adjust</span>
              </span>
              {colorExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>

            {colorExpanded && (
              <div className="collapsible-body">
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
                  label="Highlights"
                  hint="LESS ↔ MORE"
                  value={adjustments.highlightRolloff}
                  min={-100}
                  max={100}
                  bipolar
                  onChange={(v) => onUpdateAdjustment('highlightRolloff', v)}
                  onReset={() => onUpdateAdjustment('highlightRolloff', 0)}
                />
                <SliderControl
                  label="Shadows"
                  hint="DEEP ↔ LIFT"
                  value={adjustments.shadows}
                  min={-100}
                  max={100}
                  bipolar
                  onChange={(v) => onUpdateAdjustment('shadows', v)}
                  onReset={() => onUpdateAdjustment('shadows', 0)}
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
                  label="Vibrance"
                  hint="SKIN-SAFE"
                  value={adjustments.vibrance}
                  min={-100}
                  max={100}
                  bipolar
                  onChange={(v) => onUpdateAdjustment('vibrance', v)}
                  onReset={() => onUpdateAdjustment('vibrance', 0)}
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
              </div>
            )}
          </div>

          {/* Tone Curves (inside Tune Image) */}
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
        </section>

        {/* COLOR: HSL + COLOR GRADING + TRITONE */}
        <section className={`panel-section ${mobileTab === 'grade' ? 'mobile-visible' : 'mobile-hidden'}`}>
          <div style={{ fontSize: '9px', fontWeight: 700, letterSpacing: '0.12em', opacity: 0.55, marginBottom: '6px', paddingLeft: '2px' }}>
            COLOR
          </div>
          {/* HSL (formerly 90s Color Bias) */}
          <div className="collapsible-block">
            <button
              type="button"
              className="collapsible-trigger"
              onClick={() => setBiasExpanded((v) => !v)}
              aria-expanded={biasExpanded}
            >
              <span className="section-title-group">
                <Palette size={13} />
                <span>HSL</span>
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
                <SliderControl
                  label="Red / Crimson Depth"
                  hint="90S KODAK RED"
                  value={adjustments.redCrimsonDepth}
                  min={0}
                  max={100}
                  onChange={(v) => onUpdateAdjustment('redCrimsonDepth', v)}
                  onReset={() => onUpdateAdjustment('redCrimsonDepth', 0)}
                />
                <SliderControl
                  label="Green / Emerald Shift"
                  hint="OLIVE ↔ FUJI EMERALD"
                  value={adjustments.greenEmeraldShift}
                  min={-50}
                  max={50}
                  bipolar
                  onChange={(v) => onUpdateAdjustment('greenEmeraldShift', v)}
                  onReset={() => onUpdateAdjustment('greenEmeraldShift', 0)}
                />
                <SliderControl
                  label="Yellow / Gold Warmth"
                  hint="TAME ↔ GOLDEN"
                  value={adjustments.yellowGoldWarmth}
                  min={-50}
                  max={50}
                  bipolar
                  onChange={(v) => onUpdateAdjustment('yellowGoldWarmth', v)}
                  onReset={() => onUpdateAdjustment('yellowGoldWarmth', 0)}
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
          <div className="collapsible-block">
            <button
              type="button"
              className="collapsible-trigger"
              onClick={() => setDuotoneExpanded((v) => !v)}
              aria-expanded={duotoneExpanded}
            >
              <span className="section-title-group">
                <Palette size={13} />
                <span>Tritone</span>
              </span>
              {duotoneExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>

            {duotoneExpanded && (
              <div className="collapsible-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <button
                    type="button"
                    className={`btn btn-ghost ${(adjustments.duotoneEnabled ?? 0) >= 0.5 ? 'is-active' : ''}`}
                    style={{ fontSize: '10px', padding: '4px 10px', borderRadius: 0 }}
                    onClick={() =>
                      onUpdateDuotone({
                        duotoneEnabled: (adjustments.duotoneEnabled ?? 0) >= 0.5 ? 0 : 1,
                      })
                    }
                  >
                    {(adjustments.duotoneEnabled ?? 0) >= 0.5 ? 'TRITONE ON' : 'TRITONE OFF'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ fontSize: '10px', padding: '4px 8px', borderRadius: 0 }}
                    onClick={() =>
                      onUpdateDuotone({
                        duotoneShadowColor: adjustments.duotoneHighlightColor,
                        duotoneHighlightColor: adjustments.duotoneShadowColor,
                      })
                    }
                    title="Swap Shadows and Highlights"
                  >
                    <ArrowLeftRight size={11} /> Swap
                  </button>
                </div>

                {([
                  { label: 'Highlights', key: 'duotoneHighlightColor' as const, val: adjustments.duotoneHighlightColor || '#f5f2ff' },
                  { label: 'Midtones', key: 'duotoneMidtoneColor' as const, val: adjustments.duotoneMidtoneColor || '#5b36d6' },
                  { label: 'Shadows', key: 'duotoneShadowColor' as const, val: adjustments.duotoneShadowColor || '#0c061f' },
                ]).map((entry) => {
                  const rgb = hexToRgb(entry.val);
                  return (
                    <div
                      key={entry.key}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 5,
                        padding: 8,
                        background: 'rgba(255,255,255,0.03)',
                        border: '1px solid rgba(255,255,255,0.08)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <input
                          type="color"
                          value={entry.val}
                          onChange={(e) =>
                            onUpdateDuotone({ [entry.key]: e.target.value, duotoneEnabled: 1 })
                          }
                          style={{ width: 28, height: 24, padding: 0, border: '1px solid rgba(255,255,255,0.25)', background: 'transparent', cursor: 'pointer' }}
                        />
                        <span style={{ fontSize: '10px', opacity: 0.78, flex: 1 }}>{entry.label}</span>
                        <input
                          type="text"
                          className="text-input"
                          value={entry.val.toUpperCase()}
                          maxLength={7}
                          onChange={(e) => {
                            const cleaned = e.target.value.trim().replace(/^#/, '');
                            if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
                              onUpdateDuotone({ [entry.key]: `#${cleaned.toLowerCase()}`, duotoneEnabled: 1 });
                            }
                          }}
                          style={{ width: 72, padding: '3px 6px', fontSize: '11px', borderRadius: 0 }}
                        />
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 4 }}>
                        {(['r', 'g', 'b'] as const).map((ch) => (
                          <label key={ch} style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: '9px', opacity: 0.65 }}>
                            {ch.toUpperCase()}
                            <input
                              type="number"
                              min={0}
                              max={255}
                              className="text-input"
                              style={{ width: '100%', padding: '3px 4px', fontSize: '10px', borderRadius: 0, textAlign: 'center' }}
                              value={rgb[ch]}
                              onChange={(e) => {
                                const n = Number(e.target.value);
                                if (!Number.isFinite(n)) return;
                                const next = { ...rgb, [ch]: Math.max(0, Math.min(255, Math.round(n))) };
                                onUpdateDuotone({ [entry.key]: rgbToHex(next.r, next.g, next.b), duotoneEnabled: 1 });
                              }}
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}

                <SliderControl
                  label="Intensity"
                  hint="BLEND"
                  value={adjustments.duotoneIntensity ?? 100}
                  min={0}
                  max={100}
                  onChange={(v) => onUpdateDuotone({ duotoneIntensity: v, duotoneEnabled: 1 })}
                  onReset={() => onUpdateDuotone({ duotoneIntensity: 100 })}
                />

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                  <span style={{ fontSize: '10px', opacity: 0.78, fontWeight: 700, letterSpacing: '0.06em' }}>
                    TEXTURE
                  </span>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 4 }}>
                    {[
                      { id: 0, label: 'Off' },
                      { id: 1, label: 'Dot' },
                      { id: 2, label: 'LED' },
                      { id: 3, label: 'Canvas' },
                      { id: 4, label: 'Line' },
                    ].map((pat) => (
                      <button
                        key={pat.id}
                        type="button"
                        className={`seg-btn ${(adjustments.tritoneTextureType ?? 0) === pat.id ? 'is-active' : ''}`}
                        style={{ borderRadius: 0, padding: '5px 2px', fontSize: '10px', minWidth: 0 }}
                        onClick={() => {
                          onUpdateAdjustment('tritoneTextureType', pat.id);
                          if (pat.id > 0 && (adjustments.tritoneTextureStrength ?? 0) === 0) {
                            onUpdateAdjustment('tritoneTextureStrength', 45);
                          }
                        }}
                      >
                        {pat.label}
                      </button>
                    ))}
                  </div>
                  <SliderControl
                    label="Texture Strength"
                    hint="PATTERN"
                    value={adjustments.tritoneTextureStrength ?? 0}
                    min={0}
                    max={100}
                    onChange={(v) => {
                      if ((adjustments.tritoneTextureType ?? 0) === 0 && v > 0) {
                        onUpdateAdjustment('tritoneTextureType', 1);
                      }
                      onUpdateAdjustment('tritoneTextureStrength', v);
                    }}
                    onReset={() => onUpdateAdjustment('tritoneTextureStrength', 0)}
                  />
                  <SliderControl
                    label="Texture Scale"
                    hint="CELL PX"
                    value={adjustments.tritoneTextureScale ?? 6}
                    min={2}
                    max={16}
                    onChange={(v) => onUpdateAdjustment('tritoneTextureScale', v)}
                    onReset={() => onUpdateAdjustment('tritoneTextureScale', 6)}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                  <span style={{ fontSize: '10px', opacity: 0.78, fontWeight: 700, letterSpacing: '0.06em' }}>
                    EFFECTS
                  </span>
                  <SliderControl
                    label="Screen Glow"
                    hint="LUMINOUS LIFT"
                    value={adjustments.screenGlow ?? 0}
                    min={0}
                    max={100}
                    onChange={(v) => onUpdateAdjustment('screenGlow', v)}
                    onReset={() => onUpdateAdjustment('screenGlow', 0)}
                  />
                  <SliderControl
                    label="Halation / Bloom"
                    hint="SOFT GLOW"
                    value={adjustments.halation}
                    min={0}
                    max={100}
                    onChange={(v) => onUpdateAdjustment('halation', v)}
                    onReset={() => onUpdateAdjustment('halation', 0)}
                  />
                  <SliderControl
                    label="Grain"
                    hint={adjustments.grainMono >= 0.5 ? 'MONO LUMINA' : 'COLOR FILM'}
                    value={adjustments.grain}
                    min={0}
                    max={100}
                    onChange={(v) => onUpdateAdjustment('grain', v)}
                    onReset={() => onUpdateAdjustment('grain', 0)}
                  />
                  <SliderControl
                    label="Grain Size"
                    hint="FINE ↔ MEDIUM"
                    value={adjustments.grainSize}
                    min={0}
                    max={100}
                    onChange={(v) => onUpdateAdjustment('grainSize', v)}
                    onReset={() => onUpdateAdjustment('grainSize', 20)}
                  />
                  <div className="segmented-row">
                    <button
                      type="button"
                      className={`seg-btn ${adjustments.grainMono >= 0.5 ? 'is-active' : ''}`}
                      style={{ borderRadius: 0, fontSize: '10px' }}
                      onClick={() => onUpdateAdjustment('grainMono', 1)}
                    >
                      Mono Grain
                    </button>
                    <button
                      type="button"
                      className={`seg-btn ${adjustments.grainMono < 0.5 ? 'is-active' : ''}`}
                      style={{ borderRadius: 0, fontSize: '10px' }}
                      onClick={() => onUpdateAdjustment('grainMono', 0)}
                    >
                      Color Grain
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 1990s CAMERA OPTICS */}
        <section className={`panel-section ${mobileTab === 'optics' ? 'mobile-visible' : 'mobile-hidden'}`}>
          <div className="collapsible-block">
            <button
              type="button"
              className="collapsible-trigger"
              onClick={() => setOpticsExpanded((v) => !v)}
              aria-expanded={opticsExpanded}
            >
              <span className="section-title-group">
                <Aperture size={13} />
                <span>1990s Camera Optics</span>
              </span>
              {opticsExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>

            {opticsExpanded && (
              <div className="collapsible-body">
                <SliderControl
                  label="Lens Halation / Bloom"
                  hint="90S COATING GLOW"
                  value={adjustments.halation}
                  min={0}
                  max={100}
                  onChange={(v) => onUpdateAdjustment('halation', v)}
                  onReset={() => onUpdateAdjustment('halation', 0)}
                />
                <SliderControl
                  label="Corner Edge Softness"
                  hint="FIELD CURVATURE"
                  value={adjustments.edgeSoftness}
                  min={0}
                  max={100}
                  onChange={(v) => onUpdateAdjustment('edgeSoftness', v)}
                  onReset={() => onUpdateAdjustment('edgeSoftness', 0)}
                />
                <SliderControl
                  label="Chromatic Aberration"
                  hint={adjustments.caMode >= 0.5 ? 'C/M LENS FRINGE' : 'R/B LENS FRINGE'}
                  value={adjustments.chromaticAberration}
                  min={0}
                  max={100}
                  onChange={(v) => onUpdateAdjustment('chromaticAberration', v)}
                  onReset={() => onUpdateAdjustment('chromaticAberration', 0)}
                />
                <div className="toggle-pill-row" style={{ display: 'flex', gap: '6px', marginTop: '-4px', marginBottom: '6px' }}>
                  <button
                    type="button"
                    className={`btn btn-ghost ${adjustments.caMode < 0.5 ? 'is-active' : ''}`}
                    style={{ flex: 1, fontSize: '10px', padding: '4px 6px' }}
                    onClick={() => onUpdateAdjustment('caMode', 0)}
                  >
                    R / B Fringe
                  </button>
                  <button
                    type="button"
                    className={`btn btn-ghost ${adjustments.caMode >= 0.5 ? 'is-active' : ''}`}
                    style={{ flex: 1, fontSize: '10px', padding: '4px 6px' }}
                    onClick={() => onUpdateAdjustment('caMode', 1)}
                  >
                    Cyan / Mag Fringe
                  </button>
                </div>
                <SliderControl
                  label="Optical Vignette"
                  hint="CORNER FALLOFF"
                  value={adjustments.vignette}
                  min={0}
                  max={100}
                  onChange={(v) => onUpdateAdjustment('vignette', v)}
                  onReset={() => onUpdateAdjustment('vignette', 0)}
                />
                <SliderControl
                  label="Lens Distortion"
                  hint="PINCUSH ↔ BARREL"
                  value={adjustments.distortion}
                  min={-50}
                  max={50}
                  bipolar
                  onChange={(v) => onUpdateAdjustment('distortion', v)}
                  onReset={() => onUpdateAdjustment('distortion', 0)}
                />
              </div>
            )}
          </div>
        </section>

        {/* SELECTIVE EDIT (SNAPSEED-STYLE AUTO & MANUAL) */}
        <section className={`panel-section ${mobileTab === 'color' ? 'mobile-visible' : 'mobile-hidden'}`}>
          <div className="collapsible-block">
            <button
              type="button"
              className="collapsible-trigger"
              onClick={() => setSelectiveExpanded((v) => !v)}
              aria-expanded={selectiveExpanded}
            >
              <span className="section-title-group">
                <Crosshair size={13} />
                <span>Selective Edit ({selectivePoints.length}/8)</span>
              </span>
              {selectiveExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>

            {selectiveExpanded && (
              <div className="collapsible-body">
                <div className="selective-toolbar">
                  <button
                    type="button"
                    className={`btn btn-secondary ${isPlacingSelective ? 'is-active' : ''}`}
                    disabled={selectivePoints.length >= 8}
                    onClick={onTogglePlacingSelective}
                    title="Tap anywhere on the photo to place a control point"
                  >
                    <Crosshair size={13} />
                    <span>{isPlacingSelective ? 'Tap Photo…' : 'Tap Photo'}</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={selectivePoints.length >= 8}
                    onClick={() => onAddSelectivePoint(0.5, 0.5, 'auto')}
                    title="Add control point at center"
                  >
                    <Plus size={13} />
                    <span>Add</span>
                  </button>

                  {activeSelectivePoint && (
                    <>
                      <button
                        type="button"
                        className={`btn btn-ghost ${showSelectiveMask ? 'is-active' : ''}`}
                        onClick={onToggleSelectiveMask}
                        title="Preview selection mask on photo"
                      >
                        <Eye size={13} />
                        <span>Mask</span>
                      </button>

                      <button
                        type="button"
                        className={`btn btn-ghost ${showSelectivePins ? 'is-active' : ''}`}
                        onClick={onToggleSelectivePins}
                        title={showSelectivePins ? 'Hide pins on photo (keeps edits active)' : 'Show pins on photo'}
                      >
                        {showSelectivePins ? <Eye size={13} /> : <EyeOff size={13} />}
                        <span>{showSelectivePins ? 'Pins On' : 'Pins Off'}</span>
                      </button>
                    </>
                  )}
                </div>

                {selectivePoints.length === 0 ? (
                  <p className="field-note">
                    Tap <strong>Tap Photo</strong> then click a face, sky, or object to adjust only that region (Auto matches tone/color; Manual uses a smooth radial brush).
                  </p>
                ) : (
                  <>
                    <div className="selective-point-pills">
                      {selectivePoints.map((pt, idx) => {
                        const isSelected = activeSelectivePoint?.id === pt.id;
                        return (
                          <div
                            key={pt.id}
                            className={`sel-pill ${isSelected ? 'is-active' : ''}`}
                          >
                            <button
                              type="button"
                              className="sel-pill-btn"
                              onClick={() => onSelectSelectiveId(pt.id)}
                            >
                              P{idx + 1} · {pt.mode === 'auto' ? 'AUTO' : 'MAN'}
                            </button>
                            <button
                              type="button"
                              className="sel-pill-del"
                              onClick={() => onRemoveSelectivePoint(pt.id)}
                              title="Remove point"
                              aria-label={`Remove selective point ${idx + 1}`}
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {activeSelectivePoint && (
                      <>
                        <div className="segmented-row">
                          <button
                            type="button"
                            className={`seg-btn ${activeSelectivePoint.mode === 'auto' ? 'is-active' : ''}`}
                            onClick={() =>
                              onUpdateSelectivePoint(
                                activeSelectivePoint.id,
                                { mode: 'auto' },
                                'Selective: Auto Smart'
                              )
                            }
                          >
                            Auto (Smart Tone)
                          </button>
                          <button
                            type="button"
                            className={`seg-btn ${activeSelectivePoint.mode === 'manual' ? 'is-active' : ''}`}
                            onClick={() =>
                              onUpdateSelectivePoint(
                                activeSelectivePoint.id,
                                { mode: 'manual' },
                                'Selective: Manual Radial'
                              )
                            }
                          >
                            Manual (Radial)
                          </button>
                        </div>

                        <SliderControl
                          label="Radius"
                          hint="AREA SIZE"
                          value={activeSelectivePoint.radius}
                          min={10}
                          max={85}
                          onChange={(v) =>
                            onUpdateSelectivePoint(
                              activeSelectivePoint.id,
                              { radius: v },
                              `Selective Radius ${v}`
                            )
                          }
                          onReset={() =>
                            onUpdateSelectivePoint(
                              activeSelectivePoint.id,
                              { radius: 32 },
                              'Selective Radius 32'
                            )
                          }
                        />
                        <SliderControl
                          label="Local Brightness"
                          value={activeSelectivePoint.brightness}
                          min={-100}
                          max={100}
                          bipolar
                          onChange={(v) =>
                            onUpdateSelectivePoint(
                              activeSelectivePoint.id,
                              { brightness: v },
                              `Selective Brightness ${v}`
                            )
                          }
                          onReset={() =>
                            onUpdateSelectivePoint(
                              activeSelectivePoint.id,
                              { brightness: 0 },
                              'Selective Brightness 0'
                            )
                          }
                        />
                        <SliderControl
                          label="Local Contrast"
                          value={activeSelectivePoint.contrast}
                          min={-100}
                          max={100}
                          bipolar
                          onChange={(v) =>
                            onUpdateSelectivePoint(
                              activeSelectivePoint.id,
                              { contrast: v },
                              `Selective Contrast ${v}`
                            )
                          }
                          onReset={() =>
                            onUpdateSelectivePoint(
                              activeSelectivePoint.id,
                              { contrast: 0 },
                              'Selective Contrast 0'
                            )
                          }
                        />
                        <SliderControl
                          label="Local Saturation"
                          value={activeSelectivePoint.saturation}
                          min={-100}
                          max={100}
                          bipolar
                          onChange={(v) =>
                            onUpdateSelectivePoint(
                              activeSelectivePoint.id,
                              { saturation: v },
                              `Selective Saturation ${v}`
                            )
                          }
                          onReset={() =>
                            onUpdateSelectivePoint(
                              activeSelectivePoint.id,
                              { saturation: 0 },
                              'Selective Saturation 0'
                            )
                          }
                        />
                        <SliderControl
                          label="Local Warmth"
                          value={activeSelectivePoint.warmth}
                          min={-100}
                          max={100}
                          bipolar
                          onChange={(v) =>
                            onUpdateSelectivePoint(
                              activeSelectivePoint.id,
                              { warmth: v },
                              `Selective Warmth ${v}`
                            )
                          }
                          onReset={() =>
                            onUpdateSelectivePoint(
                              activeSelectivePoint.id,
                              { warmth: 0 },
                              'Selective Warmth 0'
                            )
                          }
                        />
                      </>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </section>

        {/* DETAIL (SHARPEN & MICRO-CLARITY) */}
        <section className={`panel-section ${mobileTab === 'desynth' ? 'mobile-visible' : 'mobile-hidden'}`}>
          <div className="collapsible-block">
            <button
              type="button"
              className="collapsible-trigger"
              onClick={() => setDetailExpanded((v) => !v)}
              aria-expanded={detailExpanded}
            >
              <span className="section-title-group">
                <Sparkles size={13} />
                <span>Detail</span>
              </span>
              {detailExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>

            {detailExpanded && (
              <div className="collapsible-body">
                <SliderControl
                  label="Sharpen"
                  hint="EDGE CRISPNESS"
                  value={adjustments.sharpen}
                  min={0}
                  max={100}
                  onChange={(v) => onUpdateAdjustment('sharpen', v)}
                  onReset={() => onUpdateAdjustment('sharpen', 0)}
                />
                <SliderControl
                  label="Detail"
                  hint="CLARITY (- SOFT / + CRISP)"
                  value={adjustments.detail}
                  min={-100}
                  max={100}
                  bipolar
                  onChange={(v) => onUpdateAdjustment('detail', v)}
                  onReset={() => onUpdateAdjustment('detail', 0)}
                />
              </div>
            )}
          </div>
        </section>

        {/* DE-SYNTHETIC / GROUNDED */}
        <section className={`panel-section ${mobileTab === 'desynth' ? 'mobile-visible' : 'mobile-hidden'}`}>
          <div className="collapsible-block">
            <button
              type="button"
              className="collapsible-trigger"
              onClick={() => setDesynthExpanded((v) => !v)}
              aria-expanded={desynthExpanded}
            >
              <span className="section-title-group">
                <Wand2 size={13} />
                <span>Grounded / De-Synthetic</span>
              </span>
              {desynthExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>

            {desynthExpanded && (
              <div className="collapsible-body">
                <SliderControl
                  label="Softness"
                  hint="GLOBAL EDGE TAME"
                  value={adjustments.softness}
                  min={0}
                  max={100}
                  onChange={(v) => onUpdateAdjustment('softness', v)}
                  onReset={() => onUpdateAdjustment('softness', 0)}
                />
                <SliderControl
                  label="Grain"
                  hint={adjustments.grainMono >= 0.5 ? 'MONO LUMINA' : '35MM FILM'}
                  value={adjustments.grain}
                  min={0}
                  max={100}
                  onChange={(v) => onUpdateAdjustment('grain', v)}
                  onReset={() => onUpdateAdjustment('grain', 0)}
                />
                <div className="toggle-pill-row" style={{ display: 'flex', gap: '6px', marginTop: '-4px', marginBottom: '6px' }}>
                  <button
                    type="button"
                    className={`btn btn-ghost ${adjustments.grainMono < 0.5 ? 'is-active' : ''}`}
                    style={{ flex: 1, fontSize: '10px', padding: '4px 6px' }}
                    onClick={() => onUpdateAdjustment('grainMono', 0)}
                  >
                    Color Film
                  </button>
                  <button
                    type="button"
                    className={`btn btn-ghost ${adjustments.grainMono >= 0.5 ? 'is-active' : ''}`}
                    style={{ flex: 1, fontSize: '10px', padding: '4px 6px' }}
                    onClick={() => onUpdateAdjustment('grainMono', 1)}
                  >
                    Mono (Non-Color)
                  </button>
                </div>
                <SliderControl
                  label="Grain Size"
                  hint="FINE ↔ MEDIUM"
                  value={adjustments.grainSize}
                  min={0}
                  max={100}
                  onChange={(v) => onUpdateAdjustment('grainSize', v)}
                  onReset={() => onUpdateAdjustment('grainSize', 20)}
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
              </div>
            )}
          </div>
        </section>
      </div>
    </aside>
  );
};
