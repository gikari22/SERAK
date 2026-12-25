import { AppError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import { employeeStatusFilterSchema } from "@/features/employees/schemas";
import { exportMasterCsv } from "@/features/employees/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    const actor = await requireActiveEmployee({
      roles: ["hr_ga", "admin"],
      headers: request.headers,
    });

    const url = new URL(request.url);
    const rawKind = url.searchParams.get("kind");
    const kind = rawKind === "departments" ? "departments" : "employees";
    const statusParam = employeeStatusFilterSchema.safeParse(
      url.searchParams.get("status") ?? "all",
    );

    const result = await exportMasterCsv(actor, kind, {
      search: url.searchParams.get("search") ?? undefined,
      status: statusParam.success ? statusParam.data : "all",
      departmentId: url.searchParams.get("departmentId") ?? "all",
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
    console.error("Export master CSV failed:", error);
    return Response.json(
      { error: "Gagal mengekspor data CSV" },
      { status: 500 },
    );
  }
}
