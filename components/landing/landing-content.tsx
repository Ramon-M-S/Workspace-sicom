"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, MoveRight } from "lucide-react";
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { Logo } from "@/components/layout/logo";
import { PublicAuthLink } from "@/components/marketing/public-auth-link";

type Theme = "light" | "twilight" | "dark";

const THEME_STORAGE_KEY = "prumo-theme";
const themes: { id: Theme; label: string }[] = [
  { id: "light", label: "Claro" },
  { id: "twilight", label: "Crepúsculo" },
  { id: "dark", label: "Escuro" },
];

const focusStates = [
  {
    label: "Início",
    priority: "Defina o recorte do tema em uma frase.",
    defense: "108 dias para a banca",
    progress: 28,
  },
  {
    label: "Escrita",
    priority: "Delimitar o problema de pesquisa em um parágrafo.",
    defense: "42 dias para a banca",
    progress: 64,
  },
  {
    label: "Banca",
    priority: "Ensaiar a apresentação do problema de pesquisa.",
    defense: "7 dias para a banca",
    progress: 92,
  },
];

const milestones = [
  "Recorte do tema",
  "Pergunta norteadora",
  "Fichamento de artigos",
  "Estrutura de capítulos",
  "Metodologia clara",
  "Revisão de citações",
  "Ensaio da apresentação",
  "Entrega final",
];

