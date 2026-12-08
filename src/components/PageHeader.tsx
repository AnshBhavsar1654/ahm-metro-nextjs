"use client"

// Page title shared by every sub-page: plain text on the page background, with clear space
// below the navbar.
const PageHeader = ({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) => (
  <header className="mx-auto max-w-7xl px-5 pt-7 sm:pt-9">
    <h1 className="font-sans text-3xl font-semibold tracking-tight text-ink-900 md:text-4xl">{title}</h1>
    {subtitle && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-600 md:text-base">{subtitle}</p>}
    {children && <div className="mt-3">{children}</div>}
  </header>
)

export default PageHeader
