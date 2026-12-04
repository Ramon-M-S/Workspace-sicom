"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Logo } from "@/components/layout/logo";

const THEME_STORAGE_KEY = "prumo-theme";

type PaletteId = "norte" | "grafite" | "indigo" | "classico";
type ThemeMode = "light" | "dim" | "dark";

interface ColorSwatch {
  name: string;
  hex: string;
  role: string;
  text: string;
  border?: boolean;
}

interface ThemeTokens {
  pageBg: string;
  coverBg: string;
  cardBg: string;
  subtleBg: string;
  mutedBoxBg: string;
  border: string;
  primary: string;
  primaryText: string;
  accent: string;
  accentText: string;
  highlightBg: string;
  highlightBorder: string;
  highlightText: string;
  text: string;
  mutedText: string;
  swatches: ColorSwatch[];
}

interface PaletteConfig {
  id: PaletteId;
  label: string;
  tagline: string;
  light: ThemeTokens;
  dim: ThemeTokens;
  dark: ThemeTokens;
}

const PALETTES: Record<PaletteId, PaletteConfig> = {
  norte: {
    id: "norte",
    label: "Norte Azul & Cobre",
    tagline: "Precisão de bússola com acolhimento humano",
    light: {
      pageBg: "#EAE5DC",
      coverBg: "#F6F3EC",
      cardBg: "#F6F3EC",
      subtleBg: "#EFECE3",
      mutedBoxBg: "#E5E0D5",
      border: "#D8D1C5",
      primary: "#1B365D",
      primaryText: "#F6F3EC",
      accent: "#D96B43",
      accentText: "#FFFFFF",
      highlightBg: "#E4ECEF",
      highlightBorder: "#9FB8C4",
      highlightText: "#142B4A",
      text: "#18202C",
      mutedText: "#4E5766",
      swatches: [
        { name: "Azul-Norte", hex: "#1B365D", role: "Marca, títulos e ações principais.", text: "#F6F3EC" },
        { name: "Papel Marfim", hex: "#F6F3EC", role: "Superfície fosca sem reflexo.", text: "#18202C", border: true },
        { name: "Cobre", hex: "#D96B43", role: "Aponta o próximo passo.", text: "#FFFFFF" },
        { name: "Horizonte", hex: "#E4ECEF", role: "Cor de transição para destaques e dicas.", text: "#142B4A", border: true },
        { name: "Ardósia", hex: "#4E5766", role: "Textos de apoio e legendas.", text: "#F6F3EC" },
      ],
    },
    dim: {
      pageBg: "#1F2633",
      coverBg: "#273040",
      cardBg: "#273040",
      subtleBg: "#2F394B",
      mutedBoxBg: "#1E2532",
      border: "#3D495E",
      primary: "#8CB4E8",
      primaryText: "#161C26",
      accent: "#E8845F",
      accentText: "#161C26",
      highlightBg: "#334257",
      highlightBorder: "#567091",
      highlightText: "#F3EFE6",
      text: "#F3EFE6",
      mutedText: "#BCC4D1",
      swatches: [
        { name: "Crepúsculo Azul", hex: "#273040", role: "Superfície intermediária de meia-luz.", text: "#F3EFE6", border: true },
        { name: "Ardósia Média", hex: "#2F394B", role: "Blocos internos com contraste suave.", text: "#F3EFE6", border: true },
        { name: "Azul-Céu", hex: "#8CB4E8", role: "Títulos e ações nítidas sem ofuscar.", text: "#161C26" },
        { name: "Bruma Realce", hex: "#334257", role: "Transição que ilumina avisos e citações.", text: "#F3EFE6", border: true },
        { name: "Cobre Suave", hex: "#E8845F", role: "Indicador de avanço e etapas.", text: "#161C26" },
      ],
    },
    dark: {
      pageBg: "#070B14",
      coverBg: "#0B111E",
      cardBg: "#131C2E",
      subtleBg: "#0E1626",
      mutedBoxBg: "#1A253B",
      border: "#253452",
      primary: "#E8845F",
      primaryText: "#0B111E",
      accent: "#E8845F",
      accentText: "#0B111E",
      highlightBg: "#192942",
      highlightBorder: "#355380",
      highlightText: "#F3F4F6",
      text: "#F3F4F6",
      mutedText: "#A3B0C2",
      swatches: [
        { name: "Azul-Abissal", hex: "#0B111E", role: "Fundo principal noturno.", text: "#F3F4F6", border: true },
        { name: "Carta Noturna", hex: "#131C2E", role: "Cards e blocos de escrita.", text: "#F3F4F6", border: true },
        { name: "Cobre Claro", hex: "#E8845F", role: "Ações principais e marcos.", text: "#0B111E" },
        { name: "Azul-Farol", hex: "#192942", role: "Transição que destaca informações-chave.", text: "#F3F4F6", border: true },
        { name: "Névoa", hex: "#A3B0C2", role: "Textos secundários com alta leitura.", text: "#0B111E" },
      ],
    },
  },

  grafite: {
    id: "grafite",
    label: "Grafite & Âmbar",
    tagline: "Minimalismo editorial para foco absoluto na escrita",
    light: {
      pageBg: "#E6E5E1",
      coverBg: "#F4F3EF",
      cardBg: "#F4F3EF",
      subtleBg: "#ECEBE6",
      mutedBoxBg: "#E2E0DA",
      border: "#D4D2CA",
      primary: "#1C1C1F",
      primaryText: "#F4F3EF",
      accent: "#DC911B",
      accentText: "#1C1C1F",
      highlightBg: "#F5ECD8",
      highlightBorder: "#D9B97C",
      highlightText: "#292214",
      text: "#1C1C1F",
      mutedText: "#525258",
      swatches: [
        { name: "Carvão", hex: "#1C1C1F", role: "Títulos, marca e botões principais.", text: "#F4F3EF" },
        { name: "Papel Fosco", hex: "#F4F3EF", role: "Superfície natural sem reflexo.", text: "#1C1C1F", border: true },
        { name: "Âmbar", hex: "#DC911B", role: "Conquistas e próximo passo.", text: "#1C1C1F" },
        { name: "Creme Areia", hex: "#F5ECD8", role: "Transição quente para dar destaque.", text: "#292214", border: true },
        { name: "Zinco", hex: "#525258", role: "Textos de apoio e metadados.", text: "#F4F3EF" },
      ],
    },
    dim: {
      pageBg: "#242321",
      coverBg: "#2D2C29",
      cardBg: "#2D2C29",
      subtleBg: "#363531",
      mutedBoxBg: "#22211F",
      border: "#474540",
      primary: "#F5B849",
      primaryText: "#1C1B19",
      accent: "#E5A32E",
      accentText: "#1C1B19",
      highlightBg: "#3E3A30",
      highlightBorder: "#73674B",
      highlightText: "#F5F2EB",
      text: "#F5F2EB",
      mutedText: "#C4C0B6",
      swatches: [
        { name: "Sépia Grafite", hex: "#2D2C29", role: "Fundo intermediário aconchegante.", text: "#F5F2EB", border: true },
        { name: "Pedra Quente", hex: "#363531", role: "Superfície de blocos e cartões.", text: "#F5F2EB", border: true },
        { name: "Âmbar Solar", hex: "#F5B849", role: "Destaque principal de ação e títulos.", text: "#1C1B19" },
        { name: "Ocre Suave", hex: "#3E3A30", role: "Cor de transição para realçar notas.", text: "#F5F2EB", border: true },
        { name: "Linho Cinza", hex: "#C4C0B6", role: "Legendas e textos secundários.", text: "#1C1B19" },
      ],
    },
    dark: {
      pageBg: "#050506",
      coverBg: "#09090B",
      cardBg: "#141417",
      subtleBg: "#101013",
      mutedBoxBg: "#1E1E22",
      border: "#2A2A2F",
      primary: "#F5B041",
      primaryText: "#09090B",
      accent: "#F5B041",
      accentText: "#09090B",
      highlightBg: "#262117",
      highlightBorder: "#594A2C",
      highlightText: "#FAFAFA",
      text: "#FAFAFA",
      mutedText: "#A8A8B0",
      swatches: [
        { name: "Obsidiana", hex: "#09090B", role: "Fundo escuro sem distrações.", text: "#FAFAFA", border: true },
        { name: "Grafite Escuro", hex: "#141417", role: "Cards e blocos de trabalho.", text: "#FAFAFA", border: true },
        { name: "Âmbar Solar", hex: "#F5B041", role: "Ponto focal e ações principais.", text: "#09090B" },
        { name: "Bronze Escuro", hex: "#262117", role: "Transição que ilumina informações.", text: "#FAFAFA", border: true },
        { name: "Cinza Claro", hex: "#A8A8B0", role: "Textos de apoio legíveis.", text: "#09090B" },
      ],
    },
  },

  indigo: {
    id: "indigo",
    label: "Índigo & Sálvia",
    tagline: "Energia contemporânea, calma e fluida",
    light: {
      pageBg: "#E3E6F0",
      coverBg: "#F2F4FA",
      cardBg: "#F2F4FA",
      subtleBg: "#E9ECF5",
      mutedBoxBg: "#DFE3EE",
      border: "#CED4E4",
      primary: "#2E2A85",
      primaryText: "#F2F4FA",
      accent: "#0D9F6E",
      accentText: "#FFFFFF",
      highlightBg: "#E2F2EC",
      highlightBorder: "#8CCAB4",
      highlightText: "#13382C",
      text: "#1E1B4B",
      mutedText: "#4F5373",
      swatches: [
        { name: "Índigo", hex: "#2E2A85", role: "Títulos e ações principais.", text: "#F2F4FA" },
        { name: "Papel Gelo", hex: "#F2F4FA", role: "Superfície acetinada suave.", text: "#1E1B4B", border: true },
        { name: "Sálvia Viva", hex: "#0D9F6E", role: "Etapas concluídas e progresso.", text: "#FFFFFF" },
        { name: "Menta Clara", hex: "#E2F2EC", role: "Transição que destaca informações.", text: "#13382C", border: true },
        { name: "Lavanda Cinza", hex: "#4F5373", role: "Textos secundários e datas.", text: "#F2F4FA" },
      ],
    },
    dim: {
      pageBg: "#212438",
      coverBg: "#2A2E47",
      cardBg: "#2A2E47",
      subtleBg: "#333856",
      mutedBoxBg: "#1F2235",
      border: "#43496E",
      primary: "#A5B4FC",
      primaryText: "#181A29",
      accent: "#34D399",
      accentText: "#181A29",
      highlightBg: "#2D424A",
      highlightBorder: "#4F7A7D",
      highlightText: "#F1F5F9",
      text: "#F1F5F9",
      mutedText: "#C1C7DE",
      swatches: [
        { name: "Crepúsculo Índigo", hex: "#2A2E47", role: "Fundo intermediário equilibrado.", text: "#F1F5F9", border: true },
        { name: "Lavanda Escura", hex: "#333856", role: "Cards internos e painéis.", text: "#F1F5F9", border: true },
        { name: "Índigo Claro", hex: "#A5B4FC", role: "Destaque suave para títulos e botões.", text: "#181A29" },
        { name: "Sálvia Média", hex: "#2D424A", role: "Transição para realçar conteúdos.", text: "#F1F5F9", border: true },
        { name: "Menta", hex: "#34D399", role: "Sinaliza progresso e foco ativo.", text: "#181A29" },
      ],
    },
    dark: {
      pageBg: "#060811",
      coverBg: "#090C18",
      cardBg: "#111629",
      subtleBg: "#0D1222",
      mutedBoxBg: "#19203B",
      border: "#252F52",
      primary: "#818CF8",
      primaryText: "#090C18",
      accent: "#34D399",
      accentText: "#090C18",
      highlightBg: "#162A36",
      highlightBorder: "#2D5A66",
      highlightText: "#F1F5F9",
      text: "#F1F5F9",
      mutedText: "#9BA7BD",
      swatches: [
        { name: "Noite", hex: "#090C18", role: "Fundo imersivo noturno.", text: "#F1F5F9", border: true },
        { name: "Cosmos", hex: "#111629", role: "Superfície de cards e editor.", text: "#F1F5F9", border: true },
        { name: "Índigo Suave", hex: "#818CF8", role: "Títulos e ações principais.", text: "#090C18" },
        { name: "Abismo Turquesa", hex: "#162A36", role: "Transição que destaca dicas e avisos.", text: "#F1F5F9", border: true },
        { name: "Menta", hex: "#34D399", role: "Progresso e metas concluídas.", text: "#090C18" },
      ],
    },
  },

  classico: {
    id: "classico",
    label: "Azul Clássico & Turquesa",
    tagline: "Elegância acadêmica com frescor e precisão",
    light: {
      pageBg: "#E4E8E7",
      coverBg: "#F3F5F4",
      cardBg: "#F3F5F4",
      subtleBg: "#E9EDEC",
      mutedBoxBg: "#DFE5E3",
      border: "#CDD6D4",
      primary: "#0A1828",
      primaryText: "#F3F5F4",
      accent: "#178582",
      accentText: "#FFFFFF",
      highlightBg: "#F6EBD4",
      highlightBorder: "#D4A347",
      highlightText: "#1C160A",
      text: "#0A1828",
      mutedText: "#4A5964",
      swatches: [
        { name: "Azul Clássico", hex: "#0A1828", role: "Autoridade nos títulos e ações.", text: "#F3F5F4" },
        { name: "Turquesa", hex: "#178582", role: "Clareza e fluidez no progresso.", text: "#FFFFFF" },
        { name: "Ouro Nobre", hex: "#C4881D", role: "Destaque evidente para conquistas e marcos.", text: "#FFFFFF" },
        { name: "Brisa Dourada", hex: "#F6EBD4", role: "Transição quente que ilumina citações e avisos.", text: "#1C160A", border: true },
        { name: "Papel Névoa", hex: "#F3F5F4", role: "Superfície fosca confortável.", text: "#0A1828", border: true },
      ],
    },
    dim: {
      pageBg: "#18293A",
      coverBg: "#1F3449",
      cardBg: "#1F3449",
      subtleBg: "#263F57",
      mutedBoxBg: "#162534",
      border: "#345270",
      primary: "#E5A93B",
      primaryText: "#0A1828",
      accent: "#24A8A4",
      accentText: "#07141C",
      highlightBg: "#2B3C47",
      highlightBorder: "#C99332",
      highlightText: "#F7F3EA",
      text: "#F3F5F4",
      mutedText: "#B8C7D4",
      swatches: [
        { name: "Azul Entardecer", hex: "#1F3449", role: "Superfície intermediária serena.", text: "#F3F5F4", border: true },
        { name: "Baía Média", hex: "#263F57", role: "Cards internos com contraste suave.", text: "#F3F5F4", border: true },
        { name: "Turquesa Claro", hex: "#24A8A4", role: "Etapas ativas e próximos passos.", text: "#07141C" },
        { name: "Âmbar Velado", hex: "#2B3C47", role: "Transição que realça blocos-chave.", text: "#F7F3EA", border: true },
        { name: "Ouro Solar", hex: "#E5A93B", role: "Títulos e ações evidentes em meia-luz.", text: "#0A1828" },
      ],
    },
    dark: {
      pageBg: "#06101B",
      coverBg: "#0A1828",
      cardBg: "#102338",
      subtleBg: "#0D1D2F",
      mutedBoxBg: "#162E47",
      border: "#214061",
      primary: "#EAB344",
      primaryText: "#0A1828",
      accent: "#178582",
      accentText: "#FFFFFF",
      highlightBg: "#1A2E3B",
      highlightBorder: "#C8922E",
      highlightText: "#F8F5EE",
      text: "#F3F5F4",
      mutedText: "#9FB3C2",
      swatches: [
        { name: "Azul Clássico", hex: "#0A1828", role: "Fundo principal noturno.", text: "#F3F5F4", border: true },
        { name: "Mar Profundo", hex: "#102338", role: "Cards e blocos de escrita.", text: "#F3F5F4", border: true },
        { name: "Turquesa", hex: "#178582", role: "Destaque ativo e indicadores.", text: "#FFFFFF" },
        { name: "Ouro Velado", hex: "#1A2E3B", role: "Transição que dá realce sem ofuscar.", text: "#F8F5EE", border: true },
        { name: "Ouro Vivo", hex: "#EAB344", role: "Títulos, botões e marcos com presença.", text: "#0A1828" },
      ],
    },
  },
};

