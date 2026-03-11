import { NextResponse } from "next/server";

const backendBaseUrl = process.env.BACKEND_INTERNAL_URL ?? "http://localhost:8000";

async function forward(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  const url = new URL(`${backendBaseUrl}/${path.join("/")}`);
  const incomingUrl = new URL(request.url);
  incomingUrl.searchParams.forEach((value, key) => url.searchParams.append(key, value));

  const headers = new Headers(request.headers);
  headers.delete("host");

  const init: RequestInit = {
    method: request.method,
    headers,
    redirect: "manual",
    cache: "no-store",
  };

  if (!["GET", "HEAD"].includes(request.method)) {
    init.body = await request.arrayBuffer();
  }

  const response = await fetch(url, init);
  const payload = await response.arrayBuffer();
  const nextResponse = new NextResponse(payload, {
    status: response.status,
    headers: response.headers,
  });

  const responseHeaders = response.headers as Headers & {
    getSetCookie?: () => string[];
  };

  if (typeof responseHeaders.getSetCookie === "function") {
    nextResponse.headers.delete("set-cookie");
    for (const cookie of responseHeaders.getSetCookie()) {
      nextResponse.headers.append("set-cookie", cookie);
    }
  }

  return nextResponse;
}

export { forward as DELETE, forward as GET, forward as HEAD, forward as PATCH, forward as POST };
