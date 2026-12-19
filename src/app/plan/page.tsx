import Link from "next/link";
import { SnowBackdrop, StringLights } from "@/components/FestiveEffects";
import { PlannerForm } from "@/components/PlannerForm";

export default function PlannerPage() {
  return (
    <main className="relative mx-auto flex max-w-md flex-col gap-space-md overflow-x-clip p-space-md md:max-w-[1280px] md:px-space-lg">
      <SnowBackdrop />
      <div className="aurora-hero overflow-hidden rounded-2xl p-space-md">
        <StringLights />
        <div className="mt-space-sm flex items-center justify-between gap-space-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">Midnight Countdown</p>
            <h1 className="font-display text-2xl font-bold">Planner</h1>
          </div>
          <Link href="/" className="text-sm font-medium text-info underline">
            My groups
          </Link>
        </div>
        <p className="mt-space-xs text-sm text-muted">
          Build a plan backwards from getting everyone home safely — leave-by times, buddy pairs, and ride suggestions.
        </p>
      </div>
      <PlannerForm />
    </main>
  );
}
