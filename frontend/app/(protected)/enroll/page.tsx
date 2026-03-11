import { EnrollmentWizard } from "@/components/enrollment/enrollment-wizard";

export default function EnrollPage() {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">
          Enrollment
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-foreground">
          Guided enrollment flow
        </h1>
        <p className="mt-3 max-w-3xl text-base text-slate-600 dark:text-slate-300">
          Create the person profile first, then collect three to five strong captures. Each image is prechecked before the backend stores it or extracts embeddings.
        </p>
      </div>
      <EnrollmentWizard />
    </div>
  );
}

