import { NextResponse } from "next/server";
import { runTccApi } from "@/lib/tcc/api";
import { tccResourceIdSchema } from "@/lib/tcc/api-schemas";
import { transitionTccProject } from "@/lib/tcc/workflow-service";

type RouteContext = { params: { projectId: string } };

export async function POST(request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) => {
    const projectId = tccResourceIdSchema.parse(params.projectId);
    return NextResponse.json(
      await transitionTccProject(userId, projectId, await request.json()),
    );
  });
}
