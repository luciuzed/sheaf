'use client';

import { Search, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { SearchHit } from '../../server/src/search/index.js';
import { searchPages } from '../lib/client-api';
import { docUrl } from '../lib/content';

function SearchResults({ hits, close }: { hits: SearchHit[]; close: () => void }) {
  return (
    <ul className="search-results">
      {hits.map(hit => (
        <li key={hit.path.join('/')}>
          <Link href={docUrl(hit.path, hit.anchor)} onNavigate={close}>
            <strong>{hit.title}</strong>
            <small>{hit.location.join(' / ')}</small>
            <span>
              {hit.snippet.map((part, index) => part.match ? <mark key={index}>{part.text}</mark> : part.text)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function HeaderSearch() {
  const field = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [status, setStatus] = useState('');

  function changeQuery(value: string) {
    setQuery(value);
    setHits([]);
    setStatus(value.trim() ? 'Searching...' : '');
  }

  function close() {
    changeQuery('');
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  function clear() {
    if (!query) return close();
    changeQuery('');
    field.current?.focus();
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (!event.ctrlKey && !event.metaKey) return;
      if (event.key.toLowerCase() !== 'k' || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      field.current?.focus();
      field.current?.select();
    }

    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);

  useEffect(() => {
    const text = query.trim();
    if (!text) return;

    const controller = new AbortController();
    const { signal } = controller;
    async function search() {
      try {
        const results = await searchPages(text, signal);
        if (signal.aborted) return;
        setHits(results);
        setStatus(results.length ? '' : 'No matching pages.');
      } catch (error) {
        if (signal.aborted) return;
        setStatus(error instanceof Error ? error.message : 'Could not search the library.');
      }
    }

    const timer = window.setTimeout(search, 150);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  function navigate(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }

    if (!hits.length) return;
    const links = event.currentTarget.querySelectorAll<HTMLAnchorElement>('.search-results a');
    if (event.key === 'Enter' && event.target === field.current) {
      event.preventDefault();
      links[0]?.click();
      return;
    }

    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const items = [field.current, ...links];
    const current = items.findIndex(item => item === event.target);
    if (current < 0) return;
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const next = items[current + step];
    if (next) {
      event.preventDefault();
      next.focus();
    }
  }

  return (
    <div className="header-search" role="search" onKeyDown={navigate}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) changeQuery('');
      }}>
      <label className="search-field">
        <Search size={17} aria-hidden />
        <input ref={field} type="search" aria-label="Search documentation" placeholder="Search"
          autoComplete="off" maxLength={200} value={query} onChange={event => changeQuery(event.target.value)} />
        {!query && <kbd>Ctrl K</kbd>}
      </label>
      <button type="button" className="search-clear" aria-label={query ? 'Clear search' : 'Close search'}
        onMouseDown={event => event.preventDefault()} onClick={clear}>
        <X size={16} aria-hidden />
      </button>
      {query.trim() && (
        <div className="search-panel">
          {status && <p className="muted" role="status">{status}</p>}
          {hits.length > 0 && <SearchResults hits={hits} close={close} />}
        </div>
      )}
    </div>
  );
}
