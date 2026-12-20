import { PlannerForm } from "@/components/PlannerForm";

export default function PlannerPage() {
  return (
    <main className="page-enter relative mx-auto flex max-w-md flex-col gap-space-md overflow-x-clip p-space-md md:max-w-[1280px] md:px-space-lg">
      <header>
        <h1 className="font-display text-2xl font-bold">Planner</h1>
        <p className="mt-space-xs text-sm text-muted">
          Build a plan backwards from getting everyone home safely — leave-by times, buddy pairs, and ride suggestions.
        </p>
      </header>
      <PlannerForm />
    </main>
  );
}
