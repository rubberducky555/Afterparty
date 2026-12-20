import Link from "next/link";
import { NightSky } from "@/components/FestiveEffects";
import { PlannerForm } from "@/components/PlannerForm";

export default function PlannerPage() {
  return (
    <main className="relative mx-auto flex max-w-md flex-col gap-space-md overflow-x-clip p-space-md md:max-w-[1280px] md:px-space-lg">
      <NightSky />
      <header>
        <div className="flex items-center justify-between gap-space-sm">
          <h1 className="font-display text-2xl font-bold">Planner</h1>
          <Link href="/" className="text-sm font-medium text-info underline">
            My groups
          </Link>
        </div>
        <p className="mt-space-xs text-sm text-muted">
          Build a plan backwards from getting everyone home safely — leave-by times, buddy pairs, and ride suggestions.
        </p>
      </header>
      <PlannerForm />
    </main>
  );
}
