// SettingsModal - VoiceED
// Theme/settings modal component matching base implementation

'use client';

import { useBlockingLoading } from '@/components/shared/GlobalLoading';
import { authFetch } from '@/lib/authFetch';
import { useState, useEffect, useRef } from 'react';
import { useAuthContext } from '@/context/AuthContext';
import styles from './SettingsModal.module.css';

const ACCENTS = [
  ['blue', 'Blue', '#00d4ff'],
  ['purple', 'Purple', '#9933ff'],
  ['red', 'Red', '#ff3333'],
  ['green', 'Green', '#33ff33'],
  ['orange', 'Orange', '#ff9933'],
  ['pink', 'Pink', '#ff66cc'],
];

export function SettingsModal({ isOpen, onClose }) {
  const { currentUser, updateProfile } = useAuthContext();
  const [settings, setSettings] = useState({
    color: 'blue',
  });
  // Color picked in the modal; only applied when the user clicks Save Settings.
  const [selected, setSelected] = useState('blue');
  const closeButton = useRef(null);

  const applySettings = (newSettings) => {
    // Remove all existing color themes
    document.body.classList.remove(
      'blue-theme',
      'purple-theme',
      'red-theme',
      'green-theme',
      'orange-theme',
      'pink-theme'
    );
    if (newSettings.color) {
      document.body.classList.add(`${newSettings.color}-theme`);
    } else {
      document.body.classList.add('blue-theme');
    }
  };

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useBlockingLoading(saving && Boolean(currentUser));
  const saveSettings = async (changes) => {
    if (saving) return false;
    const updated = { ...settings, ...changes };
    setError('');
    setSaving(true);
    try {
      if (currentUser) {
        const response = await authFetch(
          `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1'}/auth/me`,
          {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${localStorage.getItem('access_token')}`,
            },
            body: JSON.stringify({ theme: updated.color }),
          }
        );
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(
            typeof body.detail === 'string' ? body.detail : 'Unable to save settings'
          );
        }
        const profile = await response.json();
        updateProfile(profile);
        updated.color = profile.theme;
      }
      setSettings(updated);
      setSelected(updated.color);
      applySettings(updated);
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (selected === settings.color) {
      onClose();
      return;
    }
    if (await saveSettings({ color: selected })) onClose();
  };

  useEffect(() => {
    const loaded = { color: currentUser?.theme || 'blue' };
    setSettings(loaded);
    setSelected(loaded.color);
    applySettings(loaded);
  }, [currentUser?.id, currentUser?.theme]);

  // Reopening the modal discards any unsaved pick and shows the active theme.
  useEffect(() => {
    if (isOpen) {
      setSelected(settings.color);
      setError('');
    }
  }, [isOpen, settings.color]);

  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [isOpen]);

  const handleDialogKeys = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    } else if (event.key === 'Tab') {
      const controls = event.currentTarget.querySelectorAll(
        'button:not(:disabled), input[type="radio"]:checked:not(:disabled)'
      );
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div
      id="settingsModal"
      className={'modal ' + (isOpen ? 'show' : '')}
      onClick={onClose}
    >
      <div className="modal-content settings-dialog" role="dialog" aria-modal="true" aria-labelledby="theme-settings-title" onClick={(e) => e.stopPropagation()} onKeyDown={handleDialogKeys}>
        <button
          type="button"
          className="modal-close-btn"
          aria-label="Close settings"
          ref={closeButton}
          onClick={onClose}
        >
          <span aria-hidden="true">&times;</span>
        </button>
        <h2 id="theme-settings-title">Settings</h2>
        <div className="settings-content">
          {error && <p className="error-message" role="alert">{error}</p>}
          <div className="setting-group">
            <h3 id="accent-color-title">Accent color</h3>
            <div className={styles.swatches} role="radiogroup" aria-labelledby="accent-color-title">
              {ACCENTS.map(([value, label, color]) => (
                <label className={styles.swatch} key={value} style={{ '--swatch': color }}>
                  <input
                    type="radio"
                    name="color"
                    value={value}
                    disabled={saving}
                    checked={selected === value}
                    onChange={() => setSelected(value)}
                  />
                  <span className={styles.dot} aria-hidden="true" />
                  <span className={styles.name}>{label}</span>
                </label>
              ))}
            </div>
          </div>

          <button
            disabled={saving}
            type="button"
            className="save-settings-btn"
            onClick={handleSave}
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default SettingsModal;
