import { NextResponse } from "next/server";
import {
  authorizeTccProject,
  parseResourceId,
  runTccApi,
  TccApiError,
} from "@/lib/tcc/api";
import {
  listTccProjectFiles,
  uploadTccProjectFile,
} from "@/lib/tcc/file-service";
import {
  MAX_TCC_MULTIPART_OVERHEAD_BYTES,
  TCC_FILE_MAX_SIZE_BYTES,
} from "@/lib/tcc/file-config";
import { readBoundedRequestBody } from "@/lib/tcc/bounded-request-body";

type RouteContext = { params: { projectId: string } };

export async function GET(_request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) =>
    NextResponse.json(
      await listTccProjectFiles(userId, parseResourceId(params.projectId)),
    ),
  );
}

export async function POST(request: Request, { params }: RouteContext) {
  return runTccApi(async (userId) => {
    const projectId = parseResourceId(params.projectId);
    await authorizeTccProject(projectId, userId, "EDIT_SECTIONS");
    const contentType = request.headers.get("content-type");
    if (!contentType?.toLowerCase().startsWith("multipart/form-data;")) {
      throw new TccApiError(400, "O envio exige multipart/form-data.");
    }
    const maxRequestBytes =
      TCC_FILE_MAX_SIZE_BYTES + MAX_TCC_MULTIPART_OVERHEAD_BYTES;
    const declaredLength = request.headers.get("content-length");
    if (declaredLength !== null) {
      if (!/^\d+$/.test(declaredLength)) {
        throw new TccApiError(400, "Content-Length inválido.");
      }
      const parsedLength = Number(declaredLength);
      if (!Number.isSafeInteger(parsedLength) || parsedLength > maxRequestBytes) {
        throw new TccApiError(413, "O corpo do upload excede o limite permitido.");
      }
    }

    const body = await readBoundedRequestBody(
      request.body,
      maxRequestBytes,
    );
    const requestBody = new Uint8Array(body.byteLength);
    requestBody.set(body);
    const parsedRequest = new Request(request.url, {
      method: "POST",
      headers: { "content-type": contentType },
      body: requestBody,
    });
    let formData: FormData;
    try {
      formData = await parsedRequest.formData();
    } catch (error) {
      if (error instanceof TypeError || error instanceof SyntaxError) {
        throw new TccApiError(400, "Formulário multipart inválido.");
      }
      throw error;
    }
    const allowedFields = new Set(["file", "secaoId", "categoria"]);
    if (Array.from(formData.keys()).some((key) => !allowedFields.has(key))) {
      throw new TccApiError(400, "O formulário contém campos não permitidos.");
    }
    if (
      formData.getAll("file").length !== 1 ||
      formData.getAll("categoria").length !== 1 ||
      formData.getAll("secaoId").length > 1
    ) {
      throw new TccApiError(400, "O formulário possui campos duplicados.");
    }
    const file = formData.get("file");
    if (!file || typeof file === "string") {
      throw new TccApiError(400, "Informe um arquivo para enviar.");
    }
    const rawSectionId = formData.get("secaoId");
    const category = formData.get("categoria");
    if (
      (rawSectionId !== null && typeof rawSectionId !== "string") ||
      typeof category !== "string"
    ) {
      throw new TccApiError(400, "Os metadados do arquivo são inválidos.");
    }
    const metadata = {
      ...(rawSectionId === null ? {} : { secaoId: rawSectionId }),
      categoria: category,
    };
    const created = await uploadTccProjectFile(
      userId,
      projectId,
      metadata,
      file,
    );
    return NextResponse.json(created, { status: 201 });
  });
}
