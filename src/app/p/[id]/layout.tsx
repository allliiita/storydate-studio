'use client';
import { useParams } from 'next/navigation';
import { ProjectProvider } from '@/lib/client';
import { StepNav } from '@/components/StepNav';

export default function Layout({ children }: { children: React.ReactNode }) {
  const { id } = useParams<{ id: string }>();
  return (
    <ProjectProvider id={id}>
      <div className="mx-auto max-w-6xl px-4 py-4">
        <StepNav id={id} />
        <div className="mt-4">{children}</div>
      </div>
    </ProjectProvider>
  );
}
