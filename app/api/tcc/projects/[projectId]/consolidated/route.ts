import { NextResponse } from "next/server";
import {
  tccConsolidatedQuerySchema,
  tccResourceIdSchema,
} from "@/lib/tcc/api-schemas";
import { runTccApi } from "@/lib/tcc/api";
import { assembleTccDocument } from "@/lib/tcc/document-assembler";

type RouteContext = { params: { projectId: string } };

function queryObject(searchParams: URLSearchParams): Record<string, unknown> {
  return Object.fromEntries(
    Array.from(new Set(searchParams.keys())).map((key) => {
      const values = searchParams.getAll(key);
      return [key, values.length === 1 ? values[0] : values];
    }),
  );
}

export async function GET(request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) => {
    const projectId = tccResourceIdSchema.parse(params.projectId);
    const query = tccConsolidatedQuerySchema.parse(
      queryObject(new URL(request.url).searchParams),
    );
    const document = await assembleTccDocument(userId, projectId, query.mode);
    return NextResponse.json(document);
  });
}
