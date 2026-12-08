"use client"

import { useState, useEffect } from "react"
import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import ThemeToggle from "./ThemeToggle"
import LanguageSwitcher from "./LanguageSwitcher"
import { useI18n } from "@/i18n"
import { Home, Route, TrainFront, MapPin, Accessibility, Clock, Phone, Info, Menu, X } from "lucide-react"

const NAV_ITEMS = [
  { to: "/", label: "nav.home", icon: Home },
  { to: "/routes", label: "nav.routes", icon: Route },
  { to: "/stations", label: "nav.stations", icon: TrainFront },
  { to: "/nearest-stations", label: "nav.nearest", icon: MapPin },
  { to: "/facilities", label: "nav.facilities", icon: Accessibility },
  { to: "/schedule", label: "nav.schedule", icon: Clock },
  { to: "/contact", label: "nav.contact", icon: Phone },
  { to: "/stations-info", label: "nav.stationsInfo", icon: Info },
]

const iconProps = { strokeWidth: 1.75, size: 20 }

function Navbar() {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const pathname = usePathname()
  const { t } = useI18n()

  useEffect(() => {
    setIsMenuOpen(false)
  }, [pathname])

  const desktopClass = (to: string) =>
    "flex min-h-11 items-center gap-2 whitespace-nowrap border-b-2 px-2.5 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent " +
    (pathname === to
      ? "border-accent font-semibold text-accent"
      : "border-transparent text-ink-600 hover:bg-chrome-700/50 hover:text-ink-900")

  const mobileClass = (to: string) =>
    "flex min-h-11 items-center gap-3 border-b border-line-200 px-4 py-3 text-base font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent " +
    (pathname === to ? "bg-chrome-700 font-semibold text-accent" : "text-ink-600 hover:bg-chrome-700/50 hover:text-ink-900")

  return (
    <nav className="fixed top-0 z-[2000] w-full border-b border-line-200 bg-chrome-900" aria-label={t("nav.main")}>
      <div className="relative mx-auto flex min-h-[64px] max-w-7xl items-center justify-between px-5 py-3">
        <Link
          href="/"
          className="flex min-w-0 items-center gap-2 rounded text-ink-900 no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
        >
          <Image src="/logo.png" alt={t("app.name")} width={33} height={40} className="h-10 w-auto shrink-0" priority />
          <span className="max-w-[10rem] truncate text-sm font-semibold xl:hidden" aria-hidden="true">
            {t("app.name")}
          </span>
        </Link>

        <div className="absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 items-center xl:flex">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <Link key={to} href={to} className={desktopClass(to)} aria-current={pathname === to ? "page" : undefined}>
              <Icon {...iconProps} /> {t(label)}
            </Link>
          ))}
        </div>

        <div className="hidden shrink-0 items-center gap-1 xl:flex">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>

        <div className="flex items-center gap-1 xl:hidden">
          <LanguageSwitcher />
          <ThemeToggle />
          <button
            type="button"
            className="inline-flex items-center justify-center rounded-md p-2 text-ink-900 transition hover:bg-chrome-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            onClick={() => setIsMenuOpen((open) => !open)}
            aria-label={t("nav.menu")}
            aria-expanded={isMenuOpen}
            aria-controls="mobile-menu"
          >
            {isMenuOpen ? <X {...iconProps} /> : <Menu {...iconProps} />}
          </button>
        </div>
      </div>

      <div
        id="mobile-menu"
        className={`overflow-hidden bg-chrome-900 shadow-lg transition-[max-height] duration-300 ease-in-out xl:hidden ${isMenuOpen ? "max-h-[560px]" : "max-h-0"}`}
      >
        <div className="flex flex-col pb-4">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              href={to}
              className={mobileClass(to)}
              aria-current={pathname === to ? "page" : undefined}
              tabIndex={isMenuOpen ? 0 : -1}
            >
              <Icon {...iconProps} /> {t(label)}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  )
}

export default Navbar
