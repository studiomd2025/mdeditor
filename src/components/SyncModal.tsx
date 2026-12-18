import React, { useRef, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Download,
  KeyRound,
  Link2,
  LogOut,
  RefreshCw,
  Save,
  Smartphone,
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
  onGenerateSyncCode: () => Promise<{ code: string; mode: 'cloud' | 'portable' }>;
  onApplySyncCode: (codeOrToken: string) => Promise<number>;
  onRequestSignIn: (email: string) => Promise<void>;
  onPasswordSignIn: (email: string, password: string) => Promise<void>;
  onPasswordSignUp: (email: string, password: string) => Promise<boolean>;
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
  onGenerateSyncCode,
  onApplySyncCode,
  onRequestSignIn,
  onPasswordSignIn,
  onPasswordSignUp,
  onSignOut,
  onSyncNow,
}) => {
  const [presetName, setPresetName] = useState('');
  const [presetDesc, setPresetDesc] = useState('');

  const [authTab, setAuthTab] = useState<'password' | 'magic'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [generatedMode, setGeneratedMode] = useState<'cloud' | 'portable' | null>(null);
  const [incomingCode, setIncomingCode] = useState('');
  const [isGeneratingCode, setIsGeneratingCode] = useState(false);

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

  const handleGenerateCode = async () => {
    setIsGeneratingCode(true);
    try {
      const res = await onGenerateSyncCode();
      setGeneratedCode(res.code);
      setGeneratedMode(res.mode);
      setFeedback(
        res.mode === 'cloud'
          ? `Sync Code ${res.code} ready — open the link or paste the code on your phone.`
          : 'Generated portable Sync Code (run updated schema.sql for short 8-char codes).'
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to generate sync code.');
    } finally {
      setIsGeneratingCode(false);
    }
  };

  const handleApplyIncomingCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incomingCode.trim()) return;
    try {
      const raw = incomingCode.trim();
      // Support pasting either the code OR the full ?sync=... URL
      const urlMatch = raw.match(/[?&]sync=([^&]+)/);
      const code = urlMatch ? decodeURIComponent(urlMatch[1]) : raw;
      const count = await onApplySyncCode(code);
      setIncomingCode('');
      setFeedback(`Loaded device state (${count} custom preset(s))!`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not load sync code.');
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

  const handleMagicLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    try {
      await onRequestSignIn(email.trim());
      setFeedback(`Check ${email.trim()} for your magic sign-in link.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to send sign-in link.');
    }
  };

  const handlePasswordSubmit = async (mode: 'signin' | 'signup') => {
    if (!email.trim() || !password) return;
    try {
      if (mode === 'signin') {
        await onPasswordSignIn(email.trim(), password);
        setFeedback('Signed in! Syncing presets and state…');
      } else {
        const immediate = await onPasswordSignUp(email.trim(), password);
        setFeedback(
          immediate
            ? 'Account created and signed in!'
            : `Account created — check ${email.trim()} once to confirm.`
        );
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Authentication failed.');
    }
  };

  const directSyncUrl = generatedCode
    ? `${window.location.origin}/?sync=${encodeURIComponent(generatedCode)}`
    : null;

  const isMissingTableError =
    syncStatus === 'error' &&
    Boolean(syncMessage && /relation|does not exist|schema|404/i.test(syncMessage));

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

          {/* Instant Sync Code & Direct Mobile/PWA Link */}
          <div className="sync-card">
            <div className="cloud-header">
              <h4>
                <Smartphone size={15} />
                <span>Instant Device Handoff (Sync Code &amp; Link)</span>
              </h4>
            </div>
            <p className="field-note">
              Generate a Sync Code or direct link here, then open it on your phone (launches the installed PWA on Android) or paste the code below to continue right where you left off — no inbox check required.
            </p>

            <div className="action-row">
              <button
                type="button"
                className="btn btn-primary"
                disabled={isGeneratingCode}
                onClick={() => void handleGenerateCode()}
              >
                <Link2 size={14} />
                <span>{isGeneratingCode ? 'Generating…' : 'Generate Sync Code & Link'}</span>
              </button>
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

            <form className="inline-inputs" onSubmit={(e) => void handleApplyIncomingCode(e)}>
              <input
                type="text"
                placeholder="Paste Sync Code (e.g. MD-7K4P-92) or ?sync= link"
                value={incomingCode}
                onChange={(e) => setIncomingCode(e.target.value)}
              />
              <button type="submit" className="btn btn-secondary" disabled={!incomingCode.trim()}>
                Load Code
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

          {/* Optional Cloud Sync via Supabase */}
          <div className="sync-card">
            <div className="cloud-header">
              <h4>
                <Cloud size={15} />
                <span>Cloud Sync (Supabase Account)</span>
              </h4>
              <span className={`sync-pill status-${syncStatus}`}>
                {cloudUser ? `${syncStatus.toUpperCase()}` : 'LOCAL ONLY'}
              </span>
            </div>

            {!cloudAvailable ? (
              <p className="field-note">
                Running in local mode. Add <code>VITE_SUPABASE_URL</code> and{' '}
                <code>VITE_SUPABASE_ANON_KEY</code> and run <code>supabase/schema.sql</code> to enable account sync.
              </p>
            ) : cloudUser ? (
              <div className="cloud-signed-in">
                <div className="cloud-status-text">
                  <p className="field-note">
                    Signed in as <strong>{cloudUser.email}</strong>.{' '}
                    {syncMessage || 'Presets & edit state sync automatically.'}
                  </p>
                  {isMissingTableError && (
                    <p className="field-note error-hint">
                      Tables not found in Supabase yet — paste and run <code>supabase/schema.sql</code> in your Supabase SQL Editor, then click <strong>Sync Now</strong>.
                    </p>
                  )}
                </div>
                <div className="action-row">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={syncStatus === 'syncing'}
                    onClick={() => void onSyncNow()}
                  >
                    <RefreshCw size={14} />
                    <span>{syncStatus === 'syncing' ? 'Syncing…' : 'Sync Now'}</span>
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => void onSignOut()}>
                    <LogOut size={14} />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="auth-block">
                <div className="segmented-row">
                  <button
                    type="button"
                    className={`seg-btn ${authTab === 'password' ? 'is-active' : ''}`}
                    onClick={() => setAuthTab('password')}
                  >
                    <KeyRound size={12} /> Password (No Email Check)
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${authTab === 'magic' ? 'is-active' : ''}`}
                    onClick={() => setAuthTab('magic')}
                  >
                    Magic Link (Email)
                  </button>
                </div>

                {authTab === 'password' ? (
                  <div className="inline-inputs">
                    <input
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                    <input
                      type="password"
                      placeholder="Password (min 6 chars)"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => void handlePasswordSubmit('signin')}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => void handlePasswordSubmit('signup')}
                    >
                      Create Account
                    </button>
                  </div>
                ) : (
                  <form className="inline-inputs" onSubmit={(e) => void handleMagicLogin(e)}>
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
            )}
          </div>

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
