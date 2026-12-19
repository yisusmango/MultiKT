import { Suspense } from 'react';
import { MultiViewerApp } from '@/components/MultiViewerApp';

function LoadingShell() {
  return (
    <div className="flex h-dvh flex-col bg-[#09090b] text-zinc-100">
      <div className="h-[52px] shrink-0 border-b border-zinc-800/80 bg-[#0f0f13]/90" />
      <div className="flex flex-1 items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-zinc-400">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#53FC18]" />
          <span>Cargando MultiKT...</span>
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#9146FF]" />
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<LoadingShell />}>
      <MultiViewerApp />
    </Suspense>
  );
}