function ThemeSelector({
  theme,
  onChange,
}: {
  theme: Theme;
  onChange: (theme: Theme) => void;
}) {
  return (
    <div
      aria-label="Alternar aparência"
      className="flex items-center rounded-full bg-[var(--subtle-bg)] p-1"
      role="group"
    >
      {themes.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          aria-pressed={theme === id}
          onClick={() => onChange(id)}
          className={`rounded-full px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 ${
            theme === id
              ? "bg-[var(--surface)] text-[var(--text)] shadow-sm"
              : "text-[var(--text-muted)] hover:text-[var(--text)]"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function FunctionalitiesSection({ theme }: { theme: Theme }) {
  const scrollContainerRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [hasEnteredViewport, setHasEnteredViewport] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: scrollContainerRef,
    offset: ["start start", "end end"],
  });
  const features = [
    { title: "GPS do TCC" },
    { title: "Kanban e Roadmap" },
    { title: "Importação por JSON" },
    { title: "Lembretes serenos" },
  ];

  useEffect(() => {
    const section = stageRef.current;
    if (!section) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setHasEnteredViewport(true);
          observer.disconnect();
        }
      },
      { threshold: 0.25 },
    );

    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    if (
      prefersReducedMotion ||
      !window.matchMedia("(min-width: 1024px)").matches
    ) {
      return;
    }

    const nextIndex =
      latest < 0.22 ? 0 : latest < 0.46 ? 1 : latest < 0.7 ? 2 : 3;
    setActiveIndex((currentIndex) =>
      currentIndex === nextIndex ? currentIndex : nextIndex,
    );
  });

  const backgroundClass = !hasEnteredViewport
    ? "bg-[var(--surface)]"
    : theme === "light"
      ? "border-[#C4881D]/40 bg-[#F6EBD4]"
      : theme === "twilight"
        ? "bg-[#E5A93B]"
        : "bg-[#EAB344]";
  const foregroundClass = hasEnteredViewport
    ? "text-[#0A1828]"
    : "text-[var(--text)]";

  const scrollToFeature = (index: number) => {
    const container = scrollContainerRef.current;
    if (
      prefersReducedMotion ||
      !container ||
      !window.matchMedia("(min-width: 1024px)").matches
    ) {
      return;
    }

    const scrollDistance = container.offsetHeight - window.innerHeight;
    const sectionTop = window.scrollY + container.getBoundingClientRect().top;
    const targetProgress = [0.11, 0.34, 0.58, 0.85][index];
    window.scrollTo({
      top: sectionTop + scrollDistance * targetProgress,
      behavior: "smooth",
    });
  };

  const focusFeature = (index: number) => {
    itemRefs.current[index]?.focus();
    setActiveIndex(index);
    scrollToFeature(index);
  };

  return (
    <section
      ref={scrollContainerRef}
      id="funcionalidades"
      className={`scroll-mt-24 relative w-full ${
        prefersReducedMotion ? "" : "lg:h-[400vh]"
      }`}
    >
      <div
        ref={stageRef}
        className={`relative flex min-h-[88vh] w-full flex-col justify-center border border-transparent py-24 transition-colors duration-500 ease-out motion-reduce:transition-none sm:py-32 lg:min-h-screen lg:py-8 ${
          prefersReducedMotion ? "" : "lg:sticky lg:top-0 lg:h-screen lg:w-full"
        } ${backgroundClass} ${foregroundClass}`}
      >
        <div className="mx-auto w-full max-w-[1660px] px-5 sm:px-8 lg:px-12">
        <div className="max-w-3xl">
          <p
            className={`text-xs font-bold uppercase tracking-[0.18em] ${
              hasEnteredViewport && theme === "light"
                ? "text-[#C4881D]"
                : hasEnteredViewport
                  ? "text-[#0A1828]/75"
                  : "text-[var(--accent)]"
            }`}
          >
            PEÇAS QUE SE CONECTAM
          </p>
          <h2 className="mt-4 font-display text-4xl leading-tight tracking-tight sm:text-5xl lg:text-6xl">
            Clareza para cada parte do caminho.
          </h2>
        </div>

        <div className="mt-14 grid grid-cols-1 items-center gap-10 lg:mt-16 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
          <div
            aria-label="Funcionalidades do Prumo"
            className="flex flex-col"
            role="tablist"
            aria-orientation="vertical"
          >
            {features.map(({ title }, index) => {
              const isActive = activeIndex === index;

              return (
                <button
                  key={title}
                  ref={(element) => {
                    itemRefs.current[index] = element;
                  }}
                  id={`funcionalidade-tab-${index}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls="funcionalidade-panel"
                  tabIndex={isActive ? 0 : -1}
                  onFocus={() => setActiveIndex(index)}
                  onClick={() => {
                    setActiveIndex(index);
                    scrollToFeature(index);
                  }}
                  onKeyDown={(event) => {
                    let nextIndex: number | undefined;
                    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
                      nextIndex = (index + 1) % features.length;
                    } else if (
                      event.key === "ArrowUp" ||
                      event.key === "ArrowLeft"
                    ) {
                      nextIndex = (index - 1 + features.length) % features.length;
                    } else if (event.key === "Home") {
                      nextIndex = 0;
                    } else if (event.key === "End") {
                      nextIndex = features.length - 1;
                    }

                    if (nextIndex !== undefined) {
                      event.preventDefault();
                      focusFeature(nextIndex);
                    }
                  }}
                  className={`flex w-full items-center border-b border-[#0A1828]/15 py-6 text-left transition-all duration-300 last:border-b-0 motion-reduce:transition-none sm:py-7 ${
                    isActive
                      ? "opacity-100"
                      : "opacity-[0.55] hover:opacity-100"
                  } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#178582]`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="mr-3 h-2 w-2 shrink-0 rounded-full bg-[#178582]"
                    />
                  )}
                  <span
                    className={`font-display leading-tight transition-all duration-300 motion-reduce:transition-none ${
                      isActive
                        ? "text-3xl sm:text-4xl lg:text-[2.75rem]"
                        : "text-2xl sm:text-3xl"
                    }`}
                  >
                    {title}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            id="funcionalidade-panel"
            role="tabpanel"
            aria-labelledby={`funcionalidade-tab-${activeIndex}`}
            tabIndex={0}
            className="rounded-[2rem] bg-[#0A1828] p-9 text-[#F3F5F4] shadow-2xl outline-none focus-visible:ring-2 focus-visible:ring-[#178582] sm:p-12 lg:p-14"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeIndex}
                initial={{
                  opacity: 0,
                  y: prefersReducedMotion ? 0 : 12,
                }}
                animate={{ opacity: 1, y: 0 }}
                exit={{
                  opacity: 0,
                  y: prefersReducedMotion ? 0 : -8,
                }}
                transition={{
                  duration: prefersReducedMotion ? 0 : 0.24,
                  ease: "easeOut",
                }}
                className="flex min-h-[340px] flex-col justify-center sm:min-h-[380px] lg:min-h-[420px]"
                aria-live="polite"
              >
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#F3F5F4]/60">
                  {features[activeIndex].title}
                </p>

                {activeIndex === 0 && (
                  <div className="mt-7">
                    <p className="font-display text-3xl leading-tight sm:text-4xl lg:text-[2.6rem]">
                      Fechar o recorte do capítulo 1
                    </p>
                    <p className="mt-5 max-w-[42ch] leading-relaxed text-[#F3F5F4]/75">
                      Uma única prioridade visível por vez, sem abas competindo.
                    </p>
                    <p className="mt-5 inline-flex items-center text-sm font-semibold text-[#EAB344]">
                      Próximo passo →
                    </p>
                  </div>
                )}

                {activeIndex === 1 && (
                  <div className="mt-8">
                    <div
                      aria-label="Progresso dos capítulos"
                      className="flex h-3 gap-2"
                      role="img"
                    >
                      <motion.span
                        initial={prefersReducedMotion ? false : { width: 0 }}
                        animate={{ width: "38%" }}
                        transition={{
                          duration: prefersReducedMotion ? 0 : 0.5,
                          ease: "easeOut",
                        }}
                        className="h-full rounded-full bg-[#178582]"
                      />
                      <motion.span
                        initial={prefersReducedMotion ? false : { width: 0 }}
                        animate={{ width: "34%" }}
                        transition={{
                          duration: prefersReducedMotion ? 0 : 0.6,
                          ease: "easeOut",
                        }}
                        className="h-full rounded-full bg-[#EAB344]"
                      />
                      <span className="h-full flex-1 rounded-full bg-[#F3F5F4]/20" />
                    </div>
                    <p className="mt-5 font-display text-3xl leading-tight sm:text-4xl lg:text-[2.6rem]">
                      Capítulos em movimento
                    </p>
                    <p className="mt-4 leading-relaxed text-[#F3F5F4]/75">
                      Acompanhe o avanço real sem prazos engessados.
                    </p>
                  </div>
                )}

                {activeIndex === 2 && (
                  <div className="mt-7">
                    <code className="inline-block rounded-xl bg-[#F3F5F4]/10 px-5 py-4 font-mono text-xl text-[#EAB344] sm:text-2xl">
                      {"{ etapas: 12 }"}
                    </code>
                    <p className="mt-5 max-w-[36ch] leading-relaxed text-[#F3F5F4]/75">
                      Transforme um roteiro em cronograma organizado em segundos.
                    </p>
                  </div>
                )}

                {activeIndex === 3 && (
                  <div className="mt-7">
                    <p className="inline-flex items-start gap-4 font-display text-3xl leading-tight sm:text-4xl lg:text-[2.6rem]">
                      <Bell
                        size={26}
                        className="mt-1 shrink-0 text-[#EAB344]"
                        aria-hidden="true"
                      />
                      Que tal revisar um parágrafo hoje?
                    </p>
                    <p className="mt-5 leading-relaxed text-[#F3F5F4]/75">
                      Notificações gentis que respeitam a sua rotina.
                    </p>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
        </div>
        {!prefersReducedMotion && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-1 bg-[#0A1828]/10 lg:block"
          >
            <motion.div
              className="h-full origin-left bg-[#178582]"
              style={{ scaleX: scrollYProgress }}
            />
          </div>
        )}
      </div>
    </section>
  );
}

function ConstructionBlocksSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const [isMobile, setIsMobile] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "center center"],
  });
  const scrollProgress = useSpring(scrollYProgress, {
    stiffness: 110,
    damping: 24,
    mass: 0.4,
  });

  const row1YDesktop = useTransform(scrollProgress, [0, 0.62], [-70, 0]);
  const row1YMobile = useTransform(scrollProgress, [0, 0.62], [-30, 0]);
  const row2YDesktop = useTransform(scrollProgress, [0.08, 0.82], [-110, 0]);
  const row2YMobile = useTransform(scrollProgress, [0.08, 0.82], [-30, 0]);
  const row3YDesktop = useTransform(scrollProgress, [0.16, 1], [-150, 0]);
  const row3YMobile = useTransform(scrollProgress, [0.16, 1], [-30, 0]);
  const block01X = useTransform(scrollProgress, [0, 0.62], [-24, 0]);
  const block03X = useTransform(scrollProgress, [0, 0.62], [24, 0]);
  const row1Transform = useMotionTemplate`translate3d(0px, ${row1YDesktop}px, 0px)`;
  const row2Transform = useMotionTemplate`translate3d(0px, ${row2YDesktop}px, 0px)`;
  const row3Transform = useMotionTemplate`translate3d(0px, ${row3YDesktop}px, 0px)`;
  const row1MobileTransform = useMotionTemplate`translate3d(0px, ${row1YMobile}px, 0px)`;
  const row2MobileTransform = useMotionTemplate`translate3d(0px, ${row2YMobile}px, 0px)`;
  const row3MobileTransform = useMotionTemplate`translate3d(0px, ${row3YMobile}px, 0px)`;
  const block01DesktopTransform = useMotionTemplate`translate3d(${block01X}px, ${row1YDesktop}px, 0px)`;
  const block03DesktopTransform = useMotionTemplate`translate3d(${block03X}px, ${row1YDesktop}px, 0px)`;
  const block01MobileTransform = useMotionTemplate`translate3d(${block01X}px, ${row1YMobile}px, 0px)`;
  const block03MobileTransform = useMotionTemplate`translate3d(${block03X}px, ${row1YMobile}px, 0px)`;

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 767px)");
    const updateIsMobile = () => setIsMobile(mediaQuery.matches);
    updateIsMobile();
    mediaQuery.addEventListener("change", updateIsMobile);
    return () => mediaQuery.removeEventListener("change", updateIsMobile);
  }, []);

  const row1TransformValue = isMobile ? row1MobileTransform : row1Transform;
  const row2TransformValue = isMobile ? row2MobileTransform : row2Transform;
  const row3TransformValue = isMobile ? row3MobileTransform : row3Transform;
  const block01TransformValue = prefersReducedMotion
    ? "translate3d(0, 0, 0)"
    : isMobile
      ? block01MobileTransform
      : block01DesktopTransform;
  const block03TransformValue = prefersReducedMotion
    ? "translate3d(0, 0, 0)"
    : isMobile
      ? block03MobileTransform
      : block03DesktopTransform;

  return (
    <section
      ref={sectionRef}
      className="mx-auto w-full max-w-[1660px] px-5 py-16 sm:px-8 sm:py-20 lg:px-12"
    >
      <div className="max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--accent)]">
          MENOS RUÍDO, MAIS DIREÇÃO
        </p>
        <h2 className="mt-3 font-display text-3xl leading-snug tracking-tight sm:text-4xl">
          O que muda quando você tem direção.
        </h2>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-6 xl:grid-cols-12 xl:gap-5">
        <motion.article
          className="flex min-h-[220px] flex-col justify-between gap-8 rounded-[2rem] bg-[var(--subtle-bg)] p-6 sm:min-h-[240px] sm:p-8 md:col-span-3 xl:col-span-4"
          style={{ transform: block01TransformValue }}
        >
          <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--text-muted)]">
            01 · PONTO DE PARTIDA
          </h3>
          <p className="font-display text-2xl leading-snug sm:text-3xl">
            Ideias, PDFs e prazos antes espalhados em mil abas.
          </p>
        </motion.article>

        <motion.article
          className="flex min-h-[220px] flex-col justify-between gap-8 rounded-[2rem] bg-[var(--card-bg)] p-6 sm:min-h-[240px] sm:p-8 md:col-span-3 xl:col-span-4"
          style={{
            transform: prefersReducedMotion
              ? "translate3d(0, 0, 0)"
              : row1TransformValue,
          }}
        >
          <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--text-muted)]">
            02 · RECORTE CLARO
          </h3>
          <p className="font-display text-2xl leading-snug sm:text-3xl">
            O tema ganha contorno antes mesmo da primeira página.
          </p>
        </motion.article>

        <motion.article
          className="flex min-h-[220px] flex-col justify-between gap-8 rounded-[2rem] bg-[var(--highlight-bg)] p-6 sm:min-h-[240px] sm:p-8 md:col-span-3 xl:col-span-4"
          style={{ transform: block03TransformValue }}
        >
          <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--text-muted)]">
            03 · RITMO REAL
          </h3>
          <p className="font-display text-2xl leading-snug sm:text-3xl">
            Sem listas intermináveis nem culpa quando a rotina aperta.
          </p>
        </motion.article>

        <motion.article
          className="flex min-h-[260px] flex-col justify-between gap-8 rounded-[2rem] bg-[var(--surface)] p-6 sm:min-h-[280px] sm:p-8 md:col-span-6 xl:col-span-7"
          style={{
            transform: prefersReducedMotion
              ? "translate3d(0, 0, 0)"
              : row2TransformValue,
          }}
        >
          <div>
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--accent)]">
              04 · O JEITO PRUMO
            </h3>
            <p className="mt-5 max-w-[46ch] font-display text-3xl leading-snug sm:text-4xl">
              Um próximo passo claro, no ritmo que cabe na sua vida.
            </p>
          </div>
          <p className="text-sm font-semibold text-[var(--accent)]">
            Hoje: fechar o recorte do capítulo 1
            <MoveRight size={15} className="ml-1 inline" />
          </p>
        </motion.article>

        <motion.article
          className="flex min-h-[260px] flex-col justify-between gap-8 rounded-[2rem] bg-[#178582] p-6 text-[#F3F5F4] sm:min-h-[280px] sm:p-8 md:col-span-3 xl:col-span-5"
          style={{
            transform: prefersReducedMotion
              ? "translate3d(0, 0, 0)"
              : row2TransformValue,
          }}
        >
          <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[#F3F5F4]/75">
            05 · MEMÓRIA DE PESQUISA
          </h3>
          <p className="font-display text-2xl leading-snug sm:text-3xl">
            Fichamentos e citações conectados direto ao capítulo certo.
          </p>
        </motion.article>

        <motion.article
          className="flex min-h-[260px] flex-col justify-between gap-8 rounded-[2rem] bg-[var(--highlight-bg)] p-6 sm:min-h-[280px] sm:p-8 md:col-span-3 xl:col-span-5"
          style={{
            transform: prefersReducedMotion
              ? "translate3d(0, 0, 0)"
              : row3TransformValue,
          }}
        >
          <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--text-muted)]">
            06 · ROTA ADAPTÁVEL
          </h3>
          <p className="font-display text-2xl leading-snug sm:text-3xl">
            Perdeu um dia de escrita? O cronograma recalibra com calma.
          </p>
        </motion.article>

        <motion.article
          className="flex min-h-[260px] flex-col justify-between gap-8 rounded-[2rem] bg-[#EAB344] p-6 text-[#0A1828] sm:min-h-[280px] sm:p-8 md:col-span-6 xl:col-span-7"
          style={{
            transform: prefersReducedMotion
              ? "translate3d(0, 0, 0)"
              : row3TransformValue,
          }}
        >
          <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[#0A1828]/70">
            07 · ENTREGA CONSOLIDADA
          </h3>
          <p className="font-display text-2xl leading-snug sm:text-3xl">
            Capítulos unidos, referências revisadas e segurança para a banca.
          </p>
        </motion.article>
      </div>
    </section>
  );
}

