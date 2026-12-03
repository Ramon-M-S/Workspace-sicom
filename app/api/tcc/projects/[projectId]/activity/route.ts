import { NextResponse } from "next/server";
import { runTccApi } from "@/lib/tcc/api";
import {
  tccProjectActivityQuerySchema,
  tccResourceIdSchema,
} from "@/lib/tcc/api-schemas";
import { getTccProjectActivity } from "@/lib/tcc/audit-service";

type RouteContext = { params: { projectId: string } };

function queryObject(searchParams: URLSearchParams): Record<string, unknown> {
  return Object.fromEntries(
    Array.from(new Set(searchParams.keys())).map((key) => {
      const values = searchParams.getAll(key);
      return [key, values.length === 1 ? values[0] : values];
    }),
  );
}

export async function GET(request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) => {
    const projectId = tccResourceIdSchema.parse(params.projectId);
    const filters = tccProjectActivityQuerySchema.parse(
      queryObject(new URL(request.url).searchParams),
    );
    return NextResponse.json(
      await getTccProjectActivity(userId, projectId, filters),
      { headers: { "Cache-Control": "no-store" } },
    );
  });
}
