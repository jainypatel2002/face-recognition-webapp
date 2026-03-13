import { requireSession } from "@/lib/server/auth";
import { handleRouteError, jsonSuccess, RouteError } from "@/lib/server/errors";
import { saveEnrollmentCandidates } from "@/lib/server/enrollment";
import { createRequestContext } from "@/lib/server/logging";
import { createPersonRecord, parsePersonInput } from "@/lib/server/person-workflow";
import { logEnrollment } from "@/lib/server/audit";
import { getSupabaseAdminClient } from "@/lib/supabase/service";

export async function POST(request: Request) {
  const context = createRequestContext(request, "combined-enrollment");

  try {
    const session = await requireSession(["admin"]);
    const formData = await request.formData();

    const personInput = parsePersonInput({
      full_name: String(formData.get("full_name") ?? ""),
      nickname: String(formData.get("nickname") ?? ""),
      custom_id: String(formData.get("custom_id") ?? ""),
      notes: String(formData.get("notes") ?? ""),
      status: String(formData.get("status") ?? "active") as "active" | "inactive" | "archived",
    });

    const captureFiles = formData
      .getAll("capture_files")
      .filter((item): item is File => item instanceof File);
    const uploadFiles = formData
      .getAll("upload_files")
      .filter((item): item is File => item instanceof File);
    const allCandidates = [
      ...captureFiles.map((file) => ({ file, source: "capture" as const })),
      ...uploadFiles.map((file) => ({ file, source: "upload" as const })),
    ];

    if (allCandidates.length === 0) {
      throw new RouteError(
        "Add at least 1 photo before saving.",
        422,
        { field: "captures" },
        "INVALID_IMAGE_PAYLOAD",
      );
    }

    const created = await createPersonRecord({
      input: personInput,
      createdBy: session.profile.id,
    });

    try {
      await logEnrollment({
        personId: created.id,
        actionType: "created",
        performedBy: session.profile.id,
        metadata: {
          full_name: personInput.fullName,
          custom_id: created.customId,
          source: "guided_enrollment",
        },
      });

      const response = await saveEnrollmentCandidates({
        personId: created.id,
        candidates: allCandidates,
        overrideDuplicate: String(formData.get("override_duplicate") ?? "false") === "true",
        viewer: session.profile,
        context,
        logMetadata: {
          source: "guided_enrollment",
        },
      });

      return jsonSuccess(
        {
          ...response,
          next_action: "view_person" as const,
        },
        {
          status: 201,
          message: "Face enrollment saved successfully.",
          requestId: context.requestId,
        },
      );
    } catch (error) {
      const admin = getSupabaseAdminClient();
      const { error: rollbackError } = await admin.from("people").delete().eq("id", created.id);
      if (rollbackError) {
        console.error("Failed to rollback person after enrollment failure", {
          personId: created.id,
          rollbackError,
        });
      }
      throw error;
    }
  } catch (error) {
    return handleRouteError(error, context);
  }
}
