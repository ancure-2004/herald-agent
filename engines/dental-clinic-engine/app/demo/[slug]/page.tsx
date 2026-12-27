import React from "react";
import type { Metadata } from "next";
import { fetchClinicPackageFromNeon } from "@/lib/neon-db";
import { getClinic } from "@/lib/get-clinic";
import DemoSwitcherClient from "@/components/DemoSwitcherClient";
import ViewTracker from "@/components/ViewTracker";
import { GenericLocalTemplate, resolveTemplate } from "@/lib/template-registry";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  let clinicName = slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  const neonRow = await fetchClinicPackageFromNeon(slug);
  if (neonRow?.name) {
    clinicName = neonRow.name;
  } else {
    try {
      const cfg = await getClinic(slug, "modern");
      if (cfg.clinicName) clinicName = cfg.clinicName;
    } catch {
      // keep formatted slug
    }
  }
  return {
    title: `${clinicName} | Website Previews`,
    description: `Compare 3 custom mobile website designs prepared for ${clinicName}.`,
  };
}

export default async function DemoChoicePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const neonRow = await fetchClinicPackageFromNeon(slug);

  let clinicName = slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  let doctorName = "Doctor";
  let isExpired = false;
  let templateId = "dental";
  let niche: string | undefined;
  let city: string | undefined;
  let accentColor: string | undefined;
  let address: string | undefined;
  let hours: string | undefined;
  let email: string | undefined;
  let phone: string | undefined;
  let services: string[] | undefined;

  if (neonRow) {
    clinicName = neonRow.name || clinicName;
    doctorName = neonRow.doctor_name || doctorName;
    phone = neonRow.primary_phone || undefined;
    const clinicMeta = neonRow.clinic_payload?.clinic;
    if (clinicMeta) {
      if (typeof clinicMeta.template_id === "string") templateId = clinicMeta.template_id;
      if (typeof clinicMeta.niche === "string") niche = clinicMeta.niche;
      if (typeof clinicMeta.city === "string") city = clinicMeta.city;
      if (typeof clinicMeta.accent_color === "string") accentColor = clinicMeta.accent_color;
      if (typeof clinicMeta.address === "string") address = clinicMeta.address;
      if (typeof clinicMeta.hours === "string") hours = clinicMeta.hours;
      if (typeof clinicMeta.email === "string") email = clinicMeta.email;
    }
    const rawServices = neonRow.clinic_payload?.services;
    if (rawServices && Array.isArray((rawServices as { items?: unknown }).items)) {
      services = ((rawServices as { items: unknown[] }).items)
        .map((item) => {
          if (typeof item === "string") return item;
          if (item && typeof item === "object" && "name" in item && typeof (item as { name?: unknown }).name === "string") {
            return (item as { name: string }).name;
          }
          return null;
        })
        .filter((item): item is string => Boolean(item));
    }
    if (neonRow.expires_at) {
      const exp = new Date(neonRow.expires_at).getTime();
      if (Date.now() > exp) {
        isExpired = true;
      }
    }
  } else {
    try {
      const fallbackCfg = await getClinic(slug, "modern");
      clinicName = fallbackCfg.clinicName || clinicName;
      doctorName = fallbackCfg.doctor?.name || doctorName;
    } catch {
      // fallback to formatted slug
    }
  }

  const template = resolveTemplate(templateId);

  if (template.id === "generic-local") {
    return (
      <>
        <ViewTracker slug={slug} design="generic-local" />
        <GenericLocalTemplate
          slug={slug}
          businessName={clinicName}
          niche={niche}
          city={city}
          accentColor={accentColor}
          services={services}
          address={address}
          hours={hours}
          phone={phone}
          email={email}
          isExpired={isExpired}
        />
      </>
    );
  }

  return (
    <>
      <ViewTracker slug={slug} design="switcher" />
      <DemoSwitcherClient
        slug={slug}
        clinicName={clinicName}
        doctorName={doctorName}
        isExpired={isExpired}
      />
    </>
  );
}
