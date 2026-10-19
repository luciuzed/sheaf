import { Breadcrumbs } from '../../components/breadcrumbs';
import { GuideCopy } from '../../components/guide-copy';
import { MarkdownView } from '../../components/markdown-view';
import { TableOfContents } from '../../components/table-of-contents';
import { getGuide } from '../../lib/server-api';

export const metadata = { title: 'Writing Guide' };

export default async function WritingGuide() {
  const { text, html, headings } = await getGuide();

  return (
    <div className="reading-layout">
      <article className="reading-article">
        <Breadcrumbs trail={[]} current="Writing Guide" />
        <div className="content-heading">
          <h1>Writing Guide</h1>
          <GuideCopy text={text} />
        </div>
        <MarkdownView html={html} />
      </article>
      {headings.length > 0 && <TableOfContents headings={headings} />}
    </div>
  );
}
