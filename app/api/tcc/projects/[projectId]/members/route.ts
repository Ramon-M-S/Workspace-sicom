import { NextResponse } from "next/server";
import {
  runTccApi,
} from "@/lib/tcc/api";
import {
  addProjectMemberInputSchema,
  tccProjectMembersParamsSchema,
  tccProjectMembersQuerySchema,
} from "@/lib/tcc/api-schemas";
import {
  addTccProjectMember,
  listManagedTccProjectMembers,
} from "@/lib/tcc/member-service";
import {
  replaceTccProjectMembers,
} from "@/lib/tcc/project-service";

type RouteContext = { params: { projectId: string } };

function queryObject(searchParams: URLSearchParams): Record<string, unknown> {
  return Object.fromEntries(
    Array.from(new Set(searchParams.keys())).map((key) => {
      const values = searchParams.getAll(key);
      return [key, values.length === 1 ? values[0] : values];
    }),
  );
}

export async function GET(_request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) => {
    const { projectId } = tccProjectMembersParamsSchema.parse(params);
    const { incluirInativos } = tccProjectMembersQuerySchema.parse(
      queryObject(new URL(_request.url).searchParams),
    );
    return NextResponse.json(
      await listManagedTccProjectMembers(
        userId,
        projectId,
        incluirInativos === "true",
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  });
}

export async function POST(request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) => {
    const { projectId } = tccProjectMembersParamsSchema.parse(params);
    const input = addProjectMemberInputSchema.parse(await request.json());
    const member = await addTccProjectMember(userId, projectId, input);
    return NextResponse.json(member, { status: 201 });
  });
}

export async function PUT(request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) => {
    const { projectId } = tccProjectMembersParamsSchema.parse(params);
    const members = await replaceTccProjectMembers(
      userId,
      projectId,
      await request.json(),
    );
    return NextResponse.json(members);
  });
}
