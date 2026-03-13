import { NextResponse } from "next/server";

import { requireSession } from "@/lib/server/auth";
import { getRequestId, handleRouteError, jsonSuccess } from "@/lib/server/errors";
import { listPersonImages } from "@/lib/server/people";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const session = await requireSession(["admin", "operator"]);
    const { id } = await params;
    const items = await listPersonImages({
      personId: id,
      viewer: session.profile,
    });

    return jsonSuccess(
      {
        items: items.map((image) => ({
          image_id: image.id,
          storage_bucket: image.storage_bucket,
          storage_path: image.storage_path,
          quality_score: image.quality_score ?? 0,
          embedding_count: image.embedding_count,
          has_embedding: image.has_embedding,
          preview_url: image.preview_url,
          created_at: image.created_at,
          source_type: image.source_type,
        })),
      },
      {
        message: "Enrollment images loaded successfully.",
        requestId,
      },
    );
  } catch (error) {
    return handleRouteError(error, {
      requestId,
      route: "people-enrollments-list",
    });
  }
}
