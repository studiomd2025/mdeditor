import React, { useRef, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Download,
  LogOut,
  RefreshCw,
  Save,
  Upload,
  X,
} from 'lucide-react';
import { CloudUser, SyncStatus } from '../types/editor';

interface SyncModalProps {
  isOpen: boolean;
  cloudAvailable: boolean;
  cloudUser: CloudUser | null;
  syncStatus: SyncStatus;
  syncMessage: string | null;
  onClose: () => void;
  onSavePreset: (name: string, description: string) => Promise<unknown>;
  onExportJson: () => string;
  onImportJson: (raw: string) => Promise<number>;
  onRequestSignIn: (email: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSyncNow: () => Promise<void>;
}

export const SyncModal: React.FC<SyncModalProps> = ({
  isOpen,
  cloudAvailable,
  cloudUser,
  syncStatus,
  syncMessage,
  onClose,
  onSavePreset,
  onExportJson,
  onImportJson,
  onRequestSignIn,
  onSignOut,
  onSyncNow,
}) => {
  const [presetName, setPresetName] = useState('');
  const [presetDesc, setPresetDesc] = useState('');
  const [email, setEmail] = useState('');
  const [pasteJson, setPasteJson] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleSavePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim()) return;
    await onSavePreset(presetName, presetDesc);
    setFeedback(`Saved "${presetName.trim()}" to your Looks.`);
    setPresetName('');
    setPresetDesc('');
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

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(onExportJson());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setFeedback('Clipboard access unavailable — use Download JSON instead.');
    }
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

  const handleCloudLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    try {
      await onRequestSignIn(email.trim());
      setFeedback(`Check ${email.trim()} for your magic sign-in link.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to send sign-in link.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Presets &amp; Cross-Device Sync</h3>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body sync-modal-body">
          {feedback && <div className="status-banner">{feedback}</div>}

          {/* Save Current Grade as Preset */}
          <form className="sync-card" onSubmit={handleSavePreset}>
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
            <h4>Portable JSON Recipes (Local Backup &amp; Transfer)</h4>
            <p className="field-note">
              Your presets and current edit state auto-save locally in this browser. Export or paste JSON to move recipes between mobile and desktop anytime.
            </p>
            <div className="action-row">
              <button type="button" className="btn btn-secondary" onClick={handleDownloadJson}>
                <Download size={14} />
                <span>Export .json</span>
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleCopyJson}>
                {copied ? <Check size={14} /> : <Copy size={14} />}
                <span>{copied ? 'Copied!' : 'Copy JSON'}</span>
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
                onChange={handleImportFile}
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
                onClick={handleImportPaste}
              >
                Load JSON
              </button>
            </div>
          </div>

          {/* Optional Cloud Sync via Supabase */}
          <div className="sync-card">
            <div className="cloud-header">
              <h4>
                <Cloud size={15} />
                <span>Cloud Sync (Supabase)</span>
              </h4>
              <span className={`sync-pill status-${syncStatus}`}>
                {cloudUser ? `${syncStatus.toUpperCase()}` : 'LOCAL ONLY'}
              </span>
            </div>

            {!cloudAvailable ? (
              <p className="field-note">
                Running in instant local mode. To enable automatic cloud sync across devices, add{' '}
                <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to <code>.env</code>{' '}
                and run <code>supabase/schema.sql</code>.
              </p>
            ) : cloudUser ? (
              <div className="cloud-signed-in">
                <p className="field-note">
                  Signed in as <strong>{cloudUser.email}</strong>. {syncMessage || 'Presets & edit state sync automatically.'}
                </p>
                <div className="action-row">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={syncStatus === 'syncing'}
                    onClick={onSyncNow}
                  >
                    <RefreshCw size={14} />
                    <span>{syncStatus === 'syncing' ? 'Syncing…' : 'Sync Now'}</span>
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={onSignOut}>
                    <LogOut size={14} />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            ) : (
              <form className="inline-inputs" onSubmit={handleCloudLogin}>
                <input
                  type="email"
                  placeholder="you@example.com for magic sign-in link"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
                <button type="submit" className="btn btn-secondary">
                  Send Magic Link
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
