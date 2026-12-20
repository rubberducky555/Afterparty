import { PlannerForm } from "@/components/PlannerForm";

export default function PlannerPage() {
  return (
    <main className="page-enter relative mx-auto flex w-full max-w-md flex-col gap-space-md overflow-x-clip p-space-md lg:max-w-[1280px] lg:px-space-lg">
      <PlannerForm />
    </main>
  );
}