const voiceComparisons = [
  {
    situation: "Quando uma entrega passa da data",
    avoid: "Atenção: você está com 3 dias de atraso na entrega do capítulo.",
    use: "Vamos recalibrar a rota? Veja o que dá para ajustar hoje sem pressa.",
  },
  {
    situation: "Ao abrir uma etapa nova",
    avoid: "Erro crítico: metodologia incompleta. Preencha todos os campos.",
    use: "Respire. Comece definindo o tipo de pesquisa — o resto vem em seguida.",
  },
  {
    situation: "Ao concluir uma tarefa",
    avoid: "Tarefa concluída com sucesso.",
    use: "Mais um passo firme. Seu referencial teórico já ganhou forma.",
  },
];

export function BrandbookContent() {
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [paletteId, setPaletteId] = useState<PaletteId>("classico");

  useEffect(() => {
    const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (storedTheme === "light" || storedTheme === "dark") {
      setTheme(storedTheme);
    } else if (storedTheme === "twilight") {
      setTheme("dim");
    }

    const syncTheme = (event: StorageEvent) => {
      if (event.newValue === "light" || event.newValue === "dark") {
        setTheme(event.newValue);
      } else if (event.newValue === "twilight") {
        setTheme("dim");
      }
    };

    window.addEventListener("storage", syncTheme);
    return () => window.removeEventListener("storage", syncTheme);
  }, []);

  const changeTheme = (nextTheme: ThemeMode) => {
    setTheme(nextTheme);
    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      nextTheme === "dim" ? "twilight" : nextTheme,
    );
  };

  const palette = PALETTES[paletteId];
  const tokens = palette[theme];
  const isLight = theme === "light";

  const modeLabel =
    theme === "light" ? "Modo Claro" : theme === "dim" ? "Modo Crepúsculo" : "Modo Escuro";

  return (
    <div
      style={{
        backgroundColor: tokens.pageBg,
        color: tokens.text,
      }}
      className="prumo-theme min-h-screen transition-colors duration-300 print:!bg-white print:!text-[#111827]"
      data-theme={theme === "dim" ? "twilight" : theme}
    >
      {/* Barra flutuante de controle (Paleta + 3 Modos) */}
      <div className="sticky top-4 z-30 mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-4 pt-4 print:hidden">
        {/* Seletor das 4 paletas */}
        <div
          role="group"
          aria-label="Escolher paleta de cores"
          style={{
            backgroundColor: tokens.cardBg,
            borderColor: tokens.border,
          }}
          className="inline-flex flex-wrap items-center gap-1 rounded-full border p-1 shadow-sm backdrop-blur-md"
        >
          {(Object.values(PALETTES) as PaletteConfig[]).map((item) => {
            const active = item.id === paletteId;
            const previewColor = item[theme].primary;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setPaletteId(item.id)}
                aria-pressed={active}
                style={
                  active
                    ? {
                        backgroundColor: tokens.primary,
                        color: tokens.primaryText,
                      }
                    : { color: tokens.mutedText }
                }
                className="flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold transition-all"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full border border-black/15"
                  style={{ backgroundColor: previewColor }}
                  aria-hidden="true"
                />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Seletor Claro / Crepúsculo / Escuro */}
        <div
          role="group"
          aria-label="Alternar tema de visualização"
          style={{
            backgroundColor: tokens.cardBg,
            borderColor: tokens.border,
          }}
          className="inline-flex items-center gap-1 rounded-full border p-1 shadow-sm backdrop-blur-md"
        >
          {(
            [
              { id: "light", label: "Claro", icon: <SunIcon /> },
              { id: "dim", label: "Crepúsculo", icon: <TwilightIcon /> },
              { id: "dark", label: "Escuro", icon: <MoonIcon /> },
            ] as const
          ).map((mode) => {
            const active = theme === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => changeTheme(mode.id)}
                aria-pressed={active}
                style={
                  active
                    ? {
                        backgroundColor: tokens.primary,
                        color: tokens.primaryText,
                      }
                    : { color: tokens.mutedText }
                }
                className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all"
              >
                {mode.icon}
                {mode.label}
              </button>
            );
          })}
        </div>
      </div>

      <main
         style={{ backgroundColor: tokens.pageBg }}
        className="mx-auto w-full px-4 pb-16 pt-4 transition-colors duration-300 print:!bg-white"
     >
        <div className="mx-auto max-w-4xl space-y-8 print:max-w-none print:space-y-0">
          {/* Capa */}
          <section
            style={{
              backgroundColor: tokens.coverBg,
              borderColor: tokens.border,
            }}
            className="page-break flex min-h-[72vh] flex-col items-center justify-center rounded-3xl border px-8 py-16 text-center shadow-sm transition-colors print:h-[257mm] print:min-h-0 print:break-after-page print:rounded-none print:border-0 print:!bg-[#FAF9F6] print:!text-[#111827] print:shadow-none"
          >
            {/* Logo sempre no modo original (invertida apenas nos fundos escuros para manter contraste do cordão) */}
            <Logo
              size={140}
              variant={isLight ? "color" : "inverted"}
              decorative
              className="mb-8"
            />
            <p
              style={{ color: tokens.mutedText }}
              className="mb-3 text-xs font-semibold uppercase tracking-[0.26em]"
            >
              Identidade & Expressão · {palette.label}
            </p>
            <h1 className="font-display text-5xl font-semibold leading-tight sm:text-6xl">
              Guia de Marca
              <span style={{ color: tokens.primary }} className="mt-1 block">
                Prumo
              </span>
            </h1>
            <p
              style={{ color: tokens.mutedText }}
              className="mt-6 max-w-md font-display text-2xl italic"
            >
              O GPS do seu TCC — para trocar a ansiedade da página em branco por direção.
            </p>
            <p
              style={{ color: tokens.mutedText }}
              className="mt-16 text-sm"
            >
              Edição 2026 · {modeLabel}
            </p>
          </section>

          {/* 01. Essência */}
          <SectionCard tokens={tokens}>
            <SectionHeading
              tokens={tokens}
              number="01"
              title="Por que existimos"
              subtitle="A essência que guia cada decisão de produto e texto"
            />
            <p
              style={{ color: tokens.mutedText }}
              className="mt-5 max-w-2xl leading-relaxed"
            >
              Fazer um TCC não precisa ser uma jornada solitária nem paralisante. O Prumo
              nasce para quebrar um desafio gigante em passos possíveis, devolvendo ao
              estudante a calma para pensar e o orgulho do próprio trabalho.
            </p>

            <div className="mt-8 grid gap-4 sm:grid-cols-3 print:grid-cols-3">
              <InfoCard tokens={tokens} title="Nosso papel">
                Dar clareza sobre o que fazer agora, sem atropelar o tempo nem substituir a
                autoria de quem escreve.
              </InfoCard>
              <InfoCard tokens={tokens} title="Como atuamos">
                Com o método de um <strong>orientador experiente</strong> e o acolhimento de
                quem entende o peso dessa etapa.
              </InfoCard>
              <InfoCard tokens={tokens} title="Nosso jeito">
                <strong>Sereno</strong> na forma, <strong>prático</strong> na orientação e{" "}
                <strong>encorajador</strong> em cada conquista.
              </InfoCard>
            </div>

            {/* Bloco usando a cor de transição para dar realce sem apagar o texto */}
            <blockquote
              style={{
                backgroundColor: tokens.highlightBg,
                borderLeftColor: tokens.primary,
                borderLeftWidth: "4px",
                color: tokens.highlightText,
              }}
              className="mt-8 rounded-r-2xl border-l-4 p-6 font-display text-2xl leading-snug"
            >
              “Você cuida do seu TCC; o Prumo cuida do caminho.”
            </blockquote>
          </SectionCard>

          {/* 02. O Logotipo */}
          <SectionCard tokens={tokens}>
            <SectionHeading
              tokens={tokens}
              number="02"
              title="O Logotipo"
              subtitle="Pêndulo em Movimento — cores oficiais da marca"
            />
            <p
              style={{ color: tokens.mutedText }}
              className="mt-5 max-w-2xl leading-relaxed"
            >
              Na arquitetura, o prumo encontra o eixo certo antes de qualquer parede subir.
              Nosso símbolo mantém sempre suas cores originais (Pinho, Latão e Linho) em
              um traço contínuo em &ldquo;S&rdquo; que conecta a ancoragem à entrega final.
            </p>

            <div className="mt-8 grid gap-4 sm:grid-cols-3 print:grid-cols-3">
              <LogoCard
                label="Cor original · Fundo claro"
                style={{
                  backgroundColor: "#F5F7F2",
                  borderColor: "#D8DDD3",
                  color: "#18352F",
                }}
              >
                <Logo size={92} variant="color" decorative />
              </LogoCard>
              <LogoCard
                label="Monocromático · Pinho"
                style={{
                  backgroundColor: "#F5F7F2",
                  borderColor: "#D8DDD3",
                  color: "#18352F",
                }}
              >
                <Logo size={92} variant="monochrome" decorative />
              </LogoCard>
              <LogoCard
                label="Invertido · Fundo escuro"
                style={{
                  backgroundColor: "#164E45",
                  borderColor: "#164E45",
                  color: "#F5F7F2",
                }}
              >
                <Logo size={92} variant="inverted" decorative />
              </LogoCard>
            </div>

            <p
              style={{ color: tokens.mutedText }}
              className="mt-6 text-sm leading-relaxed"
            >
              Deixe o símbolo respirar: respeite suas proporções originais e evite sombras,
              inclinações ou contornos que tirem a leveza do traço em telas menores.
            </p>
          </SectionCard>

          {/* 03. Paleta de Cores */}
          <SectionCard tokens={tokens}>
            <SectionHeading
              tokens={tokens}
              number="03"
              title={`Paleta · ${palette.label}`}
              subtitle={`${palette.tagline} (${modeLabel})`}
            />
            <p
              style={{ color: tokens.mutedText }}
              className="mt-5 max-w-2xl leading-relaxed"
            >
              Cada paleta conta com uma <strong>cor de transição</strong> calibrada para o{" "}
              {modeLabel.toLowerCase()}, garantindo que dicas, citações e informações
              importantes ganhem destaque com alto contraste e zero sensação de texto apagado.
            </p>

            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-5 print:grid-cols-5">
              {tokens.swatches.map((color) => (
                <div key={color.name} className="break-inside-avoid flex flex-col">
                  <div
                    className="flex aspect-[4/3] items-end justify-between rounded-2xl p-3.5 sm:aspect-square print:rounded-lg"
                    style={{
                      backgroundColor: color.hex,
                      color: color.text,
                      border: color.border ? `1px solid ${tokens.border}` : "none",
                    }}
                    role="img"
                    aria-label={`${color.name} ${color.hex}`}
                  >
                    <span className="text-sm font-semibold">{color.name}</span>
                  </div>
                  <p className="mt-2.5 font-mono text-xs font-semibold tracking-wide">
                    {color.hex}
                  </p>
                  <p
                    style={{ color: tokens.mutedText }}
                    className="mt-1 text-xs leading-relaxed"
                  >
                    {color.role}
                  </p>
                </div>
              ))}
            </div>
          </SectionCard>

          {/* 04. Tipografia */}
          <SectionCard tokens={tokens}>
            <SectionHeading
              tokens={tokens}
              number="04"
              title="Tipografia"
              subtitle="O encontro entre o rigor acadêmico e a clareza digital"
            />

            <div className="mt-8 grid gap-8 md:grid-cols-2 print:grid-cols-2">
              <div
                style={{
                  backgroundColor: tokens.subtleBg,
                  borderColor: tokens.border,
                }}
                className="break-inside-avoid rounded-2xl border p-6"
              >
                <p
                  style={{ color: tokens.mutedText }}
                  className="mb-3 text-xs font-semibold uppercase tracking-wider"
                >
                  Newsreader · Voz Editorial
                </p>
                <p
                  style={{ color: tokens.primary }}
                  className="font-display text-4xl leading-tight"
                >
                  A clareza abre o caminho.
                </p>
                <p
                  style={{ color: tokens.mutedText }}
                  className="mt-4 text-sm leading-relaxed"
                >
                  Entra nos títulos, marcos de capítulo e mensagens de incentivo. Traz o
                  peso humano dos livros sem parecer distante ou formal demais.
                </p>
              </div>

              <div
                style={{
                  backgroundColor: tokens.subtleBg,
                  borderColor: tokens.border,
                }}
                className="break-inside-avoid rounded-2xl border p-6"
              >
                <p
                  style={{ color: tokens.mutedText }}
                  className="mb-3 text-xs font-semibold uppercase tracking-wider"
                >
                  Source Sans 3 · Interface & Leitura
                </p>
                <p className="font-sans text-base leading-relaxed">
                  O Prumo organiza o percurso do TCC e mostra qual é o próximo passo. O
                  estudante mantém a autoria do trabalho e avança no próprio ritmo, com
                  método e tranquilidade.
                </p>
                <p
                  style={{ color: tokens.mutedText }}
                  className="mt-4 text-sm leading-relaxed"
                >
                  Sustenta instruções, formulários, botões e cronogramas. Em prazos e
                  contadores, usamos algarismos tabulares para manter tudo alinhado.
                </p>
              </div>
            </div>
          </SectionCard>

          {/* 05. Tom de Voz */}
          <SectionCard tokens={tokens}>
            <SectionHeading
              tokens={tokens}
              number="05"
              title="Como falamos"
              subtitle="Um mentor ao lado da mesa, nunca um fiscal de prazos"
            />
            <p
              style={{ color: tokens.mutedText }}
              className="mt-5 max-w-2xl leading-relaxed"
            >
              Quem escreve um TCC já carrega pressão suficiente. Nossa escrita tira o peso dos
              ombros, troca cobrança por direção e celebra cada avanço real.
            </p>

            <div className="mt-8 space-y-4">
              {voiceComparisons.map((item) => (
                <div
                  key={item.situation}
                  style={{
                    backgroundColor: tokens.subtleBg,
                    borderColor: tokens.border,
                  }}
                  className="break-inside-avoid rounded-2xl border p-5"
                >
                  <p
                    style={{ color: tokens.mutedText }}
                    className="text-xs font-semibold uppercase tracking-wider"
                  >
                    {item.situation}
                  </p>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2 print:grid-cols-2">
                    <div
                      style={{
                        backgroundColor: tokens.mutedBoxBg,
                        color: tokens.mutedText,
                      }}
                      className="rounded-xl p-3.5 text-sm"
                    >
                      <span className="mb-1 block text-xs font-semibold">
                        Evitamos
                      </span>
                      “{item.avoid}”
                    </div>
                    <div
                      style={{
                        backgroundColor: tokens.highlightBg,
                        color: tokens.highlightText,
                      }}
                      className="rounded-xl p-3.5 text-sm"
                    >
                      <span
                        style={{ color: tokens.primary }}
                        className="mb-1 block text-xs font-semibold"
                      >
                        Preferimos
                      </span>
                      “{item.use}”
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div
              style={{ color: tokens.mutedText }}
              className="mt-6 flex flex-wrap items-center gap-2 text-sm"
            >
              <span style={{ color: tokens.text }} className="font-semibold">
                Expressões da casa:
              </span>
              {["Respire", "Próximo passo", "Vamos juntos", "No seu ritmo"].map((tag) => (
                <span
                  key={tag}
                  style={{
                    backgroundColor: tokens.highlightBg,
                    color: tokens.highlightText,
                  }}
                  className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold"
                >
                  <span
                    style={{ backgroundColor: tokens.accent }}
                    className="h-1.5 w-1.5 rounded-full"
                    aria-hidden="true"
                  />
                  {tag}
                </span>
              ))}
            </div>
          </SectionCard>

          {/* 06. Aplicações Práticas */}
          <SectionCard tokens={tokens} isLast>
            <SectionHeading
              tokens={tokens}
              number="06"
              title="A identidade na prática"
              subtitle="Pequenos detalhes que mantêm a calma na interface"
            />

            <div className="mt-8 grid gap-6 md:grid-cols-2 print:grid-cols-2">
              <div
                style={{
                  backgroundColor: tokens.subtleBg,
                  borderColor: tokens.border,
                }}
                className="break-inside-avoid flex flex-col justify-between rounded-2xl border p-6"
              >
                <div>
                  <p
                    style={{ color: tokens.mutedText }}
                    className="mb-3 text-xs font-semibold uppercase tracking-wider"
                  >
                    Convite à ação
                  </p>
                  <p
                    style={{ color: tokens.mutedText }}
                    className="text-sm leading-relaxed"
                  >
                    Botões diretos, sem ponto de exclamação ansioso. A cor primária guia o
                    olhar para o próximo passo com clareza.
                  </p>
                </div>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    style={{
                      backgroundColor: tokens.primary,
                      color: tokens.primaryText,
                    }}
                    className="rounded-xl px-5 py-3 text-sm font-semibold shadow-sm transition hover:opacity-95 print:shadow-none"
                  >
                    Continuar de onde parei
                  </button>
                  <span
                    style={{
                      backgroundColor: tokens.accent,
                      color: tokens.accentText,
                    }}
                    className="rounded-full px-2.5 py-1 text-xs font-semibold"
                  >
                    Etapa 2 de 5
                  </span>
                </div>
              </div>

              <div
                style={{
                  backgroundColor: tokens.subtleBg,
                  borderColor: tokens.border,
                }}
                className="break-inside-avoid rounded-2xl border p-6"
              >
                <p
                  style={{ color: tokens.mutedText }}
                  className="mb-3 text-xs font-semibold uppercase tracking-wider"
                >
                  Destaque informativo & Erro gentil
                </p>
                <div
                  style={{
                    backgroundColor: tokens.highlightBg,
                    color: tokens.highlightText,
                  }}
                  className="rounded-xl p-5"
                >
                  <p className="font-display text-lg font-semibold">
                    Ops, o Prumo escorregou aqui.
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed">
                    Tudo o que você escreveu continua salvo. Respire fundo e tente
                    novamente em alguns segundos.
                  </p>
                </div>
              </div>
            </div>
          </SectionCard>

          <footer
            style={{ color: tokens.mutedText }}
            className="py-6 text-center text-sm print:py-0"
          >
            Prumo · Você cuida do seu TCC; o Prumo cuida do caminho.
          </footer>
        </div>
      </main>
    </div>
  );
}

function SectionCard({
  children,
  tokens,
  isLast = false,
}: {
  children: ReactNode;
  tokens: ThemeTokens;
  isLast?: boolean;
}) {
  return (
    <section
      style={{
        backgroundColor: tokens.cardBg,
        borderColor: tokens.border,
      }}
      className={`${
        isLast ? "" : "page-break print:break-after-page"
      } rounded-3xl border p-8 shadow-sm transition-colors print:rounded-none print:border-0 print:!bg-white print:p-0 print:!text-[#111827] print:shadow-none`}
    >
      {children}
    </section>
  );
}

function SectionHeading({
  number,
  title,
  subtitle,
  tokens,
}: {
  number: string;
  title: string;
  subtitle: string;
  tokens: ThemeTokens;
}) {
  return (
    <div style={{ borderColor: tokens.border }} className="border-b pb-5">
      <p
        style={{ color: tokens.mutedText }}
        className="text-xs font-semibold tracking-[0.2em]"
      >
        {number}
      </p>
      <h2
        style={{ color: tokens.primary }}
        className="mt-2 font-display text-3xl font-semibold sm:text-4xl"
      >
        {title}
      </h2>
      <p style={{ color: tokens.mutedText }} className="mt-1 text-sm">
        {subtitle}
      </p>
    </div>
  );
}

function InfoCard({
  title,
  children,
  tokens,
}: {
  title: string;
  children: ReactNode;
  tokens: ThemeTokens;
}) {
  return (
    <div
      style={{
        backgroundColor: tokens.subtleBg,
        borderColor: tokens.border,
      }}
      className="break-inside-avoid rounded-2xl border p-5"
    >
      <h3
        style={{ color: tokens.primary }}
        className="font-display text-xl font-semibold"
      >
        {title}
      </h3>
      <p
        style={{ color: tokens.mutedText }}
        className="mt-2 text-sm leading-relaxed"
      >
        {children}
      </p>
    </div>
  );
}

function LogoCard({
  label,
  style,
  children,
}: {
  label: string;
  style: React.CSSProperties;
  children: ReactNode;
}) {
  return (
    <div style={style} className="break-inside-avoid rounded-2xl border p-6">
      <div className="flex h-32 items-center justify-center">{children}</div>
      <p className="mt-3 text-center text-xs font-semibold">{label}</p>
    </div>
  );
}

function SunIcon() {
  return (
    <svg
      className="h-3.5 w-3.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  );
}

function TwilightIcon() {
  return (
    <svg
      className="h-3.5 w-3.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 10V2" />
      <path d="m4.93 10.93 1.41 1.41" />
      <path d="M2 18h2" />
      <path d="M20 18h2" />
      <path d="m19.07 10.93-1.41 1.41" />
      <path d="M22 22H2" />
      <path d="m8 6 4-4 4 4" />
      <path d="M16 18a4 4 0 0 0-8 0" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg
      className="h-3.5 w-3.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  );
}