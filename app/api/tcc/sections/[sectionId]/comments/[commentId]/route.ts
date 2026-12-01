import { NextResponse } from "next/server";
import { parseResourceId, runTccApi } from "@/lib/tcc/api";
import {
  deleteTccSectionComment,
  updateTccSectionComment,
} from "@/lib/tcc/comment-service";

type RouteContext = { params: { sectionId: string; commentId: string } };

export async function PATCH(request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) =>
    NextResponse.json(
      await updateTccSectionComment(
        userId,
        parseResourceId(params.sectionId),
        parseResourceId(params.commentId),
        await request.json(),
      ),
    ),
  );
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) => {
    await deleteTccSectionComment(
      userId,
      parseResourceId(params.sectionId),
      parseResourceId(params.commentId),
    );
    return new NextResponse(null, { status: 204 });
  });
}
