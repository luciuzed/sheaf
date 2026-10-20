'use client';

import { BookOpen, ChevronRight, Menu, Plus, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import type { TreeItem } from '../../server/src/storage/index.js';
import { docUrl, isOnPath } from '../lib/content';
import { HeaderSearch } from './search';
import { SettingsButton } from './settings';

type BranchProps = {
  items: TreeItem[];
  active: string;
};

function TreeBranch({ items, active }: BranchProps) {
  return (
    <ul className="tree-list">
      {items.map(item => (
        <TreeEntry key={item.slug} item={item} active={active} />
      ))}
    </ul>
  );
}

function TreeEntry({ item, active }: { item: TreeItem; active: string }) {
  const href = docUrl(item.path);
  const current = href === active;
  const hasChildren = item.kind === 'folder' && item.children.length > 0;
  const [open, setOpen] = useState(isOnPath(href, active));

  useEffect(() => {
    if (isOnPath(href, active)) setOpen(true);
  }, [href, active]);

  return (
    <li>
      <div className={current ? 'tree-row current' : 'tree-row'}>
        <Link href={href} aria-current={current ? 'page' : undefined}>
          {item.title}
        </Link>
        {hasChildren && (
          <button
            type="button"
            aria-expanded={open}
            aria-label={open ? `Collapse ${item.title}` : `Expand ${item.title}`}
            onClick={() => setOpen(!open)}
          >
            <ChevronRight size={15} aria-hidden />
          </button>
        )}
      </div>
      {hasChildren && open && <TreeBranch items={item.children} active={active} />}
    </li>
  );
}

function Sidebar({ items, active }: BranchProps) {
  return (
    <>
      <nav className="tree" aria-label="Documentation">
        {items.length > 0 && <TreeBranch items={items} active={active} />}
        {items.length === 0 && <p>No sections yet.</p>}
      </nav>
      <div className="sidebar-footer">
        <Link href="/guide" aria-current={active === '/guide' ? 'page' : undefined}>
          <BookOpen size={16} aria-hidden />
          Writing Guide
        </Link>
      </div>
    </>
  );
}

type ShellProps = {
  items: TreeItem[];
  readOnly: boolean;
  children: ReactNode;
};

function NewMenu() {
  const menu = useRef<HTMLDetailsElement>(null);

  function close() {
    if (menu.current) menu.current.open = false;
  }

  useEffect(() => {
    function closeOutside(event: MouseEvent) {
      if (event.target instanceof Node && !menu.current?.contains(event.target)) close();
    }

    document.addEventListener('click', closeOutside);
    return () => document.removeEventListener('click', closeOutside);
  }, []);

  return (
    <details className="new-menu" ref={menu} onKeyDown={event => {
      if (event.key !== 'Escape') return;
      close();
      menu.current?.querySelector('summary')?.focus();
    }}>
      <summary className="button primary" aria-label="New"><Plus size={17} aria-hidden /><span>New</span></summary>
      <div className="new-menu-panel" onClick={close}>
        <Link href="/new">New page</Link>
        <Link href="/new?mode=upload">Upload Markdown</Link>
        <Link href="/new?mode=folder">New section</Link>
      </div>
    </details>
  );
}

export function Shell({ items, readOnly, children }: ShellProps) {
  const active = usePathname();
  const drawer = useRef<HTMLDialogElement>(null);

  function closeMenu() {
    drawer.current?.close();
  }

  function handleDrawerClick(event: ReactMouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) return closeMenu();
    if (event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target instanceof Element && event.target.closest('a[href]')) closeMenu();
  }

  useEffect(closeMenu, [active]);

  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 52rem)');
    mobile.addEventListener('change', closeMenu);
    return () => mobile.removeEventListener('change', closeMenu);
  }, []);

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="topbar">
        <Link className="site-title" href="/">
          <BookOpen size={24} aria-hidden />
          Sheaf
        </Link>
        <HeaderSearch />
        <div className="header-actions">
          {readOnly && <span className="library-status" title="Select a writable folder in Settings">Read-only</span>}
          {!readOnly && <NewMenu key={active} />}
          <SettingsButton />
          <button
            className="icon-button mobile-menu"
            type="button"
            aria-label="Open documentation menu"
            aria-haspopup="dialog"
            aria-controls="documentation-menu"
            onClick={() => drawer.current?.showModal()}
          >
            <Menu size={20} aria-hidden />
          </button>
        </div>
      </header>

      <div className="app-layout">
        <aside className="sidebar">
          <Sidebar items={items} active={active} />
        </aside>
        <dialog
          id="documentation-menu"
          ref={drawer}
          className="drawer"
          aria-label="Documentation menu"
          onClick={handleDrawerClick}
        >
          <div className="drawer-inner">
            <div className="drawer-header">
              <strong>Documentation</strong>
              <button type="button" className="icon-button" aria-label="Close menu" onClick={closeMenu}>
                <X size={20} aria-hidden />
              </button>
            </div>
            <Sidebar items={items} active={active} />
          </div>
        </dialog>
        <main id="main" tabIndex={-1}>{children}</main>
      </div>
    </>
  );
}
