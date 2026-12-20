'use client';
import { useParams } from 'next/navigation';
import { ProjectProvider } from '@/lib/client';
import { StepNav } from '@/components/StepNav';
import { Lightbox } from '@/components/Lightbox';

export default function Layout({ children }: { children: React.ReactNode }) {
  const { id } = useParams<{ id: string }>();
  return (
    <ProjectProvider id={id}>
      <StepNav id={id} />
      <main className="mx-auto w-full max-w-7xl px-4 pb-28 pt-6 md:px-6">{children}</main>
      <Lightbox />
    </ProjectProvider>
  );
}
