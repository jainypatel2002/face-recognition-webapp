import { NextResponse } from "next/server";

import { getCurrentSession } from "@/lib/server/auth";
import { handleRouteError, RouteError } from "@/lib/server/errors";

export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session) {
      throw new RouteError("Authentication required", 401);
    }

    return NextResponse.json(session.profile);
  } catch (error) {
    return handleRouteError(error);
  }
}
