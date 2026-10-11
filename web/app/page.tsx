import { ContentList } from '../components/content-list';
import { getLibrary } from '../lib/server-api';

export default async function Home() {
  const { items } = await getLibrary();

  return (
    <section>
      <h1>Documentation</h1>
      <ContentList items={items} />
    </section>
  );
}
