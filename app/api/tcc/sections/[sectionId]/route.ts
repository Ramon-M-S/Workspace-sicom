import { NextResponse } from "next/server";
import { parseResourceId, runTccApi } from "@/lib/tcc/api";
import { getTccSection, updateTccSection } from "@/lib/tcc/section-service";

type RouteContext = { params: { sectionId: string } };

export async function GET(_request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) =>
    NextResponse.json(
      await getTccSection(userId, parseResourceId(params.sectionId)),
    ),
  );
}

export async function PATCH(request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) =>
    NextResponse.json(
      await updateTccSection(
        userId,
        parseResourceId(params.sectionId),
        await request.json(),
      ),
    ),
  );
}
