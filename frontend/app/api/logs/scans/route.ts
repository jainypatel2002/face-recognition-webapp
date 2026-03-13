import { NextResponse } from "next/server";

import { requireSession } from "@/lib/server/auth";
import { handleRouteError } from "@/lib/server/errors";
import { listScanLogs } from "@/lib/server/logs";
import type { ScanResultType } from "@/lib/types";

export async function GET(request: Request) {
  try {
    const session = await requireSession(["admin", "operator"]);
    const url = new URL(request.url);
    const limit = Math.min(Number(url.searchParams.get("limit") ?? "20"), 100);
    const offset = Math.max(Number(url.searchParams.get("offset") ?? "0"), 0);
    const resultType = url.searchParams.get("result_type") as ScanResultType | null;
    const personId = url.searchParams.get("person_id");
    const fromDate = url.searchParams.get("from_date");
    const operatorQuery = url.searchParams.get("operator");

    const response = await listScanLogs({
      viewer: session.profile,
      resultType,
      personId,
      fromDate,
      operatorQuery,
      limit,
      offset,
    });

    return NextResponse.json(response);
  } catch (error) {
    return handleRouteError(error);
  }
}
