import { EnrollmentWizard } from "@/components/enrollment/enrollment-wizard";

export default function EnrollPage() {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">
          Enrollment
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-foreground">
          Add a new person
        </h1>
        <p className="mt-3 max-w-3xl text-base text-slate-600 dark:text-slate-300">
          Use this page to create a person profile and save 1 or more good face photos in one smooth flow. Minimum required: 1. Recommended: 3 to 5.
        </p>
      </div>
      <EnrollmentWizard />
    </div>
  );
}
