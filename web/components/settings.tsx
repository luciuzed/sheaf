'use client';

import { Check, Moon, Settings, Sun, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { appearanceFrom, colors } from '../lib/appearance';
import { LibraryFolder } from './library-folder';
import { signOut } from '../lib/client-api';

export function SettingsButton() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [isOpen, setOpen] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const [appearance, setAppearance] = useState(() => appearanceFrom({}));
  const { theme, palette, accent } = appearance;

  useEffect(() => {
    const system = window.matchMedia('(prefers-color-scheme: light)');

    function syncTheme() {
      const data = document.documentElement.dataset;
      if (data.followSystem !== 'true') return;
      data.theme = system.matches ? 'light' : 'dark';
      setAppearance(appearanceFrom(data));
    }

    system.addEventListener('change', syncTheme);
    return () => system.removeEventListener('change', syncTheme);
  }, []);

  async function logout() {
    try {
      await signOut();
      window.location.replace('/login');
    } catch {
      setLogoutError(true);
    }
  }

  function open() {
    setLogoutError(false);
    setAppearance(appearanceFrom(document.documentElement.dataset));
    setOpen(true);
    dialog.current?.showModal();
  }

  function choose(key: 'theme' | 'palette' | 'accent', value: string) {
    const data = document.documentElement.dataset;
    if (key === 'theme') delete data.followSystem;
    data[key] = value;
    setAppearance(appearanceFrom(data));

    try {
      localStorage.setItem('sheaf-' + key, value);
    } catch {
      // Private browsing can limit changes to this tab.
    }
  }

  return (
    <>
      <button className="icon-button" type="button" title="Settings" aria-label="Settings"
        aria-haspopup="dialog" onClick={open}>
        <Settings size={18} aria-hidden />
      </button>
      <dialog ref={dialog} className="dialog settings" aria-labelledby="settings-title" onClose={() => setOpen(false)}
        onClick={event => {
          if (event.target === dialog.current) dialog.current.close();
        }}>
        <div className="settings-body">
          <div className="settings-heading">
            <h2 id="settings-title">Settings</h2>
            <button className="icon-button" type="button" aria-label="Close settings" onClick={() => dialog.current?.close()}>
              <X size={19} aria-hidden />
            </button>
          </div>

          <fieldset>
            <legend>Appearance</legend>
            <div className="mode-options">
              <button type="button" aria-pressed={theme === 'light'} onClick={() => choose('theme', 'light')}>
                <Sun size={16} aria-hidden />Light
              </button>
              <button type="button" aria-pressed={theme === 'dark'} onClick={() => choose('theme', 'dark')}>
                <Moon size={16} aria-hidden />Dark
              </button>
            </div>
          </fieldset>

          <fieldset>
            <legend>Theme</legend>
            <div className="theme-options">
              {['mono', 'accent'].map(value => (
                <button type="button" key={value} aria-pressed={palette === value} onClick={() => choose('palette', value)}>
                  <span className={'theme-sample ' + value} aria-hidden><i /><i /><i /></span>
                  {value === 'mono' ? 'Monochrome' : 'Accent'}
                  {palette === value && <Check size={16} aria-hidden />}
                </button>
              ))}
            </div>
          </fieldset>

          {palette === 'accent' && (
            <fieldset>
              <legend>Primary color <span>{accent}</span></legend>
              <div className="color-swatches">
                {colors.map(color => (
                  <button type="button" key={color} data-accent={color} aria-label={color} title={color}
                    aria-pressed={accent === color} onClick={() => choose('accent', color)}>
                    {accent === color && <Check size={16} strokeWidth={3} aria-hidden />}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          {isOpen && <LibraryFolder close={() => dialog.current?.close()} />}
          <button type="button" className="button" onClick={logout}>Sign out</button>
          {logoutError && <p className="error" role="alert">Could not sign out. Please try again.</p>}
        </div>
      </dialog>
    </>
  );
}
