import React from "react";

export type TemplateId = "dental" | "generic-local";

export interface TemplateEntry {
  id: TemplateId;
  label: string;
  isFallback?: boolean;
}

export interface GenericLocalService {
  name: string;
  description?: string;
}

export interface GenericLocalTemplateProps {
  slug: string;
  businessName: string;
  niche?: string;
  city?: string;
  tagline?: string;
  accentColor?: string;
  services?: Array<string | GenericLocalService>;
  highlights?: string[];
  address?: string;
  hours?: string;
  phone?: string;
  email?: string;
  whatsapp?: string;
  isExpired?: boolean;
}

export const DEFAULT_TEMPLATE_ID: TemplateId = "generic-local";

export const TEMPLATE_REGISTRY: Record<TemplateId, TemplateEntry> = {
  dental: {
    id: "dental",
    label: "Dental Clinic Switcher",
  },
  "generic-local": {
    id: "generic-local",
    label: "Generic Local Business",
    isFallback: true,
  },
};

export function resolveTemplateId(templateId?: string | null): TemplateId {
  const normalized = templateId?.trim().toLowerCase();
  if (normalized && Object.prototype.hasOwnProperty.call(TEMPLATE_REGISTRY, normalized)) {
    return normalized as TemplateId;
  }
  return DEFAULT_TEMPLATE_ID;
}

export function resolveTemplate(templateId?: string | null): TemplateEntry {
  return TEMPLATE_REGISTRY[resolveTemplateId(templateId)];
}

const DEFAULT_SERVICES: GenericLocalService[] = [
  {
    name: "Consultation",
    description: "Speak directly with our team to discuss what you need.",
  },
  {
    name: "Core Services",
    description: "Tailored solutions delivered with local care and consistency.",
  },
  {
    name: "Follow-up Support",
    description: "Ongoing guidance and scheduling whenever you need us.",
  },
];

const DEFAULT_HIGHLIGHTS = [
  "Trusted local business serving the community",
  "Clear pricing and fast response times",
  "Convenient booking by phone or message",
];

function normalizeServices(services?: Array<string | GenericLocalService>): GenericLocalService[] {
  if (!services || services.length === 0) {
    return DEFAULT_SERVICES;
  }
  return services.map((service) =>
    typeof service === "string"
      ? { name: service, description: "Available by appointment or walk-in." }
      : service
  );
}

export function GenericLocalTemplate({
  businessName,
  niche = "Local Business",
  city,
  tagline,
  accentColor = "#0f766e",
  services,
  highlights,
  address,
  hours,
  phone,
  email,
  whatsapp,
  isExpired = false,
}: GenericLocalTemplateProps) {
  const serviceItems = normalizeServices(services);
  const trustItems = highlights && highlights.length > 0 ? highlights : DEFAULT_HIGHLIGHTS;
  const heroSubtitle =
    tagline ||
    `Trusted ${niche.toLowerCase()}${city ? ` in ${city}` : ""}. Reach out to book a visit or ask a quick question.`;
  const contactHref = whatsapp
    ? `https://wa.me/${whatsapp.replace(/[^\d]/g, "")}`
    : phone
      ? `tel:${phone.replace(/[^\d+]/g, "")}`
      : email
        ? `mailto:${email}`
        : "#contact";

  if (isExpired) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center px-6 py-16">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-2xl font-semibold text-slate-900">{businessName}</h1>
          <p className="mt-3 text-sm text-slate-600">
            This preview link has expired. Please contact us for an updated preview.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header
        className="text-white"
        style={{
          background: `linear-gradient(135deg, ${accentColor} 0%, #0f172a 100%)`,
        }}
      >
        <div className="mx-auto max-w-5xl px-6 py-16 sm:py-20">
          <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-medium uppercase tracking-wider text-white">
            {niche}
            {city ? ` • ${city}` : ""}
          </span>
          <h1 className="mt-5 text-3xl font-bold tracking-tight sm:text-5xl">
            {businessName}
          </h1>
          <p className="mt-4 max-w-2xl text-base text-slate-100 sm:text-lg">
            {heroSubtitle}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href={contactHref}
              className="inline-flex items-center justify-center rounded-xl px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:opacity-90"
              style={{ backgroundColor: accentColor }}
            >
              Book or Enquire
            </a>
            <a
              href="#services"
              className="inline-flex items-center justify-center rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
            >
              Explore Services
            </a>
          </div>
        </div>
      </header>

      <section id="services" className="mx-auto max-w-5xl px-6 py-14">
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
          Services
        </h2>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {serviceItems.map((service) => (
            <article
              key={service.name}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div
                className="mb-3 h-1.5 w-10 rounded-full"
                style={{ backgroundColor: accentColor }}
              />
              <h3 className="text-lg font-semibold text-slate-900">
                {service.name}
              </h3>
              {service.description ? (
                <p className="mt-2 text-sm text-slate-600">{service.description}</p>
              ) : null}
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-6 pb-14">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold text-slate-900">
              Why Choose {businessName}
            </h2>
            <ul className="mt-4 space-y-3 text-sm text-slate-700">
              {trustItems.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span
                    className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: accentColor }}
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div
            id="contact"
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-xl font-semibold text-slate-900">
              Location, Hours & Contact
            </h2>
            <dl className="mt-4 space-y-3 text-sm text-slate-700">
              {address ? (
                <div>
                  <dt className="font-medium text-slate-900">Address</dt>
                  <dd className="text-slate-600">{address}</dd>
                </div>
              ) : null}
              {hours ? (
                <div>
                  <dt className="font-medium text-slate-900">Hours</dt>
                  <dd className="text-slate-600">{hours}</dd>
                </div>
              ) : null}
              {phone ? (
                <div>
                  <dt className="font-medium text-slate-900">Phone</dt>
                  <dd className="text-slate-600">{phone}</dd>
                </div>
              ) : null}
              {email ? (
                <div>
                  <dt className="font-medium text-slate-900">Email</dt>
                  <dd className="text-slate-600">{email}</dd>
                </div>
              ) : null}
              {whatsapp ? (
                <div>
                  <dt className="font-medium text-slate-900">WhatsApp</dt>
                  <dd className="text-slate-600">{whatsapp}</dd>
                </div>
              ) : null}
              {!address && !hours && !phone && !email && !whatsapp ? (
                <dd className="text-slate-600">
                  Contact details will be confirmed when you reach out.
                </dd>
              ) : null}
            </dl>
          </div>
        </div>
      </section>
    </main>
  );
}
