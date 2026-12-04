import { cx } from '@/lib/cx'

/**
 * The Orion Agent mark — three interlocked modules (orchestration,
 * autonomy, coordination) rendered as a single monochrome unit: the
 * brand guide's preferred form at UI sizes. Geometry is measured from
 * the official raster (branding/logo-src.png): three rounded hooks whose
 * edges sit on the 30/90/150 degree isometric grid, viewBox 0 0 512 512.
 * Fills are re-bound to the text token so each of the six palettes repaints it.
 */
export type OrionMarkSize = 'sm' | 'md' | 'lg' | 'xl'

export type OrionMarkProps = {
  size?: OrionMarkSize
  className?: string
}

const SIZES: Record<OrionMarkSize, { box: string }> = {
  sm: { box: 'h-6 w-6' },
  md: { box: 'h-8 w-8' },
  lg: { box: 'h-[38px] w-[38px]' },
  xl: { box: 'h-20 w-20' },
}

// Monochrome outlines of the three modules, in the same order as
// branding/logo.svg (left, top-right, bottom). Keep in step with
// mobile/src/ui/Logo.tsx, which shows the same paths on the phone browser.
const MODULE_PATHS = [
  'M145.58 134.49C160.99 125.6 179.97 125.6 195.38 134.49L276.69 181.44C279.22 182.9 280.78 185.6 280.78 188.52C280.78 191.44 279.22 194.14 276.69 195.6L183.81 249.23C169.63 257.42 160.89 272.56 160.89 288.94L160.89 379.73C160.89 388.39 156.27 396.39 148.77 400.71L148.21 401.04C140.76 405.34 131.58 405.34 124.13 401.04L74.56 372.43C59.07 363.48 49.52 346.94 49.52 329.05L49.52 223.63C49.52 202.79 60.64 183.53 78.68 173.11L145.58 134.49Z',
  'M244.39 38.86C260.22 29.72 279.73 29.72 295.57 38.86L428.04 115.34C449.35 127.65 462.48 150.39 462.48 174.99L462.48 258.57C462.48 273.54 454.49 287.38 441.53 294.86L400.22 318.71C397.22 320.44 393.82 321.35 390.36 321.35L377.08 321.35C367.22 321.35 359.24 313.37 359.24 303.51L359.24 232.06C359.24 211.49 348.26 192.48 330.45 182.2L215.56 115.87C204.78 109.64 198.14 98.14 198.14 85.68C198.14 73.23 204.78 61.73 215.56 55.5L244.39 38.86Z',
  'M197.47 292.41C197.47 279.59 204.31 267.75 215.41 261.34L284.11 221.67C290.75 217.84 298.94 217.84 305.58 221.67L307.42 222.73C313.83 226.44 317.78 233.28 317.78 240.69L317.78 287.42C317.78 301.63 325.36 314.76 337.67 321.86L432.32 376.51C442.41 382.34 448.63 393.11 448.63 404.76C448.63 416.42 442.41 427.19 432.32 433.02L361.38 473.98C347.48 482.01 330.35 482.01 316.44 473.98L224.96 421.16C207.95 411.34 197.47 393.19 197.47 373.54L197.47 292.41Z',
]

export function OrionMark({ size = 'md', className }: OrionMarkProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 512 512"
      className={cx('flex-shrink-0', SIZES[size].box, className)}
      role="presentation"
    >
      {MODULE_PATHS.map((d) => (
        <path key={d.slice(0, 24)} d={d} fill="var(--color-text-primary)" />
      ))}
    </svg>
  )
}
