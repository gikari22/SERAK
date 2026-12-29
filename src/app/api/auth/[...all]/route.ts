import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/shared/lib/auth";
import { DEMO_SIMULATED_ACTION_MESSAGE, isDemoMode } from "@/shared/lib/demo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  if (isDemoMode()) {
    return Response.json(
      { demoMode: true, message: DEMO_SIMULATED_ACTION_MESSAGE },
      { status: 200 },
    );
  }
  return toNextJsHandler(getAuth()).GET(request);
}

export async function POST(request: Request): Promise<Response> {
  if (isDemoMode()) {
    return Response.json(
      { demoMode: true, message: DEMO_SIMULATED_ACTION_MESSAGE },
      { status: 200 },
    );
  }
  return toNextJsHandler(getAuth()).POST(request);
}
