import Dashboard, { Login } from '@/components/Dashboard';
import { isAdmin } from '@/lib/auth';
import { getSettings, listPhotos, listQuestions, listReplies } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Guest dashboard · Shady & Hana', robots: { index: false, follow: false } };

export default async function Page() {
  if (!(await isAdmin())) return <Login />;
  const [replies, settings, questions, photos] = await Promise.all([
    listReplies(), getSettings(), listQuestions(), listPhotos().catch(() => []),
  ]);
  return <Dashboard replies={replies} settings={settings} questions={questions} photos={photos} />;
}
