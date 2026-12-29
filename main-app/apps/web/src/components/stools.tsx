import type * as React from "react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"

/**
 * The plastic stools of a Vietnamese sidewalk hangout (the app icon is one), drawn as flat geometry.
 * Stacked stools nest, so each one above shows only its rim over the stool below.
 */

const STOOL_HEIGHT = 96
const NEST_OFFSET = 15

export const STOOL_RIM = { x: 8, y: 0, width: 104, height: 13, rx: 4 }

// Body widens toward the floor; the arch between the legs and the cut-out
// handle on the side panel are holes (even-odd fill).
export const BODY_PATH = [
  "M17 12 H103 L114 96 H88 Q84 70 60 70 Q36 70 32 96 H6 Z",
  "M46 30 h28 a9 9 0 0 1 0 18 h-28 a9 9 0 0 1 0 -18 Z",
].join(" ")

function Stool({
  x,
  y,
  color,
  nested = false,
}: {
  x: number
  y: number
  color: string
  /** A stool nested in the one below shows only its rim. */
  nested?: boolean
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {!nested && <path d={BODY_PATH} fill={color} fillRule="evenodd" />}
      <rect x={8} y={0} width={104} height={13} rx={4} fill={color} />
      {/* Shadow under the rim gives the stack its depth. */}
      <rect x={14} y={13} width={92} height={nested ? 2 : 4} fill="black" opacity={0.16} />
    </g>
  )
}

function Stack({ x, colors, floor }: { x: number; colors: string[]; floor: number }) {
  // colors[0] is the bottom stool. Draw it last so its rim sits in front of the rims above.
  return (
    <>
      {colors
        .map((color, index) => (
          <Stool
            key={index}
            x={x}
            y={floor - STOOL_HEIGHT - index * NEST_OFFSET}
            color={color}
            nested={index > 0}
          />
        ))
        .reverse()}
    </>
  )
}

const RED = "var(--stool-red)"
const PALE = "var(--stool-cream)"
const DEEP = "var(--stool-deep)"
const YELLOW = "var(--stool-yellow)"

/** The app icon: one stool, in the current text color unless told otherwise. */
export function StoolMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 100" className={cn("h-[0.9em] w-auto shrink-0", className)} aria-hidden>
      <path d={BODY_PATH} fill="currentColor" fillRule="evenodd" />
      <rect {...STOOL_RIM} fill="currentColor" />
    </svg>
  )
}

export function StoolScene({
  className,
  animated = false,
  onCard = false,
}: {
  className?: string
  /** Slide the last stool out of the stack once, as if someone pulled it up for you. */
  animated?: boolean
  /** Drawn for marigold; on a cream or dark card the cream stools become marigold to stay visible. */
  onCard?: boolean
}) {
  const { t } = useTranslation()
  const floor = 190
  const pale = onCard ? YELLOW : PALE
  return (
    <svg
      viewBox="0 0 440 200"
      className={cn("h-auto w-full", className)}
      role="img"
      aria-label={t("scene.stools")}
    >
      <Stack x={0} floor={floor} colors={[RED, RED, pale, RED, RED, pale]} />
      <Stack x={134} floor={floor} colors={[pale, DEEP, pale, DEEP]} />
      {/* The one pulled out from the stack, waiting for someone to sit. */}
      <g className={animated ? "stool-pull" : undefined}>
        <Stool x={300} y={floor - STOOL_HEIGHT} color={RED} />
      </g>
      <rect x={0} y={floor} width={440} height={3} rx={1.5} fill={DEEP} opacity={0.35} />
    </svg>
  )
}

/**
 * Waiting: stools stack up one at a time, then start again. Only for waits of a few seconds
 * with a text label beside it (the label says what's happening; this just shows it's alive).
 */
export function StoolLoader({
  className,
  onYellow = false,
}: {
  className?: string
  /** On a marigold badge the yellow stool would vanish, so use cream there instead. */
  onYellow?: boolean
}) {
  const floor = 150
  const colors = [RED, onYellow ? PALE : YELLOW, RED]
  return (
    <svg viewBox="0 0 120 150" className={cn("h-[1.25em] w-auto shrink-0", className)} aria-hidden>
      {colors
        .map((color, index) => (
          <g
            key={index}
            className={index > 0 ? "stool-loader-rim" : undefined}
            style={{ "--i": index } as React.CSSProperties}
          >
            <Stool
              x={0}
              y={floor - STOOL_HEIGHT - index * NEST_OFFSET * 1.6}
              color={color}
              nested={index > 0}
            />
          </g>
        ))
        .reverse()}
    </svg>
  )
}

/** Everyone's square: the stools get stacked away, once. */
export function StoolsPutAway({ className }: { className?: string }) {
  const floor = 140
  // Not cream: it disappears on a cream card. Marigold reads in both themes.
  const colors = [RED, YELLOW, RED, YELLOW]
  return (
    <svg viewBox="0 0 120 140" className={cn("h-14 w-auto shrink-0", className)} aria-hidden>
      {colors
        .map((color, index) => (
          <g
            key={index}
            className={index > 0 ? "stool-put-away" : undefined}
            style={{ "--i": index } as React.CSSProperties}
          >
            <Stool
              x={0}
              y={floor - STOOL_HEIGHT - index * NEST_OFFSET}
              color={color}
              nested={index > 0}
            />
          </g>
        ))
        .reverse()}
    </svg>
  )
}
