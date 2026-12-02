import { Suspense } from 'react'
import { StudioShell } from '@/components/studio/Sidebar'
import { StudioSetup } from '@/components/studio/StudioSetup'

export default function Page() {
  return (
    <Suspense>
      <StudioShell>
        <StudioSetup />
      </StudioShell>
    </Suspense>
  )
}
