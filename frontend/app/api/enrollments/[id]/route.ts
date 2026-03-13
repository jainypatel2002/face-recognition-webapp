import { NextResponse } from "next/server";

import { logEnrollment } from "@/lib/server/audit";
import { requireSession } from "@/lib/server/auth";
import { handleRouteError, RouteError } from "@/lib/server/errors";
import { deletePrivateObject } from "@/lib/server/storage";
import { getSupabaseAdminClient } from "@/lib/supabase/service";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin"]);
    const { id } = await params;
    const admin = getSupabaseAdminClient();

    const { data: image, error } = await admin
      .from("person_images")
      .select("id, person_id, storage_bucket, storage_path")
      .eq("id", id)
      .maybeSingle();

    if (error) {
      throw new RouteError("Failed to load enrollment", 500, error);
    }
    if (!image) {
      throw new RouteError("Enrollment not found", 404);
    }

    const { error: deleteError } = await admin.from("person_images").delete().eq("id", id);
    if (deleteError) {
      throw new RouteError("Failed to delete enrollment", 500, deleteError);
    }

    await deletePrivateObject(image.storage_bucket, image.storage_path);
    await logEnrollment({
      personId: image.person_id,
      actionType: "enrollment_deleted",
      performedBy: session.profile.id,
      metadata: { enrollment_id: id },
    });

    return NextResponse.json({ message: "Enrollment deleted" });
  } catch (error) {
    return handleRouteError(error);
  }
}
