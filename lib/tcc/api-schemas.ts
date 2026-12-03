import { z } from "zod";
import { PapelMembroProjetoTcc } from "../generated/prisma/enums";
import {
  institutionalModelDefinitionSchema,
  versionStatusSchema,
} from "./model-definition.schema";
import {
  EscopoComentarioSecaoTcc,
  EstadoAncoraComentarioSecaoTcc,
  ModoSecaoTcc,
  StatusSecaoTcc,
} from "../generated/prisma/enums";
import { editorDocumentSchema } from "./editor-document.schema";
import { TCC_FILE_MAX_SIZE_BYTES } from "./file-config";
import { safeJsonSchema } from "./safe-json";

const optionalText = (max: number) =>
  z.string().trim().max(max).nullable().optional();
const dateTime = z.string().datetime({ offset: true });

export const tccResourceIdSchema = z.string().min(1).max(128);
export const tccExportQuerySchema = z
  .object({
    format: z.enum(["json", "md", "docx"]).default("json"),
    mode: z.enum(["draft", "official"]).default("draft"),
  })
  .strict();
export const tccConsolidatedQuerySchema = z
  .object({
    mode: z.enum(["draft", "official"]).default("draft"),
  })
  .strict();
export const tccNoQueryParamsSchema = z.object({}).strict();
export const tccActivityTypeSchema = z.enum([
  "PROJETO_CRIADO",
  "PROJETO_ATUALIZADO",
  "SECAO_CRIADA",
  "SECAO_ATUALIZADA",
  "VERSAO_SECAO_CRIADA",
  "COMENTARIO_CRIADO",
  "COMENTARIO_ATUALIZADO",
  "ARQUIVO_ADICIONADO",
  "TRANSICAO_WORKFLOW",
]);
export const tccProjectActivityQuerySchema = z
  .object({
    type: tccActivityTypeSchema.optional(),
    authorId: tccResourceIdSchema.optional(),
    sectionId: tccResourceIdSchema.optional(),
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const projectTransitionInputSchema = safeJsonSchema(
  z.discriminatedUnion("acao", [
    z.object({ acao: z.literal("SUBMETER_PARA_REVISAO") }).strict(),
    z
      .object({
        acao: z.literal("DEVOLVER_PARA_AJUSTES"),
        justificativa: z.string().trim().min(1).max(400),
      })
      .strict(),
    z
      .object({
        acao: z.literal("APROVAR"),
        justificativa: z.string().trim().min(1).max(400).optional(),
      })
      .strict(),
  ]),
);

export const modelListQuerySchema = z
  .object({
    ativo: z.enum(["true", "false"]).optional(),
    status: versionStatusSchema.optional(),
  })
  .strict();

export const createModelInputSchema = safeJsonSchema(
  z
    .object({ definition: institutionalModelDefinitionSchema })
    .strict()
    .superRefine(({ definition }, context) => {
      if (definition.status !== "RASCUNHO" || definition.version !== 1) {
        context.addIssue({
          code: "custom",
          message: "Um modelo novo deve iniciar na versão 1 em rascunho.",
          path: ["definition"],
        });
      }
    }),
);

export const updateModelMetadataSchema = safeJsonSchema(
  z
    .object({
      nome: z.string().trim().min(1).max(160).optional(),
      descricao: optionalText(2_000),
      instituicao: optionalText(160),
      ativo: z.boolean().optional(),
    })
    .strict()
    .refine((value) => Object.keys(value).length > 0, {
      message: "Informe ao menos um campo para atualizar.",
    }),
);

export const createDraftVersionSchema = safeJsonSchema(
  z.object({ sourceVersionId: z.string().min(1).max(128) }).strict(),
);

export const updateDraftVersionSchema = safeJsonSchema(
  z
    .object({
      changes: z.record(z.string(), z.unknown()),
    })
    .strict(),
);

export const transitionVersionSchema = safeJsonSchema(
  z
    .object({ nextStatus: z.enum(["PUBLICADA", "ARQUIVADA"]) })
    .strict(),
);

const authorInputSchema = z
  .object({
    nome: z.string().trim().min(1).max(200),
    email: z.string().trim().email().nullable().optional(),
    matricula: optionalText(100),
    curso: optionalText(160),
    instituicao: optionalText(160),
  })
  .strict();

const initialMemberRoleSchema = z.enum([
  PapelMembroProjetoTcc.COAUTOR_EDITOR,
  PapelMembroProjetoTcc.ORIENTADOR,
  PapelMembroProjetoTcc.REVISOR,
]);

const initialMemberSchema = z
  .object({
    usuarioId: z.string().trim().min(1).max(128),
    papel: initialMemberRoleSchema,
  })
  .strict();

const projectMemberSchema = z
  .object({
    usuarioId: z.string().trim().min(1).max(128),
    papel: z.nativeEnum(PapelMembroProjetoTcc),
  })
  .strict();

const sectionScheduleSchema = z
  .object({
    chave: z.string().trim().min(1).max(64),
    dataInicioPrevista: dateTime.nullable().optional(),
    dataEntregaPrevista: dateTime.nullable().optional(),
  })
  .strict()
  .refine(
    ({ dataInicioPrevista, dataEntregaPrevista }) =>
      !dataInicioPrevista ||
      !dataEntregaPrevista ||
      new Date(dataInicioPrevista) <= new Date(dataEntregaPrevista),
    {
      message:
        "A data de início prevista deve ser anterior ou igual à data de entrega.",
      path: ["dataEntregaPrevista"],
    },
  );

const projectDateFields = {
  dataInicioPrevista: dateTime.nullable().optional(),
  dataEntregaPrevista: dateTime.nullable().optional(),
  dataDefesaPrevista: dateTime.nullable().optional(),
};

export const createProjectInputSchema = safeJsonSchema(
  z
    .object({
      versaoModeloId: z.string().trim().min(1).max(128),
      titulo: z.string().trim().min(1).max(240),
      subtitulo: optionalText(240),
      resumo: optionalText(20_000),
      palavrasChave: z.array(z.string().trim().min(1).max(120)).max(100).default([]),
      instituicao: optionalText(160),
      curso: optionalText(160),
      programa: optionalText(160),
      campus: optionalText(160),
      cidade: optionalText(160),
      estado: optionalText(100),
      pais: optionalText(100),
      anoConclusao: z.number().int().min(1900).max(3000).nullable().optional(),
      ...projectDateFields,
      autores: z.array(authorInputSchema).max(100).default([]),
      membros: z.array(initialMemberSchema).max(100).default([]),
      cronogramaSecoes: z.array(sectionScheduleSchema).max(1_000).default([]),
    })
    .strict()
    .superRefine((project, context) => {
      if (
        project.dataInicioPrevista &&
        project.dataEntregaPrevista &&
        new Date(project.dataInicioPrevista) >
          new Date(project.dataEntregaPrevista)
      ) {
        context.addIssue({
          code: "custom",
          message:
            "A data de início prevista deve ser anterior ou igual à data de entrega.",
          path: ["dataEntregaPrevista"],
        });
      }

      const memberIds = project.membros.map((member) => member.usuarioId);
      if (new Set(memberIds).size !== memberIds.length) {
        context.addIssue({
          code: "custom",
          message: "Um usuário não pode aparecer mais de uma vez nos membros.",
          path: ["membros"],
        });
      }
      if (memberIds.includes("")) {
        context.addIssue({
          code: "custom",
          message: "usuarioId não pode ser vazio.",
          path: ["membros"],
        });
      }

      const sectionKeys = project.cronogramaSecoes.map((section) => section.chave);
      if (new Set(sectionKeys).size !== sectionKeys.length) {
        context.addIssue({
          code: "custom",
          message: "Cada seção pode ter apenas uma entrada no cronograma.",
          path: ["cronogramaSecoes"],
        });
      }
    }),
);

export const updateProjectInputSchema = safeJsonSchema(
  z
    .object({
      titulo: z.string().trim().min(1).max(240).optional(),
      subtitulo: optionalText(240),
      resumo: optionalText(20_000),
      palavrasChave: z.array(z.string().trim().min(1).max(120)).max(100).optional(),
      instituicao: optionalText(160),
      curso: optionalText(160),
      programa: optionalText(160),
      campus: optionalText(160),
      cidade: optionalText(160),
      estado: optionalText(100),
      pais: optionalText(100),
      anoConclusao: z.number().int().min(1900).max(3000).nullable().optional(),
      ...projectDateFields,
    })
    .strict()
    .refine((project) => Object.keys(project).length > 0, {
      message: "Informe ao menos um campo para atualizar.",
    })
    .refine(
      (project) =>
        !project.dataInicioPrevista ||
        !project.dataEntregaPrevista ||
        new Date(project.dataInicioPrevista) <=
          new Date(project.dataEntregaPrevista),
      {
        message:
          "A data de início prevista deve ser anterior ou igual à data de entrega.",
        path: ["dataEntregaPrevista"],
      },
    ),
);

export const replaceAuthorsInputSchema = safeJsonSchema(
  z.object({ autores: z.array(authorInputSchema).max(100) }).strict(),
);

export const replaceMembersInputSchema = safeJsonSchema(
  z
    .object({ membros: z.array(projectMemberSchema).max(100) })
    .strict()
    .superRefine(({ membros }, context) => {
      const userIds = membros.map((member) => member.usuarioId);
      if (new Set(userIds).size !== userIds.length) {
        context.addIssue({
          code: "custom",
          message: "Um usuário não pode aparecer mais de uma vez nos membros.",
          path: ["membros"],
        });
      }
      if (
        !membros.some(
          (member) => member.papel === PapelMembroProjetoTcc.PROPRIETARIO,
        )
      ) {
        context.addIssue({
          code: "custom",
          message: "O projeto deve manter ao menos um proprietário ativo.",
          path: ["membros"],
        });
      }
    }),
);

export const tccProjectMembersParamsSchema = z
  .object({ projectId: tccResourceIdSchema })
  .strict();

export const tccProjectMemberParamsSchema = z
  .object({
    projectId: tccResourceIdSchema,
    memberId: tccResourceIdSchema,
  })
  .strict();

export const tccProjectMembersQuerySchema = z
  .object({
    incluirInativos: z.enum(["true", "false"]).default("false"),
  })
  .strict();

export const addProjectMemberInputSchema = safeJsonSchema(
  z
    .object({
      usuarioId: z.string().trim().min(1).max(128).optional(),
      email: z.string().trim().email().max(254).optional(),
      papel: z.nativeEnum(PapelMembroProjetoTcc),
    })
    .strict()
    .refine(
      ({ usuarioId, email }) =>
        (usuarioId !== undefined) !== (email !== undefined),
      {
        message: "Informe exatamente um entre usuarioId e email.",
        path: ["usuarioId"],
      },
    ),
);

export const updateProjectMemberInputSchema = safeJsonSchema(
  z
    .object({
      papel: z.nativeEnum(PapelMembroProjetoTcc).optional(),
      ativo: z.boolean().optional(),
    })
    .strict()
    .refine((value) => Object.keys(value).length > 0, {
      message: "Informe ao menos um campo para atualizar o membro.",
    }),
);

const optionalIsoDate = z.string().datetime({ offset: true }).nullable().optional();

export const updateSectionInputSchema = safeJsonSchema(
  z
    .object({
      revisaoEsperada: z.number().int().min(0),
      titulo: z.string().trim().min(1).max(200).optional(),
      categoria: z.string().trim().min(1).max(120).optional(),
      modo: z.nativeEnum(ModoSecaoTcc).optional(),
      conteudoJson: editorDocumentSchema.optional(),
      status: z.nativeEnum(StatusSecaoTcc).optional(),
      concluida: z.boolean().optional(),
      dataInicioPrevista: optionalIsoDate,
      dataEntregaPrevista: optionalIsoDate,
    })
    .strict()
    .refine(
      (data) =>
        Object.keys(data).some((key) => key !== "revisaoEsperada"),
      { message: "Informe ao menos um campo para atualizar a seção." },
    ),
);

export const createSectionVersionInputSchema = safeJsonSchema(
  z
    .object({ resumo: z.string().trim().max(500).nullable().optional() })
    .strict(),
);

export const restoreSectionVersionInputSchema = safeJsonSchema(
  z
    .object({
      revisaoEsperada: z.number().int().min(0),
      resumo: z.string().trim().max(500).nullable().optional(),
    })
    .strict(),
);

const sectionCommentFields = {
  escopo: z.nativeEnum(EscopoComentarioSecaoTcc),
  blockId: z.string().trim().min(1).max(120).nullable().optional(),
  trechoCitado: z.string().trim().min(1).max(2_000).nullable().optional(),
  offsetInicio: z.number().int().min(0).nullable().optional(),
  offsetFim: z.number().int().min(0).nullable().optional(),
};

export const createSectionCommentInputSchema = safeJsonSchema(
  z
    .object({
      ...sectionCommentFields,
      conteudo: z.string().trim().min(1).max(5_000),
    })
    .strict()
    .superRefine((data, context) => {
      if (data.escopo === EscopoComentarioSecaoTcc.GERAL) {
        for (const field of [
          "blockId",
          "trechoCitado",
          "offsetInicio",
          "offsetFim",
        ] as const) {
          if (data[field] !== undefined && data[field] !== null) {
            context.addIssue({
              code: "custom",
              path: [field],
              message: "Comentários gerais não possuem âncora de trecho.",
            });
          }
        }
      } else if (!data.blockId) {
        context.addIssue({
          code: "custom",
          path: ["blockId"],
          message: "Comentário de trecho exige blockId.",
        });
      }
      if (
        data.offsetInicio != null &&
        data.offsetFim != null &&
        data.offsetFim < data.offsetInicio
      ) {
        context.addIssue({
          code: "custom",
          path: ["offsetFim"],
          message: "offsetFim deve ser maior ou igual a offsetInicio.",
        });
      }
    }),
);

export const updateSectionCommentInputSchema = safeJsonSchema(
  z
    .object({
      conteudo: z.string().trim().min(1).max(5_000).optional(),
      resolvido: z.boolean().optional(),
      estadoAncora: z.nativeEnum(EstadoAncoraComentarioSecaoTcc).optional(),
      blockId: z.string().trim().min(1).max(120).nullable().optional(),
      trechoCitado: z.string().trim().min(1).max(2_000).nullable().optional(),
      offsetInicio: z.number().int().min(0).nullable().optional(),
      offsetFim: z.number().int().min(0).nullable().optional(),
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, {
      message: "Informe ao menos um campo para atualizar o comentário.",
    })
    .superRefine((data, context) => {
      if (
        data.offsetInicio != null &&
        data.offsetFim != null &&
        data.offsetFim < data.offsetInicio
      ) {
        context.addIssue({
          code: "custom",
          path: ["offsetFim"],
          message: "offsetFim deve ser maior ou igual a offsetInicio.",
        });
      }
    }),
);

export const uploadTccFileMetadataInputSchema = safeJsonSchema(
  z
    .object({
      secaoId: z.string().trim().min(1).max(128).nullable().optional(),
      categoria: z.enum([
        "IMAGEM_CONTEUDO",
        "ANEXO_DOCUMENTO",
        "REFERENCIA",
      ]),
    })
    .strict(),
);

export const uploadTccFileInputSchema = safeJsonSchema(
  z
    .object({
      secaoId: z.string().trim().min(1).max(128).nullable().optional(),
      categoria: z.enum([
        "IMAGEM_CONTEUDO",
        "ANEXO_DOCUMENTO",
        "REFERENCIA",
      ]),
      nomeOriginal: z.string().trim().min(1).max(255),
      mimeType: z.string().trim().min(1).max(120),
      tamanhoBytes: z.number().int().positive().max(TCC_FILE_MAX_SIZE_BYTES),
    })
    .strict()
    .superRefine((data, context) => {
      if (data.categoria === "IMAGEM_CONTEUDO" && !data.mimeType.startsWith("image/")) {
        context.addIssue({
          code: "custom",
          path: ["mimeType"],
          message: "A categoria de imagem exige um tipo MIME de imagem.",
        });
      }
    }),
);

export type CreateProjectInput = z.infer<typeof createProjectInputSchema>;
export type AuthorInput = z.infer<typeof authorInputSchema>;
export type InitialMemberInput = z.infer<typeof initialMemberSchema>;
export type ProjectMemberInput = z.infer<typeof projectMemberSchema>;
export type UpdateSectionInput = z.infer<typeof updateSectionInputSchema>;
export type CreateSectionCommentInput = z.infer<
  typeof createSectionCommentInputSchema
>;
export type UpdateSectionCommentInput = z.infer<
  typeof updateSectionCommentInputSchema
>;
