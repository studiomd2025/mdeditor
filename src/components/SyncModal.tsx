import React, { useRef, useState } from 'react';
import {
  Check,
  Clock,
  CloudOff,
  Copy,
  Download,
  HardDrive,
  Link2,
  Save,
  Smartphone,
  Upload,
  Wifi,
  X,
} from 'lucide-react';
import { QueuedSyncMeta } from '../sync/offlineStore';

interface SyncModalProps {
  isOpen: boolean;
  isOnline: boolean;
  queuedSync: QueuedSyncMeta | null;
  uploadedPhotoCount: number;
  customPresetCount: number;
  onClose: () => void;
  onSavePreset: (name: string, description: string) => Promise<unknown>;
  onExportJson: () => string;
  onImportJson: (raw: string) => Promise<number>;
  onGenerateHandoff: (includePhotos: boolean) => Promise<{
    code: string;
    mode: 'cloud' | 'portable';
    uploadedPhotos: number;
    photoWarning?: string;
  }>;
  onQueueSync: (includePhotos: boolean) => Promise<void>;
  onClearQueuedSync: () => Promise<void>;
  onLoadHandoff: (codeOrToken: string) => Promise<{ presetCount: number; photoCount: number }>;
}

export const SyncModal: React.FC<SyncModalProps> = ({
  isOpen,
  isOnline,
  queuedSync,
  uploadedPhotoCount,
  customPresetCount,
  onClose,
  onSavePreset,
  onExportJson,
  onImportJson,
  onGenerateHandoff,
  onQueueSync,
  onClearQueuedSync,
  onLoadHandoff,
}) => {
  const [presetName, setPresetName] = useState('');
  const [presetDesc, setPresetDesc] = useState('');

  const [includePhotos, setIncludePhotos] = useState(true);
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [generatedMode, setGeneratedMode] = useState<'cloud' | 'portable' | null>(null);
  const [incomingCode, setIncomingCode] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isLoadingCode, setIsLoadingCode] = useState(false);

  const [pasteJson, setPasteJson] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const copyText = async (text: string, key: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setFeedback(msg);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setFeedback('Clipboard access unavailable — copy manually from the box.');
    }
  };

  const handleSavePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim()) return;
    await onSavePreset(presetName, presetDesc);
    setFeedback(`Saved "${presetName.trim()}" to your Looks.`);
    setPresetName('');
    setPresetDesc('');
  };

  const handleGenerate = async (forcePhotos?: boolean) => {
    setIsGenerating(true);
    try {
      const usePhotos = forcePhotos ?? includePhotos;
      const res = await onGenerateHandoff(usePhotos);
      setGeneratedCode(res.code);
      setGeneratedMode(res.mode);
      if (queuedSync) {
        await onClearQueuedSync();
      }
      if (res.photoWarning) {
        setFeedback(`Code ${res.code} ready (photos skipped: ${res.photoWarning}).`);
      } else if (res.mode === 'cloud') {
        const photoMsg =
          res.uploadedPhotos > 0 ? ` + ${res.uploadedPhotos} photo(s)` : '';
        setFeedback(`Sync Code ${res.code} ready (recipes, progress${photoMsg})!`);
      } else {
        setFeedback('Generated offline-portable Sync Code (recipes & progress).');
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to generate sync code.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleQueueOffline = async () => {
    await onQueueSync(includePhotos);
    setFeedback('Sync queued! When internet returns, open Sync and click "Publish Queued Sync Now".');
  };

  const handleApplyIncoming = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incomingCode.trim()) return;
    setIsLoadingCode(true);
    try {
      const raw = incomingCode.trim();
      const urlMatch = raw.match(/[?&]sync=([^&]+)/);
      const code = urlMatch ? decodeURIComponent(urlMatch[1]) : raw;
      const { presetCount, photoCount } = await onLoadHandoff(code);
      setIncomingCode('');
      setFeedback(
        `Loaded ${photoCount > 0 ? `${photoCount} photo(s), ` : ''}${presetCount} custom look(s) & active edits!`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not load sync code.');
    } finally {
      setIsLoadingCode(false);
    }
  };

  const handleDownloadJson = () => {
    const json = onExportJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `md-editor-recipes-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback('Exported presets & edit state JSON.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const count = await onImportJson(text);
      setFeedback(`Imported ${count} preset(s) successfully.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to import JSON.');
    }
    e.target.value = '';
  };

  const handleImportPaste = async () => {
    if (!pasteJson.trim()) return;
    try {
      const count = await onImportJson(pasteJson);
      setPasteJson('');
      setFeedback(`Imported ${count} preset(s) from pasted JSON.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Invalid JSON recipe.');
    }
  };

  const directSyncUrl = generatedCode
    ? `${window.location.origin}/?sync=${encodeURIComponent(generatedCode)}`
    : null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Offline Workspace &amp; Device Handoff</h3>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body sync-modal-body">
          {feedback && <div className="status-banner">{feedback}</div>}

          {/* Offline Storage & Connection Status */}
          <div className="sync-card">
            <div className="cloud-header">
              <h4>
                <HardDrive size={15} />
                <span>Local Offline Workspace</span>
              </h4>
              <span className={`sync-pill ${isOnline ? 'status-synced' : 'status-offline'}`}>
                {isOnline ? (
                  <>
                    <Wifi size={10} /> ONLINE
                  </>
                ) : (
                  <>
                    <CloudOff size={10} /> OFFLINE
                  </>
                )}
              </span>
            </div>
            <p className="field-note">
              Saved on this device: <strong>{uploadedPhotoCount}</strong> uploaded photo(s),{' '}
              <strong>{customPresetCount}</strong> custom look(s), and your active slider progress. Everything works and persists without internet.
            </p>

            {queuedSync && (
              <div className="queued-banner">
                <div className="queued-banner-text">
                  <Clock size={14} />
                  <span>
                    Sync queued ({new Date(queuedSync.queuedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                  </span>
                </div>
                <div className="action-row">
                  {isOnline && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={isGenerating}
                      onClick={() => void handleGenerate(queuedSync.includePhotos)}
                    >
                      <Link2 size={13} />
                      <span>{isGenerating ? 'Syncing…' : 'Publish Queued Sync Now'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => void onClearQueuedSync()}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Zero-Login Instant Device Handoff (Photos + Recipes + Progress) */}
          <div className="sync-card">
            <div className="cloud-header">
              <h4>
                <Smartphone size={15} />
                <span>Instant Device Handoff (No Login Needed)</span>
              </h4>
            </div>
            <p className="field-note">
              {isOnline
                ? 'Sends your uploaded photos, custom looks, and current slider progress to another device via a short Sync Code or Direct Link.'
                : 'You are currently offline. Queue your sync for when internet returns, or generate an offline portable MD1: recipe code.'}
            </p>

            {uploadedPhotoCount > 0 && (
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={includePhotos}
                  onChange={(e) => setIncludePhotos(e.target.checked)}
                />
                <span>
                  Include {uploadedPhotoCount} uploaded photo{uploadedPhotoCount > 1 ? 's' : ''} in handoff
                </span>
              </label>
            )}

            <div className="action-row">
              {isOnline ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={isGenerating}
                  onClick={() => void handleGenerate()}
                >
                  <Link2 size={14} />
                  <span>{isGenerating ? 'Packaging & Uploading…' : 'Generate Sync Code & Link'}</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void handleQueueOffline()}
                  >
                    <Clock size={14} />
                    <span>Queue Sync for When Online</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={isGenerating}
                    onClick={() => void handleGenerate(false)}
                  >
                    <Link2 size={14} />
                    <span>Offline Recipe Code (MD1:)</span>
                  </button>
                </>
              )}
            </div>

            {generatedCode && directSyncUrl && (
              <div className="handoff-box">
                <div className="handoff-row">
                  <span className="handoff-label">
                    {generatedMode === 'cloud' ? 'SYNC CODE' : 'PORTABLE CODE'}
                  </span>
                  <code className="handoff-code">{generatedCode}</code>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => void copyText(generatedCode, 'code', 'Sync code copied!')}
                  >
                    {copiedKey === 'code' ? <Check size={13} /> : <Copy size={13} />}
                    <span>Copy Code</span>
                  </button>
                </div>

                <div className="handoff-row">
                  <span className="handoff-label">DIRECT LINK</span>
                  <input
                    type="text"
                    readOnly
                    value={directSyncUrl}
                    onFocus={(e) => e.currentTarget.select()}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => void copyText(directSyncUrl, 'link', 'Direct sync link copied!')}
                  >
                    {copiedKey === 'link' ? <Check size={13} /> : <Copy size={13} />}
                    <span>Copy Link</span>
                  </button>
                </div>
              </div>
            )}

            <form className="inline-inputs" onSubmit={(e) => void handleApplyIncoming(e)}>
              <input
                type="text"
                placeholder="Paste Sync Code (MD-XXXX-XX), MD1: token, or ?sync= link"
                value={incomingCode}
                onChange={(e) => setIncomingCode(e.target.value)}
              />
              <button
                type="submit"
                className="btn btn-secondary"
                disabled={!incomingCode.trim() || isLoadingCode}
              >
                {isLoadingCode ? 'Loading…' : 'Load Code'}
              </button>
            </form>
          </div>

          {/* Save Current Grade as Preset */}
          <form className="sync-card" onSubmit={(e) => void handleSavePreset(e)}>
            <h4>Save Current Look as Custom Preset</h4>
            <div className="inline-inputs">
              <input
                type="text"
                placeholder="Look name (e.g. Tokyo 1995)"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                required
              />
              <input
                type="text"
                placeholder="Short note (optional)"
                value={presetDesc}
                onChange={(e) => setPresetDesc(e.target.value)}
              />
              <button type="submit" className="btn btn-primary">
                <Save size={14} />
                <span>Save</span>
              </button>
            </div>
          </form>

          {/* JSON Export / Import Fallback */}
          <div className="sync-card">
            <h4>Portable JSON Recipes (Local Backup)</h4>
            <div className="action-row">
              <button type="button" className="btn btn-secondary" onClick={handleDownloadJson}>
                <Download size={14} />
                <span>Export .json</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void copyText(onExportJson(), 'json', 'Recipe JSON copied!')}
              >
                {copiedKey === 'json' ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedKey === 'json' ? 'Copied!' : 'Copy JSON'}</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={14} />
                <span>Import .json</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(e) => void handleImportFile(e)}
              />
            </div>

            <div className="paste-row">
              <textarea
                rows={2}
                placeholder="Or paste an MD Editor recipe JSON here..."
                value={pasteJson}
                onChange={(e) => setPasteJson(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-ghost"
                disabled={!pasteJson.trim()}
                onClick={() => void handleImportPaste()}
              >
                Load JSON
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
