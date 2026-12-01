import { NextResponse } from "next/server";
import { parseResourceId, runTccApi } from "@/lib/tcc/api";
import {
  createTccSectionComment,
  listTccSectionComments,
} from "@/lib/tcc/comment-service";

type RouteContext = { params: { sectionId: string } };

export async function GET(_request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) =>
    NextResponse.json(
      await listTccSectionComments(
        userId,
        parseResourceId(params.sectionId),
      ),
    ),
  );
}

export async function POST(request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) =>
    NextResponse.json(
      await createTccSectionComment(
        userId,
        parseResourceId(params.sectionId),
        await request.json(),
      ),
      { status: 201 },
    ),
  );
}
