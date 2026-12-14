import PhotoUpload from '@/components/PhotoUpload';

export const metadata = {
  title: 'Share your photos · Shady & Hana',
  description: 'Send your photos from the wedding to Shady & Hana.',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <PhotoUpload />;
}
