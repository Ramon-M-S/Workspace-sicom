import { NextResponse } from "next/server";
import { runTccApi } from "@/lib/tcc/api";
import {
  tccProjectMemberParamsSchema,
  updateProjectMemberInputSchema,
} from "@/lib/tcc/api-schemas";
import {
  deactivateTccProjectMember,
  updateTccProjectMember,
} from "@/lib/tcc/member-service";

type RouteContext = {
  params: { projectId: string; memberId: string };
};

export async function PATCH(request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) => {
    const { projectId, memberId } = tccProjectMemberParamsSchema.parse(params);
    const input = updateProjectMemberInputSchema.parse(await request.json());
    const member = await updateTccProjectMember(
      userId,
      projectId,
      memberId,
      input,
    );
    return NextResponse.json(member);
  });
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) => {
    const { projectId, memberId } = tccProjectMemberParamsSchema.parse(params);
    const member = await deactivateTccProjectMember(
      userId,
      projectId,
      memberId,
    );
    return NextResponse.json(member);
  });
}
