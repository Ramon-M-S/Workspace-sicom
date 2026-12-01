import { NextResponse } from "next/server";
import { parseResourceId, runTccApi } from "@/lib/tcc/api";
import { listTccSections } from "@/lib/tcc/section-service";

type RouteContext = { params: { projectId: string } };

export async function GET(_request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) =>
    NextResponse.json(
      await listTccSections(userId, parseResourceId(params.projectId)),
    ),
  );
}
