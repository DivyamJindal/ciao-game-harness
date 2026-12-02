// Preview route for the simulation components only (not part of the product UI).
import { Playground, DEMO_INPUT } from '@/components/sim'

export default function SimPreview() {
  return (
    <main className="min-h-screen bg-[radial-gradient(1200px_600px_at_10%_-10%,#ecfdf5,transparent),radial-gradient(900px_500px_at_100%_0%,#f0f9ff,transparent)] bg-zinc-900 px-8 py-8">
      <div className="mx-auto max-w-[1360px]">
        <Playground input={DEMO_INPUT} />
      </div>
    </main>
  )
}
