import { AppError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import { exportAnalyticsCsv } from "@/features/analytics/csv-export";
import { requireModuleEnabled } from "@/features/feature-flags/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    const actor = await requireActiveEmployee({
      roles: ["hr_ga", "admin"],
      headers: request.headers,
    });
    await requireModuleEnabled("analytics");

    const url = new URL(request.url);
    const result = await exportAnalyticsCsv(actor, {
      dataset: url.searchParams.get("dataset"),
      year: url.searchParams.get("year"),
      month: url.searchParams.get("month"),
    });

    return new Response(result.csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${result.fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof AppError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("Export analytics CSV failed:", error);
    return Response.json(
      { error: "Gagal mengekspor data analitik CSV" },
      { status: 500 },
    );
  }
}
