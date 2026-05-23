import type { Mode } from '../../types';

type ModeGuide = {
  title: string;
  purpose: string;
  steps: string[];
};

const MODE_GUIDES: Record<Mode, ModeGuide> = {
  format: {
    title: 'Editor Guide',
    purpose: 'Format, minify, and validate YAML quickly while keeping a clean output pane.',
    steps: [
      'Paste YAML into the input editor.',
      'Click Format, Minify, or Validate based on your goal.',
      'Review output, then use Share, Copy, or Down to export.',
    ],
  },
  diff: {
    title: 'YAML Diff Guide',
    purpose: 'Compare original and modified YAML and inspect changed paths in detail.',
    steps: [
      'Put source YAML on the left and target YAML on the right.',
      'Click Format first if either side is hard to read.',
      'Check the diff summary and per-path details to understand changes.',
    ],
  },
  merge: {
    title: 'Merge Guide',
    purpose: 'Combine LEFT and RIGHT YAML into one merged result.',
    steps: [
      'Load or paste LEFT_YAML and RIGHT_YAML.',
      'Click Merge to generate the merged output.',
      'Review merge status, then Share, Copy, or Down the result.',
    ],
  },
  query: {
    title: 'YAMLPath Query Guide',
    purpose: 'Extract values from YAML using YAMLPath expressions.',
    steps: [
      'Paste valid YAML in the input panel.',
      'Enter a YAMLPath expression in the YAMLPath field.',
      'Click Validate to run the query and inspect the output array.',
    ],
  },
  pipeline: {
    title: 'Pipeline Guide',
    purpose: 'Run multiple transformation steps in sequence on a single YAML payload.',
    steps: [
      'Paste source YAML into PIPELINE_INPUT.',
      'Provide PIPELINE_STEPS as a YAML array of step objects.',
      'Click Run Pipeline and inspect PIPELINE_RESULT.',
    ],
  },
  privacy: {
    title: 'Privacy Guide',
    purpose: 'Mask sensitive fields using key-based and JSONPath-based masking rules.',
    steps: [
      'Paste source YAML into PRIVACY_INPUT.',
      'Define masking rules in MASK_RULES (keys or jsonPathPatterns).',
      'Click Mask Data, then review output or enable masked-only preview.',
    ],
  },
  convert: {
    title: 'Convert Guide',
    purpose: 'Convert valid YAML into JSON, XML, Properties, TypeScript DTO, or Java DTO.',
    steps: [
      'Paste valid YAML input.',
      'Choose the target format in Target selector (including DTO targets).',
      'Click Convert and export the result with Copy or Down.',
    ],
  },
  schemaGenerate: {
    title: 'Schema Generate Guide',
    purpose: 'Generate a JSON Schema from sample YAML data.',
    steps: [
      'Paste representative sample YAML.',
      'Click Generate to create the schema.',
      'Review schema output and share/export for reuse.',
    ],
  },
  schemaMock: {
    title: 'Schema Mock Guide',
    purpose: 'Generate mock data rows from a Schema definition.',
    steps: [
      'Paste a valid Schema in the input panel.',
      'Set Rows to control how many mock records to generate.',
      'Click Generate Mock and export the produced data.',
    ],
  },
  schemaValidate: {
    title: 'Schema Validate Guide',
    purpose: 'Validate YAML data against Schema and inspect validation issues.',
    steps: [
      'Provide YAML_DATA and YAML_SCHEMA in their editors.',
      'Select draft version and optional custom keywords if needed.',
      'Click Validate Schema and review ERROR_PANEL + output summary.',
    ],
  },
  convertCsv: {
    title: 'CSV Guide',
    purpose: 'Convert between YAML/JSON and CSV/TSV with configurable delimiter and quoting rules.',
    steps: [
      'Paste YAML, JSON, or CSV input (direction is auto-detected).',
      'Adjust delimiter, header, quote, and escape options.',
      'Click Convert, then export as CSV/TSV/YAML.',
    ],
  },
  escape: {
    title: 'Escape Guide',
    purpose: 'Escape raw text into structured-safe strings or unescape string values.',
    steps: [
      'Paste plain text or an escaped string.',
      'Click Escape/Unescape.',
      'Copy the transformed text from output.',
    ],
  },
  patch: {
    title: 'Patch Guide',
    purpose: 'Generate and apply RFC 6902 Patch operations.',
    steps: [
      'Use BASE_YAML and TARGET_YAML, then click Generate Patch.',
      'Review or edit PATCH_OPERATIONS as needed.',
      'Click Apply Patch to produce PATCH_RESULT and export it.',
    ],
  },
  tree: {
    title: 'Tree Guide',
    purpose: 'Explore YAML structure visually and inspect exact node paths.',
    steps: [
      'Paste YAML and click Validate to parse it.',
      'Browse nodes in the tree panel using expand/collapse controls.',
      'Inspect JSON Pointer/JSONPath and jump to nodes by path input.',
    ],
  },
};

export function getModeGuideTitle(mode: Mode): string {
  return MODE_GUIDES[mode].title;
}

type ModeGuideContentProps = {
  mode: Mode;
};

export function ModeGuideContent({ mode }: ModeGuideContentProps) {
  const guide = MODE_GUIDES[mode];

  return (
    <div className="space-y-4">
      <section className="space-y-1">
        <div className="uppercase tracking-wide text-[#64748B] dark:text-[#A2AAB8]">Purpose</div>
        <p className="text-[#334155] dark:text-[#C7CED9]">{guide.purpose}</p>
      </section>
      <section className="space-y-1">
        <div className="uppercase tracking-wide text-[#64748B] dark:text-[#A2AAB8]">How to use</div>
        <ol className="list-decimal space-y-1 pl-4">
          {guide.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>
    </div>
  );
}
