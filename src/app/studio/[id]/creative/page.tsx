import { Suspense } from 'react'
import { StudioShell } from '@/components/studio/Sidebar'
import { CreativeLab } from '@/components/creative/CreativeLab'

export default function Page() {
  return (
    <Suspense>
      <StudioShell>
        <CreativeLab />
      </StudioShell>
    </Suspense>
  )
}
