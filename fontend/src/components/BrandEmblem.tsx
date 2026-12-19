import { cn } from "@/lib/utils"

interface BrandEmblemProps {
  className?: string
  size?: "sm" | "md" | "lg"
}

export function BrandEmblem({ className, size = "md" }: BrandEmblemProps) {
  const sizeClasses = {
    sm: "size-11",
    md: "size-14",
    lg: "size-16",
  }[size]

  return (
    <div
      className={cn(
        "relative inline-flex items-center justify-center rounded-2xl bg-[#09090b] p-2.5 shadow-[0_0_30px_-8px_rgba(212,175,55,0.35)] ring-1 ring-amber-400/30",
        sizeClasses,
        className
      )}
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="size-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id="gold-nib-grad"
            x1="8"
            y1="8"
            x2="56"
            y2="56"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#9c6f19" />
            <stop offset="28%" stopColor="#f6e29c" />
            <stop offset="52%" stopColor="#d4af37" />
            <stop offset="78%" stopColor="#fff1b8" />
            <stop offset="100%" stopColor="#aa771c" />
          </linearGradient>
          <linearGradient
            id="gold-stroke-grad"
            x1="4"
            y1="4"
            x2="60"
            y2="60"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#e8cb73" stopOpacity="0.9" />
            <stop offset="50%" stopColor="#b38728" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#f7e49e" stopOpacity="0.9" />
          </linearGradient>
        </defs>

        {/* Outer ornamental frame */}
        <path
          d="M32 4L56 18V46L32 60L8 46V18L32 4Z"
          stroke="url(#gold-stroke-grad)"
          strokeWidth="1.5"
          fill="#070709"
        />

        {/* Fountain pen nib */}
        <path
          d="M32 13L42.5 31.5L38 45H26L21.5 31.5L32 13Z"
          stroke="url(#gold-nib-grad)"
          strokeWidth="2"
          strokeLinejoin="round"
          fill="url(#gold-nib-grad)"
          fillOpacity="0.14"
        />

        {/* Nib slit & breather hole */}
        <line
          x1="32"
          y1="14"
          x2="32"
          y2="29"
          stroke="url(#gold-nib-grad)"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <circle
          cx="32"
          cy="32"
          r="2.6"
          fill="url(#gold-nib-grad)"
        />

        {/* Collar band */}
        <rect
          x="25"
          y="45"
          width="14"
          height="4.5"
          rx="1.2"
          fill="url(#gold-nib-grad)"
        />
      </svg>
    </div>
  )
}
