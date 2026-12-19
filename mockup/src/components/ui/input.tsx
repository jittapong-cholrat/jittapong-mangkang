import * as React from "react"

import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-11 w-full rounded-lg border border-amber-500/20 bg-[#070709] px-3.5 py-2 text-base text-foreground shadow-inner transition-colors placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:border-amber-400/70 focus-visible:ring-2 focus-visible:ring-amber-400/20 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm",
        className
      )}
      {...props}
    />
  )
}

export { Input }
