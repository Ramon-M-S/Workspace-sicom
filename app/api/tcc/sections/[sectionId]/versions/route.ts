import { NextResponse } from "next/server";
import { parseResourceId, runTccApi } from "@/lib/tcc/api";
import {
  createTccSectionVersion,
  listTccSectionVersions,
} from "@/lib/tcc/section-service";

type RouteContext = { params: { sectionId: string } };

export async function GET(_request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) =>
    NextResponse.json(
      await listTccSectionVersions(
        userId,
        parseResourceId(params.sectionId),
      ),
    ),
  );
}

export async function POST(request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) =>
    NextResponse.json(
      await createTccSectionVersion(
        userId,
        parseResourceId(params.sectionId),
        await request.json(),
      ),
      { status: 201 },
    ),
  );
}
