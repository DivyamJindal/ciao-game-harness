import { Suspense } from 'react'
import { StudioShell } from '@/components/studio/Sidebar'
import { RunView } from '@/components/run/RunView'

export default function Page() {
  return (
    <Suspense>
      <StudioShell>
        <RunView />
      </StudioShell>
    </Suspense>
  )
}
