import React, { useEffect, useMemo, useState } from 'react';
import { Dumbbell, ExternalLink, Pause, Play, PlayCircle } from 'lucide-react';
import type { ExerciseClassId } from '../data/exerciseLibrary';
import { resolveExerciseMedia } from '../data/exerciseMedia';

interface ExerciseMediaViewerProps {
  exerciseName: string;
  muscleGroup?: string;
  libraryId?: string;
  classId?: ExerciseClassId;
  variant: 'thumbnail' | 'player';
  onThumbnailClick?: () => void;
  className?: string;
}

type SpeedPreset = 'slow' | 'normal' | 'fast';

const SPEED_MS: Record<SpeedPreset, number> = {
  slow: 1650,
  normal: 1050,
  fast: 680,
};

const SPEED_LABELS: Record<SpeedPreset, string> = {
  slow: '0.5x',
  normal: '1x',
  fast: '1.5x',
};

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function ExerciseMediaViewer({
  exerciseName,
  muscleGroup,
  libraryId,
  classId,
  variant,
  onThumbnailClick,
  className = '',
}: ExerciseMediaViewerProps) {
  const media = useMemo(
    () => resolveExerciseMedia(exerciseName, muscleGroup, libraryId, classId),
    [exerciseName, muscleGroup, libraryId, classId],
  );

  const [frameIndex, setFrameIndex] = useState<0 | 1>(0);
  const [playing, setPlaying] = useState<boolean>(() => !prefersReducedMotion());
  const [speed, setSpeed] = useState<SpeedPreset>('normal');
  const [hovered, setHovered] = useState(false);
  const [failedFrames, setFailedFrames] = useState<Record<number, boolean>>({});

  // Reset error & frame state when exercise changes
  useEffect(() => {
    setFrameIndex(0);
    setFailedFrames({});
  }, [media.frames[0], media.frames[1]]);

  // Loop 2-frame demonstration smoothly
  useEffect(() => {
    const shouldAnimate =
      variant === 'player' ? playing : hovered && !prefersReducedMotion();
    if (!shouldAnimate) return;
    const interval = window.setInterval(() => {
      setFrameIndex((prev) => (prev === 0 ? 1 : 0));
    }, variant === 'player' ? SPEED_MS[speed] : 900);
    return () => window.clearInterval(interval);
  }, [variant, playing, speed, hovered]);

  const allFailed = failedFrames[0] && failedFrames[1];

  if (variant === 'thumbnail') {
    const Wrapper = onThumbnailClick ? 'button' : 'div';
    return (
      <Wrapper
        {...(onThumbnailClick
          ? {
              type: 'button' as const,
              onClick: onThumbnailClick,
              'aria-label': `Ver demonstração visual de ${exerciseName}`,
            }
          : {})}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => {
          setHovered(false);
          setFrameIndex(0);
        }}
        className={`relative w-20 h-16 sm:w-24 sm:h-[72px] rounded-xl overflow-hidden bg-zinc-100 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800 shrink-0 group ${
          onThumbnailClick ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D94618]' : ''
        } ${className}`}
      >
        {allFailed ? (
          <div className="w-full h-full flex flex-col items-center justify-center text-zinc-400 dark:text-zinc-500 p-1">
            <Dumbbell className="w-5 h-5" />
          </div>
        ) : (
          <>
            <img
              src={media.frames[0]}
              alt={`Posição inicial — ${exerciseName}`}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setFailedFrames((prev) => ({ ...prev, 0: true }))}
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
                frameIndex === 0 || failedFrames[1] ? 'opacity-100' : 'opacity-0'
              }`}
            />
            {!failedFrames[1] && (
              <img
                src={media.frames[1]}
                alt={`Execução — ${exerciseName}`}
                referrerPolicy="no-referrer"
                loading="lazy"
                onError={() => setFailedFrames((prev) => ({ ...prev, 1: true }))}
                className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
                  frameIndex === 1 ? 'opacity-100' : 'opacity-0'
                }`}
              />
            )}
          </>
        )}

        {onThumbnailClick && (
          <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent flex items-end justify-end p-1.5">
            <span className="w-6 h-6 rounded-lg bg-black/65 text-white flex items-center justify-center group-hover:bg-[#D94618] transition-colors">
              <Play className="w-3 h-3 fill-current" />
            </span>
          </div>
        )}
      </Wrapper>
    );
  }

  // Full Interactive Animated Demonstration Player
  return (
    <div className={`space-y-3 ${className}`}>
      <div className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800">
        {allFailed ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-zinc-400 p-6 text-center bg-gradient-to-br from-zinc-900 to-zinc-950">
            <Dumbbell className="w-8 h-8 text-[#D94618]" />
            <p className="text-xs font-medium text-zinc-200">{exerciseName}</p>
            <p className="text-[11px] text-zinc-400">
              Prévia fotográfica indisponível offline. Use o vídeo curto ou o passo a passo abaixo.
            </p>
          </div>
        ) : (
          <>
            <img
              src={media.frames[0]}
              alt={`Posição inicial — ${exerciseName}`}
              referrerPolicy="no-referrer"
              onError={() => setFailedFrames((prev) => ({ ...prev, 0: true }))}
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
                frameIndex === 0 || failedFrames[1] ? 'opacity-100' : 'opacity-0'
              }`}
            />
            {!failedFrames[1] && (
              <img
                src={media.frames[1]}
                alt={`Execução máxima — ${exerciseName}`}
                referrerPolicy="no-referrer"
                onError={() => setFailedFrames((prev) => ({ ...prev, 1: true }))}
                className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
                  frameIndex === 1 ? 'opacity-100' : 'opacity-0'
                }`}
              />
            )}
          </>
        )}

        {/* Measured Bottom Contrast Scrim + Live Phase Label */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-4 py-3 flex items-end justify-between gap-2">
          <div>
            <p className="text-[11px] font-mono text-zinc-300">
              {frameIndex === 0 ? 'Passo 1 de 2 · Posição inicial' : 'Passo 2 de 2 · Execução / Contração'}
            </p>
            <p className="text-xs sm:text-sm font-semibold text-white truncate max-w-[260px] sm:max-w-sm">
              {exerciseName}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0 pb-1">
            <span
              className={`h-1.5 rounded-full transition-all ${
                frameIndex === 0 ? 'w-5 bg-[#D94618]' : 'w-2 bg-white/45'
              }`}
            />
            <span
              className={`h-1.5 rounded-full transition-all ${
                frameIndex === 1 ? 'w-5 bg-[#D94618]' : 'w-2 bg-white/45'
              }`}
            />
          </div>
        </div>
      </div>

      {/* Controls Bar: Play/Pause · Step Selector · Speed · Short Video Link */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPlaying((prev) => !prev)}
            className="min-h-[40px] px-3 rounded-xl bg-[#111317] dark:bg-zinc-100 text-white dark:text-[#111317] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            {playing ? 'Pausar' : 'Animar'}
          </button>

          <div className="inline-flex items-center p-1 rounded-xl bg-zinc-100 dark:bg-[#1B1F29] border border-zinc-200/80 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setFrameIndex(0);
              }}
              className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                frameIndex === 0
                  ? 'bg-white dark:bg-[#14171E] text-[#111317] dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              1. Início
            </button>
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setFrameIndex(1);
              }}
              className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                frameIndex === 1
                  ? 'bg-white dark:bg-[#14171E] text-[#111317] dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              2. Execução
            </button>
          </div>

          <button
            type="button"
            title="Alternar velocidade da animação"
            onClick={() =>
              setSpeed((prev) =>
                prev === 'slow' ? 'normal' : prev === 'normal' ? 'fast' : 'slow',
              )
            }
            className="min-h-[40px] px-2.5 rounded-xl bg-zinc-100 dark:bg-[#1B1F29] hover:bg-zinc-200 dark:hover:bg-zinc-800 text-xs font-mono font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer tabular-nums whitespace-nowrap"
          >
            {SPEED_LABELS[speed]}
          </button>
        </div>

        <a
          href={media.videoSearchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[40px] px-3 rounded-xl bg-[#D94618]/10 dark:bg-[#D94618]/20 hover:bg-[#D94618]/20 dark:hover:bg-[#D94618]/30 text-[#D94618] dark:text-orange-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <PlayCircle className="w-4 h-4 shrink-0" />
          <span>Vídeo curto</span>
          <ExternalLink className="w-3 h-3 shrink-0 opacity-80" />
        </a>
      </div>
    </div>
  );
}
