'use client';

import { useEffect, useState } from 'react';
import type { Heading } from '../../server/src/markdown/renderer.js';

export function TableOfContents({ headings }: { headings: Heading[] }) {
  const [active, setActive] = useState(headings[0].id);
  const baseLevel = Math.min(...headings.map(heading => heading.level));

  useEffect(() => {
    const sections = document.querySelectorAll<HTMLElement>('.reading-article .markdown [id]');
    const header = document.querySelector('.topbar');
    if (!sections.length) return;

    function updateSection() {
      const headerBottom = header?.getBoundingClientRect().bottom ?? 0;
      const bottom = window.scrollY + window.innerHeight;
      const atEnd = window.scrollY > 0 && bottom >= document.documentElement.scrollHeight - 1;

      // The last section may be too short to reach the top of the window.
      if (atEnd) {
        setActive(sections[sections.length - 1].id);
        return;
      }

      let current = sections[0];
      for (const section of sections) {
        if (section.getBoundingClientRect().top > headerBottom + 40) break;
        current = section;
      }
      setActive(current.id);
    }

    updateSection();
    window.addEventListener('scroll', updateSection, { passive: true });
    window.addEventListener('resize', updateSection);
    return () => {
      window.removeEventListener('scroll', updateSection);
      window.removeEventListener('resize', updateSection);
    };
  }, [headings]);

  return (
    <aside className="toc">
      <nav aria-labelledby="toc-title">
        <h2 id="toc-title">Table of contents</h2>
        <ul>
          {headings.map(heading => {
            const depth = Math.min(heading.level - baseLevel, 3);
            const current = heading.id === active;
            return (
              <li key={heading.id}>
                <a href={'#' + encodeURIComponent(heading.id)} aria-current={current ? 'location' : undefined}>
                  <span style={{ paddingInlineStart: depth * 12 }}>{heading.text}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}
