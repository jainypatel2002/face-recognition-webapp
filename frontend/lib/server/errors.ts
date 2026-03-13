import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

export class RouteError extends Error {
  status: number;
  details?: unknown;
  errorCode?: string;

  constructor(message: string, status = 500, details?: unknown, errorCode?: string) {
    super(message);
    this.name = "RouteError";
    this.status = status;
    this.details = details;
    this.errorCode = errorCode;
  }
}

export function assertCondition(
  condition: unknown,
  message: string,
  status = 400,
  details?: unknown,
): asserts condition {
  if (!condition) {
    throw new RouteError(message, status, details);
  }
}

function includeDebugDetails() {
  return process.env.NODE_ENV !== "production";
}

function buildHeaders(requestId: string) {
  return {
    "x-request-id": requestId,
  };
}

export function getRequestId(request?: Request) {
  return request?.headers.get("x-request-id")?.trim() || randomUUID();
}

export function jsonSuccess<T extends Record<string, unknown>>(
  payload: T,
  {
    message,
    requestId = randomUUID(),
    status = 200,
  }: {
    message: string;
    requestId?: string;
    status?: number;
  },
) {
  return NextResponse.json(
    {
      success: true,
      error_code: null,
      message,
      request_id: requestId,
      ...payload,
    },
    {
      status,
      headers: buildHeaders(requestId),
    },
  );
}

export function handleRouteError(
  error: unknown,
  context?: {
    requestId?: string;
    route?: string;
  },
) {
  const requestId = context?.requestId || randomUUID();

  if (error instanceof RouteError) {
    if (error.status >= 500) {
      console.error(`[${context?.route ?? "route"}] ${error.message}`, {
        requestId,
        errorCode: error.errorCode ?? "INTERNAL_SERVER_ERROR",
        details: error.details,
      });
    }
    return NextResponse.json(
      {
        success: false,
        error_code: error.errorCode ?? "INTERNAL_SERVER_ERROR",
        message: error.message,
        error: error.message,
        request_id: requestId,
        ...(includeDebugDetails() && error.details !== undefined
          ? { details: error.details }
          : {}),
      },
      {
        status: error.status,
        headers: buildHeaders(requestId),
      },
    );
  }

  console.error(`[${context?.route ?? "route"}] Unhandled error`, {
    requestId,
    error,
  });
  return NextResponse.json(
    {
      success: false,
      error_code: "UNEXPECTED_SERVER_ERROR",
      message: "Internal server error",
      error: "Internal server error",
      request_id: requestId,
    },
    {
      status: 500,
      headers: buildHeaders(requestId),
    },
  );
}
