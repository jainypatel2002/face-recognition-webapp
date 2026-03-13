import { requireSession } from "@/lib/server/auth";
import {
  getRequestId,
  handleRouteError,
  jsonSuccess,
} from "@/lib/server/errors";
import { getRecognitionServiceHealth } from "@/lib/server/recognition";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    await requireSession(["admin", "operator"]);
    const health = await getRecognitionServiceHealth();

    return jsonSuccess({ ...health }, {
      message: health.recognition_ready
        ? "Recognition service is reachable."
        : "Recognition service responded, but it is not ready yet.",
      requestId,
    });
  } catch (error) {
    return handleRouteError(error, {
      requestId,
      route: "recognition-health",
    });
  }
}
