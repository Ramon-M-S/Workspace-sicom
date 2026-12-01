import { NextResponse } from "next/server";
import { parseResourceId, runTccApi } from "@/lib/tcc/api";
import { getTccSectionVersion } from "@/lib/tcc/section-service";

type RouteContext = {
  params: { sectionId: string; versionId: string };
};

export async function GET(_request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) =>
    NextResponse.json(
      await getTccSectionVersion(
        userId,
        parseResourceId(params.sectionId),
        parseResourceId(params.versionId),
      ),
    ),
  );
}
