import { handleEnrollmentRequest } from "@/lib/server/enrollment";
import { handleRouteError } from "@/lib/server/errors";
import { createRequestContext } from "@/lib/server/logging";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestContext = createRequestContext(request, "enrollment-upload");
  try {
    return await handleEnrollmentRequest(
      request,
      await context.params,
      "upload",
      requestContext,
    );
  } catch (error) {
    return handleRouteError(error, requestContext);
  }
}
