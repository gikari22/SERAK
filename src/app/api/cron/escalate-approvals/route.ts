import { NextResponse } from "next/server";
import { isDemoMode } from "@/shared/lib/demo";
import {
  runApprovalEscalationSweep,
  validateCronAuthorization,
} from "@/features/approvals/escalation";

export const dynamic = "force-dynamic";

async function handleEscalationCron(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (!validateCronAuthorization(authHeader, process.env.CRON_SECRET)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: CRON_SECRET tidak valid." },
      { status: 401 },
    );
  }

  try {
    const demoActive = isDemoMode();
    const result = await runApprovalEscalationSweep(new Date(), {
      dryRun: demoActive,
      actorRole: "system_cron",
    });

    return NextResponse.json(
      {
        ok: true,
        demoMode: demoActive,
        ...result,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Gagal menjalankan cron eskalasi approval:", error);
    return NextResponse.json(
      { ok: false, error: "Gagal menjalankan sweep eskalasi approval." },
      { status: 500 },
    );
  }
}

export async function GET(request: Request) {
  return handleEscalationCron(request);
}

export async function POST(request: Request) {
  return handleEscalationCron(request);
}
