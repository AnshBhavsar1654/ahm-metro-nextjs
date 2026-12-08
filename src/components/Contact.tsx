"use client"

import { MapPin, Phone, Mail, Clock } from "lucide-react"
import type { Icon as IconType } from "@/lib/types"
import PageHeader from "./PageHeader"
import { useI18n } from "@/i18n"

const iconProps = { strokeWidth: 1.75, size: 18, className: "mt-0.5 shrink-0 text-accent" }

const SectionTitle = ({ icon: Icon, children }: { icon: IconType; children: React.ReactNode }) => (
  <div className="flex items-center gap-3">
    <div className="flex h-10 w-10 items-center justify-center rounded-md bg-navy-100 text-accent">
      <Icon strokeWidth={1.75} size={20} />
    </div>
    <h2 className="font-sans text-lg font-semibold text-ink-900">{children}</h2>
  </div>
)

const Row = ({ icon: Icon, children }: { icon: IconType; children: React.ReactNode }) => (
  <div className="flex items-start gap-3">
    <Icon {...iconProps} />
    <div>{children}</div>
  </div>
)

const Card = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="rounded-lg border border-line-200 bg-surface-1 p-6">
    <h2 className="border-b border-line-200 pb-3 font-sans text-lg font-semibold text-ink-900">{title}</h2>
    <div className="mt-4 space-y-3 text-sm text-ink-900">{children}</div>
  </div>
)

const contactLinkClass = "break-words font-semibold text-accent underline underline-offset-2"

const Contact = () => {
  const { t } = useI18n()
  return (
    <div className="min-h-screen bg-surface-0 pb-10">
      <PageHeader title={t("contact.title")} subtitle={t("contact.subtitle")} />

      <div className="mx-auto mt-6 max-w-7xl space-y-4 px-5">
        <section
          aria-label={t("contact.info")}
          className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-line-200 bg-surface-1 p-5"
        >
          <div className="min-w-0">
            <SectionTitle icon={Phone}>{t("contact.passenger")}</SectionTitle>
            <a className={`${contactLinkClass} mt-2 inline-block text-sm`} href="mailto:care@gujaratmetrorail.com">
              care@gujaratmetrorail.com
            </a>
          </div>
          <a className="journey-action font-mono tabular-nums" href="tel:+917922960123">
            <Phone size={16} aria-hidden="true" /> +91-79-22960123
          </a>
        </section>

        <div className="grid items-start gap-4 md:grid-cols-2">
          <Card title={t("contact.lost")}>
            <Row icon={MapPin}>
              <span>{t("contact.lostOffice")}</span>
            </Row>
            <Row icon={Phone}>
              <a className={`${contactLinkClass} font-mono tabular-nums`} href="tel:+917922960123">
                079-22960123
              </a>
            </Row>
            <Row icon={Mail}>
              <a className={contactLinkClass} href="mailto:care@gujaratmetrorail.com">
                care@gujaratmetrorail.com
              </a>
            </Row>
            <Row icon={Clock}>
              <span>
                {t("contact.hours")} <span className="font-mono tabular-nums">10:30–18:10</span>
              </span>
            </Row>
            <div className="rounded-md bg-navy-100 p-4">
              <h3 className="font-semibold text-ink-900">{t("contact.important")}</h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-ink-900">
                {["contact.lost1", "contact.lost2", "contact.lost3", "contact.lost4"].map((key) => (
                  <li key={key}>{t(key)}</li>
                ))}
              </ul>
            </div>
          </Card>

          <div className="grid gap-4">
            <Card title={t("contact.general")}>
              <Row icon={Phone}>
                <a className={`${contactLinkClass} font-mono tabular-nums`} href="tel:+917923248572">
                  +91-79-23248572
                </a>
              </Row>
              <Row icon={Mail}>
                <a className={contactLinkClass} href="mailto:info@gujaratmetrorail.com">
                  info@gujaratmetrorail.com
                </a>
              </Row>
            </Card>
            <Card title={t("contact.office")}>
              <p className="font-semibold">{t("contact.company")}</p>
              <p className="font-mono text-xs text-ink-600">CIN U60200GJ20105GC059CO407</p>
              <Row icon={MapPin}>
                <span className="leading-relaxed">
                  Block No. 1, First Floor, Karmayogi Bhavan, Sector 10/A, Gandhinagar – 382010
                </span>
              </Row>
              <a
                href="https://maps.app.goo.gl/VYHpGS55k5hDJ5fL9"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block font-semibold text-accent underline underline-offset-2"
              >
                {t("contact.viewMap")}
              </a>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Contact
