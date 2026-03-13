import { NextResponse } from "next/server";

import { requireSession } from "@/lib/server/auth";
import { getDashboardSummary } from "@/lib/server/dashboard";
import { handleRouteError } from "@/lib/server/errors";

export async function GET() {
  try {
    const session = await requireSession(["admin", "operator"]);
    const summary = await getDashboardSummary(session.profile);
    return NextResponse.json(summary);
  } catch (error) {
    return handleRouteError(error);
  }
}
