"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Bell, MoveRight } from "lucide-react";
import {
  motion,
  useMotionTemplate,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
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
    {
      title: "GPS do TCC",
      description: "Defina o próximo passo do seu TCC com clareza.",
    },
    {
      title: "Kanban e Roadmap",
      description: "Acompanhe capítulos e etapas em cada fase do trabalho.",
    },
    {
      title: "Importação por JSON",
      description: "Organize seu roteiro a partir de uma estrutura existente.",
    },
    {
      title: "Lembretes serenos",
      description: "Receba lembretes gentis no ritmo da sua rotina.",
    },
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
        className={`relative flex min-h-[88vh] w-full flex-col justify-center border border-transparent py-24 transition-colors duration-500 ease-out motion-reduce:transition-none sm:py-32 lg:min-h-screen lg:py-0 ${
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

        <div className="mt-14 grid grid-cols-1 items-stretch gap-12 lg:mt-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
          <div
            aria-label="Funcionalidades do Prumo"
            className="flex h-full flex-col justify-center"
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
                  <div className="min-w-0">
                    <span
                      className={`font-display leading-tight transition-all duration-300 motion-reduce:transition-none ${
                        isActive
                          ? "text-3xl sm:text-4xl lg:text-[2.75rem]"
                          : "text-2xl sm:text-3xl"
                      }`}
                    >
                      {title}
                    </span>
                    {isActive && (
                      <motion.p
                        initial={{
                          opacity: 0,
                          y: prefersReducedMotion ? 0 : 6,
                        }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: prefersReducedMotion ? 0 : 0.2,
                        }}
                        className={`mt-2 max-w-[38ch] text-sm sm:text-base ${
                          hasEnteredViewport
                            ? "text-[#0A1828]/75"
                            : "text-[var(--text-muted)]"
                        }`}
                      >
                        {features[index].description}
                      </motion.p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div
            id="funcionalidade-panel"
            role="tabpanel"
            aria-labelledby={`funcionalidade-tab-${activeIndex}`}
            tabIndex={0}
            className="h-full rounded-[2rem] bg-[#0A1828] p-9 text-[#F3F5F4] shadow-2xl outline-none focus-visible:ring-2 focus-visible:ring-[#178582] sm:p-12 lg:p-14"
          >
            <motion.div
              key={activeIndex}
              initial={{
                opacity: 0,
                y: prefersReducedMotion ? 0 : 12,
              }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: prefersReducedMotion ? 0 : 0.24,
                ease: "easeOut",
              }}
              className="flex min-h-[420px] flex-col justify-between lg:min-h-[460px]"
              aria-live="polite"
            >
                <div className="flex items-start justify-between gap-4">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#F3F5F4]/60">
                    {features[activeIndex].title.toUpperCase()}
                  </p>
                  <span className="rounded-full border border-[#F3F5F4]/10 bg-[#F3F5F4]/5 px-3 py-1 text-right text-xs text-[#F3F5F4]/70">
                    {activeIndex === 0 && "Foco único · Sem abas"}
                    {activeIndex === 1 && "3 de 5 capítulos ativos"}
                    {activeIndex === 2 && "Estrutura instantânea"}
                    {activeIndex === 3 && "Ritmo sustentável"}
                  </span>
                </div>

                {activeIndex === 0 && (
                  <div className="my-8">
                    <p className="font-display text-3xl leading-tight sm:text-4xl lg:text-[2.6rem]">
                      Fechar o recorte do capítulo 1
                    </p>
                    <p className="mt-4 max-w-[48ch] leading-relaxed text-[#F3F5F4]/75">
                      Uma única prioridade definida para hoje, conectada ao
                      objetivo geral do trabalho.
                    </p>
                  </div>
                )}

                {activeIndex === 1 && (
                  <div className="my-8 space-y-5">
                    {[
                      { label: "A fazer", progress: "28%", color: "bg-[#178582]" },
                      { label: "Em escrita", progress: "64%", color: "bg-[#EAB344]" },
                      { label: "Revisado", progress: "88%", color: "bg-[#178582]" },
                    ].map(({ label, progress, color }) => (
                      <div key={label}>
                        <div className="mb-2 flex items-center justify-between text-sm">
                          <span className="font-medium">{label}</span>
                          <span className="text-[#F3F5F4]/60">{progress}</span>
                        </div>
                        <div
                          aria-hidden="true"
                          className="h-2 overflow-hidden rounded-full bg-[#F3F5F4]/10"
                        >
                          <motion.div
                            initial={
                              prefersReducedMotion ? false : { width: 0 }
                            }
                            animate={{ width: progress }}
                            transition={{
                              duration: prefersReducedMotion ? 0 : 0.45,
                              ease: "easeOut",
                            }}
                            className={`h-full rounded-full ${color}`}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {activeIndex === 2 && (
                  <pre className="my-8 overflow-x-auto rounded-2xl bg-[#F3F5F4]/[0.08] p-5 font-mono text-sm leading-relaxed text-[#EAB344] sm:text-base">
                    <code>{`{
  "projeto": "TCC · Sistemas de Informação",
  "capitulos": 4,
  "etapas": 12
}`}</code>
                  </pre>
                )}

                {activeIndex === 3 && (
                  <div className="my-8 rounded-2xl bg-[#F3F5F4]/[0.08] p-5">
                    <div className="flex items-start gap-4">
                      <Bell
                        size={24}
                        className="mt-1 shrink-0 text-[#EAB344]"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-display text-2xl leading-snug sm:text-3xl">
                          Que tal revisar um parágrafo hoje?
                        </p>
                        <p className="mt-2 text-sm text-[#F3F5F4]/70 sm:text-base">
                          15 minutos já mantêm o fio da escrita vivo.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {activeIndex > 0 && (
                  <p className="leading-relaxed text-[#F3F5F4]/70">
                    {activeIndex === 1 &&
                      "Visualize o avanço real do trabalho sem prazos engessados."}
                    {activeIndex === 2 &&
                      "Cole um roteiro estruturado e transforme em cronograma organizado em segundos."}
                    {activeIndex === 3 &&
                      "Sem alertas vermelhos de atraso — o plano recalibra junto com a sua rotina."}
                  </p>
                )}

                {activeIndex === 0 && (
                  <div className="flex items-center justify-between gap-4 rounded-2xl bg-[#F3F5F4]/[0.08] p-4">
                    <span className="text-sm text-[#F3F5F4]/75">
                      Capítulo 01 · Introdução
                    </span>
                    <span className="shrink-0 text-sm font-semibold text-[#EAB344]">
                      Próximo passo →
                    </span>
                  </div>
                )}
            </motion.div>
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

function PlumbJourneySection({ children }: { children: ReactNode }) {
  const journeyRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: journeyRef,
    offset: ["start 75%", "end 65%"],
  });
  const scrollProgress = useSpring(scrollYProgress, {
    stiffness: 90,
    damping: 20,
    mass: 0.6,
  });
  const scrollVelocity = useVelocity(scrollProgress);
  const swayTarget = useTransform(scrollVelocity, [-0.5, 0, 0.5], [-3, 0, 3]);
  const sway = useSpring(swayTarget, {
    stiffness: 140,
    damping: 20,
    mass: 0.35,
  });
  const cordScale = useTransform(scrollProgress, (progress) =>
    prefersReducedMotion ? 1 : progress,
  );
  const weightPosition = useTransform(scrollProgress, (progress) =>
    `${(prefersReducedMotion ? 1 : progress) * 100}%`,
  );
  const weightRotation = useTransform(sway, (rotation) =>
    prefersReducedMotion ? 0 : rotation,
  );

  return (
    <section
      ref={journeyRef}
      aria-label="Seis momentos do trabalho"
      className="mx-auto w-full max-w-[1660px] px-5 py-20 sm:px-8 sm:py-28 lg:px-12"
    >
      <div className="relative flex flex-col gap-5 pl-8 sm:gap-6 sm:pl-14 lg:pl-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-[14px] w-[2.5px] sm:left-[26px] lg:left-[30px]"
        >
          <div className="absolute inset-0 rounded-full bg-[var(--text-muted)] opacity-20" />
          <motion.div
            className="absolute inset-x-0 top-0 h-full origin-top rounded-full bg-[#EAB344] shadow-[0_0_8px_rgba(234,179,68,0.45)]"
            style={{ scaleY: cordScale }}
          />
          <span className="absolute -left-[5px] -top-1.5 size-3 rounded-full bg-[#178582] ring-2 ring-[var(--page-bg)]" />
          <motion.div
            className="absolute -left-[15px] top-0 h-8 w-8"
            style={{
              top: weightPosition,
              y: "-50%",
              rotate: weightRotation,
            }}
          >
            <svg
              aria-hidden="true"
              className="h-full w-full drop-shadow-[0_0_5px_rgba(234,179,68,0.35)]"
              viewBox="260 510 420 460"
              fill="none"
            >
              <path
                d="M282 607C280 556 353 531 467 531c112 0 181 24 186 68 2 15-5 31-13 47L481 954c-8 16-23 16-32 0L295 644c-7-15-13-25-13-37Z"
                fill="#EAB344"
                stroke="#0A1828"
                strokeWidth="18"
                strokeLinejoin="round"
              />
            </svg>
          </motion.div>
        </div>
        {children}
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

      <PlumbJourneySection>
        <div className="grid min-h-[140px] w-full gap-6 rounded-[2.25rem] bg-[#0A1828] p-8 text-[#F3F5F4] sm:min-h-[168px] sm:p-11 lg:px-14 xl:grid-cols-[1.35fr_1fr] xl:items-center xl:gap-12">
          <h2 className="max-w-3xl font-display text-2xl leading-snug tracking-tight sm:text-3xl lg:text-[2.1rem]">
            A ideia solta ganha direção.
          </h2>
          <div className="xl:pl-4">
            <p className="font-display text-xl leading-snug sm:text-2xl">
              Recorte do tema e pergunta norteadora em foco
            </p>
            <p className="mt-2 text-sm text-[#9FB3C2] sm:text-base">
              Sem folhas em branco intimidadoras
            </p>
          </div>
        </div>

        <div className="grid min-h-[140px] w-full gap-6 rounded-[2.25rem] bg-[#178582] p-8 text-[#F3F5F4] sm:min-h-[168px] sm:p-11 lg:px-14 xl:grid-cols-[1.35fr_1fr] xl:items-center xl:gap-12">
          <h2 className="max-w-3xl font-display text-2xl leading-snug tracking-tight sm:text-3xl lg:text-[2.1rem]">
            Cada leitura encontra seu lugar.
          </h2>
          <p className="font-display text-xl leading-snug sm:pl-4 sm:text-2xl">
            Fichamentos e citações ligados ao capítulo certo
          </p>
        </div>

        <div className="grid min-h-[140px] w-full gap-6 rounded-[2.25rem] bg-[#EAB344] p-8 text-[#0A1828] sm:min-h-[168px] sm:p-11 lg:px-14 xl:grid-cols-[1.35fr_1fr] xl:items-center xl:gap-12">
          <h2 className="max-w-3xl font-display text-2xl leading-snug tracking-tight sm:text-3xl lg:text-[2.1rem]">
            Hoje, um passo já é progresso.
          </h2>
          <div className="xl:pl-4">
            <p className="font-display text-xl leading-snug sm:text-2xl">
              Escrever o primeiro parágrafo · Só este passo por enquanto
            </p>
          </div>
        </div>

        <div className="grid min-h-[140px] w-full gap-6 rounded-[2.25rem] bg-[#0A1828] p-8 text-[#F3F5F4] sm:min-h-[168px] sm:p-11 lg:px-14 xl:grid-cols-[1.35fr_1fr] xl:items-center xl:gap-12">
          <h2 className="max-w-3xl font-display text-2xl leading-snug tracking-tight sm:text-3xl lg:text-[2.1rem]">
            O plano acompanha a vida real.
          </h2>
          <div className="xl:pl-4">
            <p className="font-display text-xl leading-snug sm:text-2xl">
              Revisão do capítulo 2 <span className="text-[#F3F5F4]/70">→</span>{" "}
              sexta-feira
            </p>
            <p className="mt-2 text-sm text-[#9FB3C2] sm:text-base">
              Cronograma que se adapta sem culpa
            </p>
          </div>
        </div>

        <div className="grid min-h-[140px] w-full gap-6 rounded-[2.25rem] bg-[#178582] p-8 text-[#F3F5F4] sm:min-h-[168px] sm:p-11 lg:px-14 xl:grid-cols-[1.35fr_1fr] xl:items-center xl:gap-12">
          <h2 className="max-w-3xl font-display text-2xl leading-snug tracking-tight sm:text-3xl lg:text-[2.1rem]">
            A escrita ganha ritmo e constância.
          </h2>
          <p className="font-display text-xl leading-snug sm:pl-4 sm:text-2xl">
            De tópicos soltos para páginas estruturadas
          </p>
        </div>

        <div className="grid min-h-[140px] w-full gap-6 rounded-[2.25rem] bg-[#EAB344] p-8 text-[#0A1828] sm:min-h-[168px] sm:p-11 lg:px-14 xl:grid-cols-[1.35fr_1fr] xl:items-center xl:gap-12">
          <h2 className="max-w-3xl font-display text-2xl leading-snug tracking-tight sm:text-3xl lg:text-[2.1rem]">
            O caminho percorrido vira confiança.
          </h2>
          <p className="font-display text-xl leading-snug sm:pl-4 sm:text-2xl">
            Capítulos · Referências · Roteiro de defesa
          </p>
        </div>
      </PlumbJourneySection>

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
