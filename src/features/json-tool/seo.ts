import { MODE_PATHS } from './modeRoutes';
import type { Mode } from './types';

const SITE_NAME = 'YAML Dev Tool';
const SITE_URL = 'https://yaml-tools.thanhlv.com';
const DEFAULT_OG_IMAGE = `${SITE_URL}/pwa-512x512.svg`;
const PAGE_SCHEMA_ID = 'ld-yaml-page';

type ModeSeoConfig = {
  title: string;
  description: string;
};

const MODE_SEO: Record<Mode, ModeSeoConfig> = {
  format: {
    title: 'YAML Editor & Validator',
    description: 'Format, minify, and validate YAML instantly in a fast online editor.',
  },
  diff: {
    title: 'YAML Diff Tool',
    description: 'Compare two YAML or JSON documents and inspect detailed path-by-path differences.',
  },
  merge: {
    title: 'YAML Merge Tool',
    description: 'Merge left and right YAML or JSON structures with a clear merge summary.',
  },
  query: {
    title: 'YAMLPath Query Tool',
    description: 'Run YAMLPath queries to extract and inspect nested YAML values.',
  },
  pipeline: {
    title: 'YAML Transform Pipeline',
    description: 'Apply query, set, remove, pick, mask, and convert steps on YAML data.',
  },
  privacy: {
    title: 'YAML Privacy Masking',
    description: 'Mask sensitive YAML fields by key names and JSONPath patterns.',
  },
  tree: {
    title: 'YAML Tree Explorer',
    description: 'Explore YAML structure with tree navigation, JSON Pointer, and JSONPath.',
  },
  convert: {
    title: 'YAML Converter',
    description: 'Convert YAML to JSON, XML, Properties, TypeScript DTO, or Java DTO.',
  },
  schemaGenerate: {
    title: 'Schema Generator',
    description: 'Generate JSON Schema from sample YAML payloads.',
  },
  schemaMock: {
    title: 'Schema Mock Data',
    description: 'Generate mock YAML data from JSON Schema with configurable row counts.',
  },
  schemaValidate: {
    title: 'Schema Validator',
    description: 'Validate YAML against JSON Schema using draft-07, 2019-09, or 2020-12.',
  },
  convertCsv: {
    title: 'YAML CSV Converter',
    description: 'Convert YAML/JSON to CSV or CSV to YAML with delimiter and quoting options.',
  },
  escape: {
    title: 'YAML String Escape Tool',
    description: 'Escape or unescape structured string content quickly.',
  },
  patch: {
    title: 'Patch Tool',
    description: 'Generate and apply RFC 6902 patch operations.',
  },
};

function toAbsoluteUrl(pathname: string): string {
  return new URL(pathname, `${SITE_URL}/`).toString();
}

function upsertMetaTag(attribute: 'name' | 'property', key: string, content: string): void {
  const selector = `meta[${attribute}="${key}"]`;
  const existing = document.head.querySelector<HTMLMetaElement>(selector);

  if (existing) {
    existing.setAttribute('content', content);
    return;
  }

  const meta = document.createElement('meta');
  meta.setAttribute(attribute, key);
  meta.setAttribute('content', content);
  document.head.appendChild(meta);
}

function upsertCanonicalLink(href: string): void {
  const existing = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');

  if (existing) {
    existing.setAttribute('href', href);
    return;
  }

  const link = document.createElement('link');
  link.setAttribute('rel', 'canonical');
  link.setAttribute('href', href);
  document.head.appendChild(link);
}

function upsertJsonLdScript(id: string, payload: Record<string, unknown>): void {
  const existing = document.head.querySelector<HTMLScriptElement>(`script#${id}[type="application/ld+json"]`);
  const serializedPayload = JSON.stringify(payload);

  if (existing) {
    existing.textContent = serializedPayload;
    return;
  }

  const script = document.createElement('script');
  script.id = id;
  script.type = 'application/ld+json';
  script.textContent = serializedPayload;
  document.head.appendChild(script);
}

export function applySeoForMode(mode: Mode): void {
  if (typeof document === 'undefined') {
    return;
  }

  const seo = MODE_SEO[mode];
  const canonicalPath = MODE_PATHS[mode];
  const canonicalUrl = toAbsoluteUrl(canonicalPath);
  const fullTitle = `${seo.title} | ${SITE_NAME}`;

  document.title = fullTitle;

  upsertMetaTag('name', 'description', seo.description);
  upsertMetaTag('name', 'robots', 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1');

  upsertMetaTag('property', 'og:type', 'website');
  upsertMetaTag('property', 'og:site_name', SITE_NAME);
  upsertMetaTag('property', 'og:title', fullTitle);
  upsertMetaTag('property', 'og:description', seo.description);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('property', 'og:image', DEFAULT_OG_IMAGE);

  upsertMetaTag('name', 'twitter:card', 'summary_large_image');
  upsertMetaTag('name', 'twitter:title', fullTitle);
  upsertMetaTag('name', 'twitter:description', seo.description);
  upsertMetaTag('name', 'twitter:image', DEFAULT_OG_IMAGE);

  upsertCanonicalLink(canonicalUrl);

  upsertJsonLdScript(PAGE_SCHEMA_ID, {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: fullTitle,
    description: seo.description,
    url: canonicalUrl,
    isPartOf: {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
    },
  });
}
