import { NextResponse } from "next/server";
import { parseResourceId, runTccApi } from "@/lib/tcc/api";
import { restoreTccSectionVersion } from "@/lib/tcc/section-service";

type RouteContext = {
  params: { sectionId: string; versionId: string };
};

export async function POST(request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) =>
    NextResponse.json(
      await restoreTccSectionVersion(
        userId,
        parseResourceId(params.sectionId),
        parseResourceId(params.versionId),
        await request.json(),
      ),
    ),
  );
}