export function LandingContent() {
  const [theme, setTheme] = useState<Theme>("dark");
  const [activeFocus, setActiveFocus] = useState(1);

  useEffect(() => {
    const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (storedTheme === "light" || storedTheme === "twilight" || storedTheme === "dark") {
      setTheme(storedTheme);
    }

    const syncTheme = (event: StorageEvent) => {
      const nextTheme = event.newValue;
      if (nextTheme === "light" || nextTheme === "twilight" || nextTheme === "dark") {
        setTheme(nextTheme);
      }
    };

    window.addEventListener("storage", syncTheme);
    return () => window.removeEventListener("storage", syncTheme);
  }, []);

  const changeTheme = (nextTheme: Theme) => {
    setTheme(nextTheme);
    window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
  };

  const focus = focusStates[activeFocus];

  return (
    <main
      className="prumo-theme min-h-screen overflow-x-clip bg-[var(--page-bg)] text-[var(--text)] transition-colors duration-500"
      data-theme={theme}
    >
      <header className="sticky top-0 z-40 bg-[color:color-mix(in_srgb,var(--page-bg)_86%,transparent)] backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-[1660px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4 sm:px-8 lg:px-12">
          <Link
            href="/"
            aria-label="Prumo, página inicial"
            className="flex shrink-0 items-center gap-2.5"
          >
            <Logo size={34} variant={theme === "light" ? "color" : "inverted"} />
            <span className="font-display text-2xl font-semibold tracking-tight">
              Prumo
            </span>
          </Link>

          <div className="ml-auto flex flex-wrap items-center justify-end gap-2 sm:gap-3">
            <ThemeSelector theme={theme} onChange={changeTheme} />
            <PublicAuthLink className="rounded-full px-3 py-2 text-sm font-semibold text-[var(--text-muted)] transition-colors hover:bg-[var(--subtle-bg)] hover:text-[var(--text)] sm:px-4" />
            <Link
              href="/registro"
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] px-3.5 py-2.5 text-xs font-bold text-[var(--primary-foreground)] transition-transform hover:-translate-y-0.5 sm:gap-2 sm:px-5 sm:text-sm"
            >
              Abrir meu espaço <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </header>

      <section className="mx-auto grid w-full max-w-[1560px] items-center gap-12 px-6 pb-16 pt-14 sm:gap-14 sm:px-8 sm:pb-20 sm:pt-20 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12 lg:px-12 lg:pb-24 lg:pt-24">
        <div className="text-left">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--accent)] sm:text-sm">
            O GPS DO SEU TCC
          </p>
          <h1 className="mt-5 max-w-3xl font-display text-5xl font-medium leading-[1.03] tracking-tight sm:text-6xl xl:text-[4.5rem]">
            Menos abas abertas.
            <span className="block text-[var(--primary)]">Mais páginas escritas.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-[var(--text-muted)] sm:text-xl">
            Organize seus capítulos sem culpa e saiba exatamente qual é o
            próximo passo hoje.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/registro"
              className="inline-flex items-center gap-2 rounded-full bg-[var(--primary)] px-7 py-3.5 font-semibold text-[var(--primary-foreground)] transition-transform hover:-translate-y-0.5"
            >
              Começar meu TCC <ArrowRight size={17} />
            </Link>
            <Link
              href="/brandbook"
              className="rounded-full px-5 py-3.5 font-semibold text-[var(--text-muted)] transition-colors hover:bg-[var(--subtle-bg)] hover:text-[var(--text)]"
            >
              Guia de marca
            </Link>
          </div>
        </div>

        <div className="relative">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-4 -top-5 z-10 opacity-[0.12]"
          >
            <Logo
              size={76}
              variant={theme === "light" ? "color" : "inverted"}
              decorative
            />
          </div>
          <div
            aria-label="Seu foco de hoje"
            className="relative overflow-hidden rounded-[2rem] bg-[var(--card-bg)] p-6 shadow-[0_32px_80px_rgba(0,0,0,0.2)] transition-colors duration-500 sm:rounded-[2.5rem] sm:p-9 lg:p-10"
          >
            <p className="text-xs font-bold tracking-[0.16em] text-[var(--text-muted)]">
              HOJE · NO SEU RITMO
            </p>
            <p
              aria-live="polite"
              className="mt-8 min-h-24 max-w-2xl font-display text-3xl leading-snug tracking-tight text-[var(--text)] transition-all duration-300 sm:min-h-28 sm:text-4xl"
            >
              {focus.priority}
            </p>

            <div className="mt-10">
              <div
                className="h-2 overflow-hidden rounded-full bg-[var(--highlight-bg)]"
                role="progressbar"
                aria-label={`Progresso do TCC: ${focus.progress}%`}
                aria-valuenow={focus.progress}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-700 ease-out"
                  style={{ width: `${focus.progress}%` }}
                />
              </div>
              <div className="mt-3 flex items-center justify-between gap-4">
                <span className="text-sm font-semibold text-[var(--text-muted)]">
                  {focus.progress}%
                </span>
                <span className="font-display text-lg text-[var(--primary)] sm:text-xl">
                  {focus.defense}
                </span>
              </div>
            </div>

            <div
              aria-label="Escolha o foco"
              className="mt-9 flex w-fit gap-1 rounded-full bg-[var(--subtle-bg)] p-1"
              role="group"
            >
              {focusStates.map(({ label }, index) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={activeFocus === index}
                  onClick={() => setActiveFocus(index)}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition-all duration-300 ${
                    activeFocus === index
                      ? "bg-[var(--surface)] text-[var(--text)] shadow-sm"
                      : "text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section
        aria-label="Etapas e ritmo acadêmico"
        className="w-full overflow-hidden bg-[var(--surface)] py-5"
      >
        <div className="mx-auto mb-4 w-full max-w-[1660px] px-5 text-xs font-bold uppercase tracking-[0.16em] text-[var(--text-muted)] sm:px-8 lg:px-12">
          O trabalho ganha forma, etapa por etapa
        </div>
        <div className="marquee-viewport">
          <div className="marquee-track">
            {[0, 1].map((copy) => (
              <div
                key={copy}
                className="marquee-group"
                aria-hidden={copy === 1}
              >
                {milestones.map((milestone, index) => (
                  <span
                    key={milestone}
                    className="marquee-item inline-flex shrink-0 items-center gap-4 py-2 font-display text-xl text-[var(--text-muted)] transition-colors hover:text-[var(--text)] sm:text-2xl"
                  >
                    {milestone}
                    <span
                      className={`text-sm ${
                        index % 2 === 0
                          ? "text-[var(--accent)]"
                          : "text-[var(--primary)]"
                      }`}
                      aria-hidden="true"
                    >
                      ✳
                    </span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      <ConstructionBlocksSection />

      <FunctionalitiesSection theme={theme} />

      <section
        aria-label="Três momentos do trabalho"
        className="mx-auto w-full max-w-[1660px] space-y-4 px-5 py-20 sm:space-y-5 sm:px-8 sm:py-28 lg:px-12"
      >
        <div className="grid w-full gap-6 rounded-[2rem] bg-[#0A1828] p-6 text-[#F3F5F4] sm:p-8 xl:grid-cols-[1.45fr_1fr] xl:items-center xl:gap-10">
          <h2 className="max-w-3xl font-display text-2xl leading-snug tracking-tight sm:text-3xl">
            Hoje, um passo já é progresso.
          </h2>
          <div className="xl:pl-4">
            <p className="font-display text-xl leading-snug sm:text-2xl">
              Escrever o primeiro parágrafo.
            </p>
            <p className="mt-2 text-sm text-[#9FB3C2]">
              Só este passo por enquanto
            </p>
          </div>
        </div>

        <div className="grid w-full gap-6 rounded-[2rem] bg-[#178582] p-6 text-[#F3F5F4] sm:p-8 xl:grid-cols-[1.45fr_1fr] xl:items-center xl:gap-10">
          <h2 className="max-w-3xl font-display text-2xl leading-snug tracking-tight sm:text-3xl">
            O plano acompanha a vida real.
          </h2>
          <p className="font-display text-xl leading-snug sm:pl-4 sm:text-2xl">
            Revisão do capítulo 2 <span className="text-[#F3F5F4]/70">→</span>{" "}
            sexta-feira
          </p>
        </div>

        <div className="grid w-full gap-6 rounded-[2rem] bg-[#EAB344] p-6 text-[#0A1828] sm:p-8 xl:grid-cols-[1.45fr_1fr] xl:items-center xl:gap-10">
          <h2 className="max-w-3xl font-display text-2xl leading-snug tracking-tight sm:text-3xl">
            O caminho percorrido vira confiança.
          </h2>
          <p className="font-display text-xl leading-snug sm:pl-4 sm:text-2xl">
            Capítulos · Referências · Roteiro de defesa
          </p>
        </div>
      </section>

      <section className="mx-auto w-full max-w-[1660px] px-5 py-8 sm:px-8 sm:py-12 lg:px-12">
        <div className="rounded-[2rem] bg-[var(--highlight-bg)] p-6 text-center sm:p-8">
          <blockquote className="mx-auto max-w-4xl font-display text-3xl leading-snug tracking-tight sm:text-4xl lg:text-5xl">
            “Você cuida do seu TCC; o Prumo cuida do caminho.”
          </blockquote>
          <p className="mt-4 text-sm text-[var(--text-muted)]">
            Desenvolvido e validado com estudantes do IFMA.
          </p>
        </div>
      </section>

      <footer className="w-full">
        <div className="w-full overflow-hidden rounded-t-[2.5rem] bg-[var(--surface)] px-10 pt-14 pb-10 transition-colors duration-500 sm:px-16 lg:rounded-t-[3.5rem] lg:px-24 xl:px-32">
          <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-14">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--accent)]">
                SEU PRÓXIMO CAPÍTULO
              </p>
              <h2 className="mt-3 max-w-2xl font-display text-4xl leading-[1.05] sm:text-5xl lg:text-6xl">
                Seu próximo capítulo começa com um passo pequeno.
              </h2>
              <Link
                href="/registro"
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-[var(--primary)] px-7 py-3.5 font-semibold text-[var(--primary-foreground)] transition-transform hover:-translate-y-0.5"
              >
                Criar minha conta gratuita <ArrowRight size={17} />
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:gap-14">
              <nav aria-label="Navegação do rodapé">
                <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--text-muted)]">
                  NAVEGAÇÃO
                </h3>
                <ul className="mt-4 space-y-3 text-sm font-semibold text-[var(--text-muted)] sm:text-base">
                  <li>
                    <Link
                      className="hover:text-[var(--text)]"
                      href="#funcionalidades"
                    >
                      Funcionalidades
                    </Link>
                  </li>
                  <li>
                    <Link
                      className="hover:text-[var(--text)]"
                      href="/brandbook"
                    >
                      Guia de Marca
                    </Link>
                  </li>
                  <li>
                    <Link className="hover:text-[var(--text)]" href="/login">
                      Entrar na conta
                    </Link>
                  </li>
                  <li>
                    <Link
                      className="hover:text-[var(--text)]"
                      href="/registro"
                    >
                      Criar conta gratuita
                    </Link>
                  </li>
                </ul>
              </nav>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--text-muted)]">
                  SOBRE O PRUMO
                </h3>
                <p className="mt-4 text-sm leading-relaxed text-[var(--text-muted)] sm:text-base">
                  O GPS do seu TCC — criado para organizar cada etapa com
                  clareza e sem ansiedade.
                </p>
                <p className="mt-4 text-sm leading-relaxed text-[var(--text-muted)]">
                  Desenvolvido e validado com estudantes do IFMA · São Luís,
                  MA.
                </p>
                <a
                  className="mt-4 inline-block text-sm font-semibold text-[var(--accent)] hover:underline"
                  href="mailto:contato@prumo.app.br"
                >
                  contato@prumo.app.br
                </a>
              </div>
            </div>
          </div>
          <div className="mt-14 -mx-8 flex w-[calc(100%+4rem)] items-center justify-between gap-0 px-2 pt-8 sm:mx-0 sm:w-full sm:gap-6 sm:px-0">
            <span className="select-none whitespace-nowrap font-display text-[clamp(5.5rem,18vw,16rem)] font-semibold leading-[0.85] tracking-tighter">
              Prumo
            </span>
            <Logo
              size={192}
              variant={theme === "light" ? "color" : "inverted"}
              decorative
              className="-ml-4 h-24 w-24 shrink-0 sm:ml-0 sm:h-36 sm:w-36 lg:h-48 lg:w-48"
            />
          </div>
          <p className="mt-6 text-right text-xs text-[var(--text-muted)] sm:text-sm">
            © 2026 Prumo · Feito para avançar com clareza.
          </p>
        </div>
      </footer>
    </main>
  );
}
