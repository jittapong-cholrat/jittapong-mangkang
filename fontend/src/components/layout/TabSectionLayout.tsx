import type { ReactNode } from "react"
import type { LucideIcon } from "lucide-react"

import { ROLE_LABELS, type UserAccount } from "@/lib/auth"

interface TabSectionLayoutProps {
  title: string
  parentLabel?: string
  description: string
  icon: LucideIcon
  user: UserAccount
  children?: ReactNode
}

export function TabSectionLayout({
  title,
  parentLabel,
  description,
  icon: Icon,
  user,
  children,
}: TabSectionLayoutProps) {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/15 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl border border-amber-400/25 bg-[#12100b] text-amber-300">
            <Icon className="size-5" />
          </div>
          <div>
            {parentLabel && (
              <p className="text-xs text-amber-300/80">{parentLabel}</p>
            )}
            <h2 className="text-xl font-bold tracking-tight text-amber-50 sm:text-2xl">
              {title}
            </h2>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/20 bg-[#0c0c0f] px-3 py-1 text-xs text-neutral-300">
          ผู้ใช้งาน: <strong className="text-amber-200">{user.username}</strong>{" "}
          ({ROLE_LABELS[user.role]})
        </span>
      </div>

      {children ?? (
        <section className="gold-border-gradient flex min-h-[320px] flex-col items-center justify-center rounded-2xl p-6 text-center sm:min-h-[400px] sm:p-10">
          <div className="mb-3 flex size-12 items-center justify-center rounded-2xl border border-amber-400/25 bg-[#12100b] text-amber-300">
            <Icon className="size-6" />
          </div>
          <h3 className="text-base font-semibold text-amber-100 sm:text-lg">
            {title}
          </h3>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-neutral-400 sm:text-sm">
            {description}
          </p>
        </section>
      )}
    </div>
  )
}
