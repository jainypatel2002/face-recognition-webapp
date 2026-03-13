import { getRequestId } from "@/lib/server/errors";

type LogLevel = "info" | "warn" | "error";

export function createRequestContext(request: Request, route: string) {
  return {
    route,
    requestId: getRequestId(request),
  };
}

export function logServerEvent(
  level: LogLevel,
  message: string,
  context: Record<string, unknown>,
) {
  console[level](`[${String(context.route ?? "route")}] ${message}`, context);
}
