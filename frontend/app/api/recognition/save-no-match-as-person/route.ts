import { logEnrollment } from "@/lib/server/audit";
import { requireSession } from "@/lib/server/auth";
import { saveEnrollmentCandidates } from "@/lib/server/enrollment";
import { handleRouteError, jsonSuccess, RouteError } from "@/lib/server/errors";
import { createRequestContext } from "@/lib/server/logging";
import { createPersonRecord, parsePersonInput } from "@/lib/server/person-workflow";
import { getSupabaseAdminClient } from "@/lib/supabase/service";

export async function POST(request: Request) {
  const context = createRequestContext(request, "save-no-match-as-person");

  try {
    const session = await requireSession(["admin"]);
    const formData = await request.formData();
    const image = formData.get("image");

    if (!(image instanceof File)) {
      throw new RouteError(
        "Could not save this person because the captured photo is missing.",
        422,
        { field: "image" },
        "INVALID_IMAGE_PAYLOAD",
      );
    }

    const personInput = parsePersonInput({
      full_name: String(formData.get("full_name") ?? ""),
      nickname: String(formData.get("nickname") ?? ""),
      custom_id: String(formData.get("custom_id") ?? ""),
      notes: String(formData.get("notes") ?? ""),
      status: String(formData.get("status") ?? "active") as "active" | "inactive" | "archived",
    });

    const created = await createPersonRecord({
      input: personInput,
      createdBy: session.profile.id,
    });

    try {
      const scanLogId = String(formData.get("scan_log_id") ?? "").trim() || null;

      await logEnrollment({
        personId: created.id,
        actionType: "created",
        performedBy: session.profile.id,
        metadata: {
          full_name: personInput.fullName,
          custom_id: created.customId,
          source: "save_no_match_as_person",
          scan_log_id: scanLogId,
        },
      });

      const source = String(formData.get("capture_mode") ?? "live_camera") === "file_upload"
        ? "upload"
        : "capture";

      const response = await saveEnrollmentCandidates({
        personId: created.id,
        candidates: [{ file: image, source }],
        overrideDuplicate: String(formData.get("override_duplicate") ?? "false") === "true",
        viewer: session.profile,
        context,
        logMetadata: {
          source: "save_no_match_as_person",
          scan_log_id: scanLogId,
        },
      });

      return jsonSuccess(
        {
          ...response,
          next_action: "view_person" as const,
        },
        {
          status: 201,
          message: "New person added successfully.",
          requestId: context.requestId,
        },
      );
    } catch (error) {
      const admin = getSupabaseAdminClient();
      const { error: rollbackError } = await admin.from("people").delete().eq("id", created.id);
      if (rollbackError) {
        console.error("Failed to rollback person after no-match save failure", {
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
