import { NextResponse } from "next/server";

import { logEnrollment } from "@/lib/server/audit";
import { requireSession } from "@/lib/server/auth";
import { handleRouteError, RouteError } from "@/lib/server/errors";
import { getPersonDetail } from "@/lib/server/people";
import { buildPersonUpdates } from "@/lib/server/person-workflow";
import { deletePrivateObject } from "@/lib/server/storage";
import type { PersonStatus } from "@/lib/types";
import { getSupabaseAdminClient } from "@/lib/supabase/service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin", "operator"]);
    const { id } = await params;
    const detail = await getPersonDetail({
      personId: id,
      viewer: session.profile,
    });

    return NextResponse.json(detail);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin"]);
    const { id } = await params;
    const payload = (await request.json()) as {
      full_name?: string;
      nickname?: string | null;
      custom_id?: string | null;
      reference_code?: string | null;
      notes?: string | null;
      status?: PersonStatus;
    };

    const updates = await buildPersonUpdates({
      payload,
      personId: id,
    });

    const admin = getSupabaseAdminClient();
    const { error } = await admin.from("people").update(updates).eq("id", id);
    if (error) {
      throw new RouteError("Failed to update person", 500, error);
    }

    let actionType = "updated";
    if (payload.status === "inactive") {
      actionType = "person_deactivated";
    } else if (payload.status === "active") {
      actionType = "person_reactivated";
    } else if (payload.status === "archived") {
      actionType = "person_archived";
    }

    await logEnrollment({
      personId: id,
      actionType,
      performedBy: session.profile.id,
      metadata: updates as Record<string, unknown>,
    });

    const detail = await getPersonDetail({
      personId: id,
      viewer: session.profile,
    });
    return NextResponse.json(detail);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin"]);
    const { id } = await params;
    const url = new URL(request.url);
    const hardDelete = url.searchParams.get("hard_delete") === "true";
    const admin = getSupabaseAdminClient();

    const { data: images, error: imageError } = await admin
      .from("person_images")
      .select("storage_bucket, storage_path")
      .eq("person_id", id);

    if (imageError) {
      throw new RouteError("Failed to load person images", 500, imageError);
    }

    if (hardDelete) {
      const { error } = await admin.from("people").delete().eq("id", id);
      if (error) {
        throw new RouteError("Failed to delete person", 500, error);
      }

      for (const image of images ?? []) {
        await deletePrivateObject(image.storage_bucket, image.storage_path);
      }

      await logEnrollment({
        personId: null,
        actionType: "person_deleted",
        performedBy: session.profile.id,
        metadata: { hard_delete: true, deleted_person_id: id },
      });

      return NextResponse.json({ message: "Person deleted" });
    }

    const { error } = await admin.from("people").update({ status: "archived" }).eq("id", id);
    if (error) {
      throw new RouteError("Failed to archive person", 500, error);
    }

    await logEnrollment({
      personId: id,
      actionType: "person_archived",
      performedBy: session.profile.id,
      metadata: { hard_delete: false },
    });

    return NextResponse.json({ message: "Person archived" });
  } catch (error) {
    return handleRouteError(error);
  }
}
