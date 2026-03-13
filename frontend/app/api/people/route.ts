import { NextResponse } from "next/server";

import { logEnrollment } from "@/lib/server/audit";
import { requireSession } from "@/lib/server/auth";
import { handleRouteError, jsonSuccess } from "@/lib/server/errors";
import { getPersonDetail, listPeople } from "@/lib/server/people";
import { createPersonRecord, parsePersonInput } from "@/lib/server/person-workflow";
import type { PersonStatus } from "@/lib/types";
import { getSupabaseAdminClient } from "@/lib/supabase/service";

export async function GET(request: Request) {
  try {
    const session = await requireSession(["admin", "operator"]);
    const url = new URL(request.url);
    const q = url.searchParams.get("q");
    const statusValue = url.searchParams.get("status") as PersonStatus | null;
    const limit = Math.min(Number(url.searchParams.get("limit") ?? "25"), 100);
    const offset = Math.max(Number(url.searchParams.get("offset") ?? "0"), 0);

    const response = await listPeople({
      viewer: session.profile,
      query: q,
      status: statusValue,
      limit,
      offset,
    });

    return NextResponse.json(response);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(["admin"]);
    const payload = (await request.json()) as {
      full_name?: string;
      nickname?: string | null;
      custom_id?: string | null;
      reference_code?: string | null;
      notes?: string | null;
      status?: PersonStatus;
    };

    const personInput = parsePersonInput(payload);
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
          source: "manual_create",
        },
      });

      const detail = await getPersonDetail({
        personId: created.id,
        viewer: session.profile,
      });

      return jsonSuccess(
        {
          result_type: "person_created" as const,
          next_action: "continue_enrollment" as const,
          person: detail,
        },
        {
          status: 201,
          message: "Profile saved successfully.",
        },
      );
    } catch (error) {
      const admin = getSupabaseAdminClient();
      const { error: rollbackError } = await admin.from("people").delete().eq("id", created.id);
      if (rollbackError) {
        console.error("Failed to rollback person after manual create failure", {
          personId: created.id,
          rollbackError,
        });
      }
      throw error;
    }
  } catch (error) {
    return handleRouteError(error);
  }
}
