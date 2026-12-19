import Link from "next/link";
import { PlannerForm } from "@/components/PlannerForm";

export default function PlannerPage() {
  return (
    <main className="mx-auto flex max-w-md flex-col gap-space-md p-space-md">
      <div className="flex items-center justify-between gap-space-sm">
        <h1 className="text-xl font-semibold">Planner</h1>
        <Link href="/" className="text-sm text-muted underline">
          My groups
        </Link>
      </div>
      <p className="text-sm text-muted">
        Build a plan backwards from getting everyone home safely — leave-by times, buddy pairs, and ride suggestions.
      </p>
      <PlannerForm />
    </main>
  );
}
