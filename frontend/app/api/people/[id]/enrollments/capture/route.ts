import { handleEnrollmentRequest } from "@/lib/server/enrollment";
import { handleRouteError } from "@/lib/server/errors";
import { createRequestContext } from "@/lib/server/logging";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = createRequestContext(request, "enrollment-capture");
  try {
    return await handleEnrollmentRequest(request, await params, "capture", context);
  } catch (error) {
    return handleRouteError(error, context);
  }
}
