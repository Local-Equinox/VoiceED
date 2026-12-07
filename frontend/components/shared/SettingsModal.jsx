// SettingsModal - VoiceED
// Theme/settings modal component matching base implementation

'use client';

import { useBlockingLoading } from '@/components/shared/GlobalLoading';
import { authFetch } from '@/lib/authFetch';
import { useState, useEffect, useRef } from 'react';
import { useAuthContext } from '@/context/AuthContext';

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
            <h3>Select Color</h3>
            <div className="color-options">
              <label>
                <input
                  type="radio"
                  name="color"
                  disabled={saving}
                  value="blue"
                  checked={selected === 'blue'}
                  onChange={() => setSelected('blue')}
                />
                <span
                  className="color-preview"
                  style={{
                    background: 'linear-gradient(135deg, #0a0a0a, #1a1a2e)',
                    border: '2px solid #00d4ff',
                  }}
                ></span>
                <span>Blue</span>
              </label>
              <label>
                <input
                  type="radio"
                  name="color"
                  disabled={saving}
                  value="purple"
                  checked={selected === 'purple'}
                  onChange={() => setSelected('purple')}
                />
                <span
                  className="color-preview"
                  style={{
                    background: 'linear-gradient(135deg, #1a0033, #330066)',
                    border: '2px solid #9933ff',
                  }}
                ></span>
                <span>Purple</span>
              </label>
              <label>
                <input
                  type="radio"
                  name="color"
                  disabled={saving}
                  value="red"
                  checked={selected === 'red'}
                  onChange={() => setSelected('red')}
                />
                <span
                  className="color-preview"
                  style={{
                    background: 'linear-gradient(135deg, #330000, #660000)',
                    border: '2px solid #ff3333',
                  }}
                ></span>
                <span>Red</span>
              </label>
              <label>
                <input
                  type="radio"
                  name="color"
                  disabled={saving}
                  value="green"
                  checked={selected === 'green'}
                  onChange={() => setSelected('green')}
                />
                <span
                  className="color-preview"
                  style={{
                    background: 'linear-gradient(135deg, #003300, #006600)',
                    border: '2px solid #33ff33',
                  }}
                ></span>
                <span>Green</span>
              </label>
              <label>
                <input
                  type="radio"
                  name="color"
                  disabled={saving}
                  value="orange"
                  checked={selected === 'orange'}
                  onChange={() => setSelected('orange')}
                />
                <span
                  className="color-preview"
                  style={{
                    background: 'linear-gradient(135deg, #332200, #664400)',
                    border: '2px solid #ff9933',
                  }}
                ></span>
                <span>Orange</span>
              </label>
              <label>
                <input
                  type="radio"
                  name="color"
                  disabled={saving}
                  value="pink"
                  checked={selected === 'pink'}
                  onChange={() => setSelected('pink')}
                />
                <span
                  className="color-preview"
                  style={{
                    background: 'linear-gradient(135deg, #330033, #660066)',
                    border: '2px solid #ff66cc',
                  }}
                ></span>
                <span>Pink</span>
              </label>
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
