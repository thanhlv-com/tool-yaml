import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { JSONPath } from 'jsonpath-plus';
import YAML from 'yaml';
import type {
  ConvertSourceFormat,
  ConvertTargetFormat,
  CsvOptions,
  ErrorStatus,
  Mode,
  OutputLanguage,
  ProcessAction,
  SchemaDraft,
  SchemaValidationIssue,
  ThemeMode,
} from './types';
import {
  convertJsonToJavaDto,
  applyJsonPatchOperations,
  convertCsvToJson,
  convertJsonToProperties,
  convertJsonToCsv,
  convertJsonToTypeScriptDto,
  convertJsonToXml,
  escapeOrUnescapeJsonString,
  generateJsonDiffReport,
  generateJsonPatchOperations,
  generateMockDataFromSchema,
  generateJsonSchemaFromSample,
  maskJsonSensitiveData,
  mergeJsonStructures,
  runJsonTransformPipeline,
  type JsonDiffReport,
  validateJsonBySchema,
} from './utils';

type MonacoMarker = {
  severity: number;
  startLineNumber: number;
  startColumn: number;
  message: string;
};

const STORAGE_KEY = 'yaml-dev-tool.state.v1';

const DEFAULT_YAML_INPUT = `tool: YAML Dev Tool
version: 1.0
features:
  - Format
  - Validate
  - Diff
  - Query
  - Convert
is_awesome: true`;
const DEFAULT_SCHEMA_INPUT = `type: object
properties:
  tool:
    type: string
  version:
    type: number
required:
  - tool
  - version
additionalProperties: true`;
const DEFAULT_SCHEMA_MOCK_INPUT = `type: object
properties:
  id:
    type: integer
    minimum: 1
  name:
    type: string
    minLength: 3
  email:
    type: string
    format: email
  role:
    type: string
    enum:
      - admin
      - editor
      - viewer
  active:
    type: boolean
    default: true
  tags:
    type: array
    items:
      type: string
    minItems: 1
    maxItems: 3
required:
  - id
  - name
  - email
additionalProperties: false`;
const DEFAULT_SCHEMA_IMPORTS_INPUT = '[]';
const DEFAULT_PATCH_BASE_INPUT = `status: ok
code: 200`;
const DEFAULT_PATCH_TARGET_INPUT = `status: error
code: 500
message: Failed`;
const DEFAULT_PATCH_OPERATIONS_INPUT = `- op: replace
  path: /status
  value: error
- op: replace
  path: /code
  value: 500`;
const DEFAULT_MERGE_LEFT_INPUT = `service:
  name: yaml-tool
  features:
    - format
    - diff
  retries: 2
  enabled: true`;
const DEFAULT_MERGE_RIGHT_INPUT = `service:
  features:
    - format
    - merge
    - schema
  retries: 5
  timeout: 3000
meta:
  version: 2.0.0`;
const DEFAULT_PIPELINE_STEPS_INPUT = `- type: query
  path: $.features[*]
- type: convert
  target: json`;
const DEFAULT_PRIVACY_RULES_INPUT = `keys:
  - password
  - token
  - authorization
  - email
  - phone
jsonPathPatterns: []
maskText: '***REDACTED***'
keepStartVisible: 0
keepEndVisible: 4`;

const DEFAULT_CSV_OPTIONS: CsvOptions = {
  delimiter: ',',
  hasHeaderRow: true,
  quoteStrategy: 'auto',
  escapeStrategy: 'double',
};
const DEFAULT_MOCK_DATA_COUNT = 1;

type InputMode = Exclude<Mode, 'diff' | 'patch' | 'merge'>;

const INPUT_MODES: InputMode[] = [
  'format',
  'query',
  'pipeline',
  'privacy',
  'convert',
  'schemaGenerate',
  'schemaMock',
  'schemaValidate',
  'convertCsv',
  'escape',
  'tree',
];
const ALL_MODES: Mode[] = [
  'format',
  'diff',
  'merge',
  'query',
  'pipeline',
  'privacy',
  'convert',
  'schemaGenerate',
  'schemaMock',
  'schemaValidate',
  'convertCsv',
  'escape',
  'patch',
  'tree',
];

type PersistedState = {
  version: 4;
  sharedInput: string;
  inputByMode: Record<InputMode, string>;
  syncInputAcrossModes: boolean;
  showArrayHints: boolean;
  historyEnabled: boolean;
  schemaInput: string;
  schemaImportsInput: string;
  output: string;
  outputLanguage: OutputLanguage;
  convertSourceFormat: ConvertSourceFormat;
  convertTargetFormat: ConvertTargetFormat;
  diffOriginal: string;
  diffModified: string;
  jsonPath: string;
  theme: ThemeMode;
  csvOptions: CsvOptions;
  schemaDraft: SchemaDraft;
  schemaCustomKeywordsInput: string;
  mockDataCount: number;
  pipelineStepsInput: string;
  privacyRulesInput: string;
  privacyPreviewMaskedOnly: boolean;
  patchBaseInput: string;
  patchTargetInput: string;
  patchOperationsInput: string;
  mergeLeftInput: string;
  mergeRightInput: string;
  workspaceHistoryByMode: WorkspaceHistoryByMode;
  lastMode: Mode;
};

type WorkspaceSnapshotState = {
  syncInputAcrossModes: boolean;
  input?: string;
  output: string;
  outputLanguage: OutputLanguage;
  jsonPath?: string;
  convertTargetFormat?: ConvertTargetFormat;
  csvOptions?: CsvOptions;
  schemaInput?: string;
  schemaImportsInput?: string;
  schemaDraft?: SchemaDraft;
  schemaCustomKeywordsInput?: string;
  mockDataCount?: number;
  pipelineStepsInput?: string;
  privacyRulesInput?: string;
  privacyPreviewMaskedOnly?: boolean;
  diffOriginal?: string;
  diffModified?: string;
  patchBaseInput?: string;
  patchTargetInput?: string;
  patchOperationsInput?: string;
  mergeLeftInput?: string;
  mergeRightInput?: string;
};

type WorkspaceHistoryEntry = {
  id: string;
  label: string;
  createdAt: string;
  state: WorkspaceSnapshotState;
};

type WorkspaceHistoryTimeline = {
  entries: WorkspaceHistoryEntry[];
  cursor: number;
};

type WorkspaceHistoryByMode = Record<Mode, WorkspaceHistoryTimeline>;

type SharePayload = {
  version: 1;
  mode: Mode;
  input?: string;
  jsonPath?: string;
  convertTargetFormat?: ConvertTargetFormat;
  csvOptions?: Partial<CsvOptions>;
  schemaInput?: string;
  schemaImportsInput?: string;
  schemaDraft?: SchemaDraft;
  schemaCustomKeywordsInput?: string;
  mockDataCount?: number;
  pipelineStepsInput?: string;
  privacyRulesInput?: string;
  privacyPreviewMaskedOnly?: boolean;
  diffOriginal?: string;
  diffModified?: string;
  patchBaseInput?: string;
  patchTargetInput?: string;
  patchOperationsInput?: string;
  mergeLeftInput?: string;
  mergeRightInput?: string;
};

const SHARE_QUERY_PARAM = 'share';
const SHARE_VERSION = 1;
const LARGE_INPUT_SIZE_THRESHOLD = 200_000;
const BASE_AUTO_PROCESS_DEBOUNCE_MS = 120;
const LARGE_AUTO_PROCESS_DEBOUNCE_MS = 450;
const LARGE_DIFF_SIZE_THRESHOLD = 300_000;
const BASE_DIFF_DEBOUNCE_MS = 80;
const LARGE_DIFF_DEBOUNCE_MS = 400;
const MAX_DIFF_DETAILS_DEFAULT = 600;
const MAX_DIFF_DETAILS_FOR_LARGE_INPUT = 200;
const MAX_PERSIST_TEXT_LENGTH = 1_000_000;
const MAX_WORKSPACE_HISTORY_ENTRIES = 40;
const WORKSPACE_HISTORY_DEBOUNCE_MS = 700;
const MAX_WORKSPACE_SNAPSHOT_TEXT_LENGTH = 250_000;

function createDefaultInputByMode(value: string): Record<InputMode, string> {
  const defaults = INPUT_MODES.reduce(
    (result, inputMode) => {
      result[inputMode] = value;
      return result;
    },
    {} as Record<InputMode, string>,
  );

  defaults.schemaMock = DEFAULT_SCHEMA_MOCK_INPUT;
  return defaults;
}

function createDefaultPersistedState(): PersistedState {
  return {
    version: 4,
    sharedInput: DEFAULT_YAML_INPUT,
    inputByMode: createDefaultInputByMode(DEFAULT_YAML_INPUT),
    syncInputAcrossModes: true,
    showArrayHints: true,
    historyEnabled: true,
    schemaInput: DEFAULT_SCHEMA_INPUT,
    schemaImportsInput: DEFAULT_SCHEMA_IMPORTS_INPUT,
    output: '',
    outputLanguage: 'yaml',
    convertSourceFormat: null,
    convertTargetFormat: 'json',
    diffOriginal: DEFAULT_PATCH_BASE_INPUT,
    diffModified: DEFAULT_PATCH_TARGET_INPUT,
    jsonPath: '$.features',
    theme: 'vs-dark',
    csvOptions: DEFAULT_CSV_OPTIONS,
    schemaDraft: 'draft-07',
    schemaCustomKeywordsInput: '',
    mockDataCount: DEFAULT_MOCK_DATA_COUNT,
    pipelineStepsInput: DEFAULT_PIPELINE_STEPS_INPUT,
    privacyRulesInput: DEFAULT_PRIVACY_RULES_INPUT,
    privacyPreviewMaskedOnly: true,
    patchBaseInput: DEFAULT_PATCH_BASE_INPUT,
    patchTargetInput: DEFAULT_PATCH_TARGET_INPUT,
    patchOperationsInput: DEFAULT_PATCH_OPERATIONS_INPUT,
    mergeLeftInput: DEFAULT_MERGE_LEFT_INPUT,
    mergeRightInput: DEFAULT_MERGE_RIGHT_INPUT,
    workspaceHistoryByMode: createDefaultWorkspaceHistoryByMode(),
    lastMode: 'format',
  };
}

function createDefaultWorkspaceHistoryByMode(): WorkspaceHistoryByMode {
  return ALL_MODES.reduce(
    (result, mode) => {
      result[mode] = {
        entries: [],
        cursor: -1,
      };
      return result;
    },
    {} as WorkspaceHistoryByMode,
  );
}

function normalizeWorkspaceHistoryByMode(rawHistory: unknown): WorkspaceHistoryByMode {
  const defaults = createDefaultWorkspaceHistoryByMode();

  if (!rawHistory || typeof rawHistory !== 'object') {
    return defaults;
  }

  return ALL_MODES.reduce(
    (result, mode) => {
      const timeline = (rawHistory as Record<string, unknown>)[mode];

      if (!timeline || typeof timeline !== 'object') {
        result[mode] = defaults[mode];
        return result;
      }

      const entries = Array.isArray((timeline as WorkspaceHistoryTimeline).entries)
        ? ((timeline as WorkspaceHistoryTimeline).entries as WorkspaceHistoryEntry[])
            .filter(
              (entry) =>
                entry &&
                typeof entry === 'object' &&
                typeof entry.id === 'string' &&
                typeof entry.label === 'string' &&
                typeof entry.createdAt === 'string' &&
                entry.state &&
                typeof entry.state === 'object',
            )
            .slice(-MAX_WORKSPACE_HISTORY_ENTRIES)
        : [];

      const rawCursor = Number((timeline as WorkspaceHistoryTimeline).cursor);
      const cursor = Number.isInteger(rawCursor)
        ? Math.max(-1, Math.min(rawCursor, entries.length - 1))
        : entries.length > 0
          ? entries.length - 1
          : -1;

      result[mode] = {
        entries,
        cursor,
      };
      return result;
    },
    {} as WorkspaceHistoryByMode,
  );
}

function getTimestampLabelPrefix(value: Date): string {
  return value.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function createWorkspaceHistoryEntry(
  label: string,
  state: WorkspaceSnapshotState,
  now: Date = new Date(),
): WorkspaceHistoryEntry {
  const stamp = now.toISOString();
  return {
    id: `${stamp}-${Math.random().toString(36).slice(2, 8)}`,
    label,
    createdAt: stamp,
    state,
  };
}

function getWorkspaceSnapshotSize(state: WorkspaceSnapshotState): number {
  try {
    return JSON.stringify(state).length;
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

function areWorkspaceSnapshotsEqual(left: WorkspaceSnapshotState, right: WorkspaceSnapshotState): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function isLikelyJsonInput(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.startsWith('{') || trimmed.startsWith('[');
}

function isLikelyStructuredInput(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }

  return (
    trimmed.startsWith('{') ||
    trimmed.startsWith('[') ||
    trimmed.startsWith('---') ||
    /^[\w-]+\s*:/m.test(trimmed)
  );
}

function parseStructuredInput(value: string): unknown {
  return YAML.parse(value);
}

function inferStructuredSourceFormat(value: string): ConvertSourceFormat {
  if (!isLikelyJsonInput(value)) {
    return 'yaml';
  }

  try {
    JSON.parse(value);
    return 'json';
  } catch {
    return 'yaml';
  }
}

function stringifyAsYaml(value: unknown, minify = false): string {
  if (minify) {
    return YAML.stringify(value, {
      collectionStyle: 'flow',
      flowCollectionPadding: false,
      lineWidth: 0,
      minContentWidth: 0,
      simpleKeys: true,
    });
  }

  return YAML.stringify(value);
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isConvertTargetFormat(value: unknown): value is ConvertTargetFormat {
  return value === 'json' || value === 'xml' || value === 'properties' || value === 'typescriptDto' || value === 'javaDto';
}

function isSchemaDraft(value: unknown): value is SchemaDraft {
  return value === 'draft-07' || value === '2019-09' || value === '2020-12';
}

function parseSchemaImportsInput(value: string): unknown {
  if (!value.trim()) {
    return [];
  }

  const parsed = parseStructuredInput(value);
  if (Array.isArray(parsed) || (parsed && typeof parsed === 'object')) {
    return parsed;
  }

  throw new Error('Schema imports must be an array or object map');
}

function countSchemaImports(value: unknown): number {
  if (Array.isArray(value)) {
    return value.length;
  }

  if (value && typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>).length;
  }

  return 0;
}

function normalizeCsvOptions(options: Partial<CsvOptions> | undefined): CsvOptions | null {
  if (!options) {
    return null;
  }

  return {
    delimiter:
      options.delimiter === ',' || options.delimiter === ';' || options.delimiter === '\t'
        ? options.delimiter
        : DEFAULT_CSV_OPTIONS.delimiter,
    hasHeaderRow: typeof options.hasHeaderRow === 'boolean' ? options.hasHeaderRow : DEFAULT_CSV_OPTIONS.hasHeaderRow,
    quoteStrategy:
      options.quoteStrategy === 'auto' || options.quoteStrategy === 'always'
        ? options.quoteStrategy
        : DEFAULT_CSV_OPTIONS.quoteStrategy,
    escapeStrategy:
      options.escapeStrategy === 'double' || options.escapeStrategy === 'backslash'
        ? options.escapeStrategy
        : DEFAULT_CSV_OPTIONS.escapeStrategy,
  };
}

function normalizeMockDataCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_MOCK_DATA_COUNT;
  }

  const integerValue = Math.trunc(value);
  return Math.max(1, Math.min(200, integerValue));
}

function encodeBase64Url(value: string): string {
  const encodedBytes = new TextEncoder().encode(value);
  let binary = '';

  encodedBytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });

  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeBase64Url(value: string): string {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padding = (4 - (normalized.length % 4)) % 4;
  const base64 = `${normalized}${'='.repeat(padding)}`;
  const binary = atob(base64);
  const decodedBytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));

  return new TextDecoder().decode(decodedBytes);
}

function parseSharePayload(encodedValue: string): SharePayload | null {
  try {
    const decodedJson = decodeBase64Url(encodedValue);
    const parsed = JSON.parse(decodedJson) as Partial<SharePayload>;

    if (!parsed || parsed.version !== SHARE_VERSION) {
      return null;
    }

    if (!parsed.mode || !ALL_MODES.includes(parsed.mode)) {
      return null;
    }

    return parsed as SharePayload;
  } catch {
    return null;
  }
}

export function getSharedModeFromSearch(search: string): Mode | null {
  const searchParams = new URLSearchParams(search);
  const encodedSharePayload = searchParams.get(SHARE_QUERY_PARAM);

  if (!encodedSharePayload) {
    return null;
  }

  const payload = parseSharePayload(encodedSharePayload);
  return payload?.mode ?? null;
}

function loadPersistedState(): PersistedState {
  const defaults = createDefaultPersistedState();

  if (typeof window === 'undefined') {
    return defaults;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return defaults;
    }

    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const inputByMode = {
      ...defaults.inputByMode,
      ...(parsed.inputByMode ?? {}),
    };
    if (!inputByMode.schemaMock.trim() || inputByMode.schemaMock === DEFAULT_YAML_INPUT) {
      inputByMode.schemaMock = DEFAULT_SCHEMA_MOCK_INPUT;
    }
    const csvOptions = {
      ...defaults.csvOptions,
      ...(parsed.csvOptions ?? {}),
    };

    const lastMode = parsed.lastMode && ALL_MODES.includes(parsed.lastMode) ? parsed.lastMode : 'format';
    const convertTargetFormat =
      parsed.convertTargetFormat &&
      ['json', 'xml', 'properties', 'typescriptDto', 'javaDto'].includes(parsed.convertTargetFormat)
        ? (parsed.convertTargetFormat as ConvertTargetFormat)
        : defaults.convertTargetFormat;
    const historyEnabled =
      typeof parsed.historyEnabled === 'boolean' ? parsed.historyEnabled : defaults.historyEnabled;
    const workspaceHistoryByMode = normalizeWorkspaceHistoryByMode(parsed.workspaceHistoryByMode);
    const mockDataCount = normalizeMockDataCount(parsed.mockDataCount);

    return {
      ...defaults,
      ...parsed,
      inputByMode,
      csvOptions,
      convertTargetFormat,
      mockDataCount,
      version: 4,
      historyEnabled,
      workspaceHistoryByMode,
      lastMode,
    };
  } catch {
    return defaults;
  }
}

export function getPersistedLastMode(): Mode | null {
  const persisted = loadPersistedState();
  return persisted.lastMode ?? null;
}

export function useJsonToolState(mode: Mode) {
  const initialState = useMemo(() => loadPersistedState(), []);

  const [sharedInput, setSharedInput] = useState<string>(initialState.sharedInput);
  const [inputByMode, setInputByMode] = useState<Record<InputMode, string>>(initialState.inputByMode);
  const [syncInputAcrossModes, setSyncInputAcrossModesState] = useState<boolean>(initialState.syncInputAcrossModes);
  const [showArrayHints, setShowArrayHints] = useState<boolean>(initialState.showArrayHints);
  const [schemaInput, setSchemaInput] = useState<string>(initialState.schemaInput);
  const [schemaImportsInput, setSchemaImportsInput] = useState<string>(initialState.schemaImportsInput);
  const [output, setOutput] = useState<string>(initialState.output);
  const [outputLanguage, setOutputLanguage] = useState<OutputLanguage>(initialState.outputLanguage);
  const [convertSourceFormat, setConvertSourceFormat] = useState<ConvertSourceFormat>(initialState.convertSourceFormat);
  const [convertTargetFormat, setConvertTargetFormat] = useState<ConvertTargetFormat>(initialState.convertTargetFormat);
  const [diffOriginal, setDiffOriginal] = useState<string>(initialState.diffOriginal);
  const [diffModified, setDiffModified] = useState<string>(initialState.diffModified);
  const [diffReport, setDiffReport] = useState<JsonDiffReport | null>(null);
  const [diffParseError, setDiffParseError] = useState<string | null>(null);
  const [jsonPath, setJsonPath] = useState<string>(initialState.jsonPath);
  const [theme, setTheme] = useState<ThemeMode>(initialState.theme);
  const [errorStatus, setErrorStatus] = useState<ErrorStatus>(null);
  const [csvOptions, setCsvOptions] = useState<CsvOptions>(initialState.csvOptions);
  const [schemaDraft, setSchemaDraft] = useState<SchemaDraft>(initialState.schemaDraft);
  const [schemaCustomKeywordsInput, setSchemaCustomKeywordsInput] = useState<string>(initialState.schemaCustomKeywordsInput);
  const [mockDataCount, setMockDataCountState] = useState<number>(normalizeMockDataCount(initialState.mockDataCount));
  const [pipelineStepsInput, setPipelineStepsInput] = useState<string>(initialState.pipelineStepsInput);
  const [privacyRulesInput, setPrivacyRulesInput] = useState<string>(initialState.privacyRulesInput);
  const [privacyPreviewMaskedOnly, setPrivacyPreviewMaskedOnly] = useState<boolean>(initialState.privacyPreviewMaskedOnly);
  const [schemaValidationIssues, setSchemaValidationIssues] = useState<SchemaValidationIssue[]>([]);

  const [patchBaseInput, setPatchBaseInput] = useState<string>(initialState.patchBaseInput);
  const [patchTargetInput, setPatchTargetInput] = useState<string>(initialState.patchTargetInput);
  const [patchOperationsInput, setPatchOperationsInput] = useState<string>(initialState.patchOperationsInput);
  const [mergeLeftInput, setMergeLeftInput] = useState<string>(initialState.mergeLeftInput);
  const [mergeRightInput, setMergeRightInput] = useState<string>(initialState.mergeRightInput);
  const [historyEnabled, setHistoryEnabled] = useState<boolean>(initialState.historyEnabled);
  const [workspaceHistoryByMode, setWorkspaceHistoryByMode] = useState<WorkspaceHistoryByMode>(
    initialState.workspaceHistoryByMode,
  );

  const inputEditorRef = useRef<any>(null);
  const outputEditorRef = useRef<any>(null);
  const schemaEditorRef = useRef<any>(null);
  const schemaImportsEditorRef = useRef<any>(null);
  const pipelineStepsEditorRef = useRef<any>(null);
  const privacyRulesEditorRef = useRef<any>(null);
  const appliedShareTokenRef = useRef<string | null>(null);
  const workspaceHistoryRestoreRef = useRef<boolean>(false);
  const inputMode: InputMode = mode === 'diff' || mode === 'patch' || mode === 'merge' ? 'format' : mode;
  const isInputSyncedForMode = syncInputAcrossModes && mode !== 'schemaMock';
  const input = isInputSyncedForMode ? sharedInput : inputByMode[inputMode];
  const csvInputLooksLikeJson = mode === 'convertCsv' && isLikelyStructuredInput(input);
  const autoProcessInputSize =
    mode === 'schemaValidate'
      ? input.length + schemaInput.length + schemaImportsInput.length
      : mode === 'pipeline'
        ? input.length + pipelineStepsInput.length
        : mode === 'privacy'
          ? input.length + privacyRulesInput.length
          : input.length;
  const autoProcessDebounceMs =
    autoProcessInputSize > LARGE_INPUT_SIZE_THRESHOLD ? LARGE_AUTO_PROCESS_DEBOUNCE_MS : BASE_AUTO_PROCESS_DEBOUNCE_MS;
  const diffInputSize = diffOriginal.length + diffModified.length;
  const diffDebounceMs = diffInputSize > LARGE_DIFF_SIZE_THRESHOLD ? LARGE_DIFF_DEBOUNCE_MS : BASE_DIFF_DEBOUNCE_MS;
  const diffMaxDetails =
    diffInputSize > LARGE_DIFF_SIZE_THRESHOLD ? MAX_DIFF_DETAILS_FOR_LARGE_INPUT : MAX_DIFF_DETAILS_DEFAULT;

  const setInput = useCallback(
    (value: string) => {
      if (isInputSyncedForMode) {
        setSharedInput(value);
      } else {
        setInputByMode((previous) => ({
          ...previous,
          [inputMode]: value,
        }));
      }
    },
    [inputMode, isInputSyncedForMode],
  );

  const setSyncInputAcrossModes = useCallback(
    (nextValue: boolean) => {
      if (nextValue) {
        if (inputMode !== 'schemaMock') {
          setSharedInput(inputByMode[inputMode]);
        }
      } else {
        setInputByMode((previous) => ({
          ...previous,
          [inputMode]: inputMode === 'schemaMock' ? previous[inputMode] : sharedInput,
        }));
      }
      setSyncInputAcrossModesState(nextValue);
    },
    [inputByMode, inputMode, sharedInput],
  );

  const setMockDataCount = useCallback((value: number) => {
    setMockDataCountState(normalizeMockDataCount(value));
  }, []);

  const createWorkspaceSnapshotForMode = useCallback(
    (targetMode: Mode): WorkspaceSnapshotState => {
      const targetInputMode: InputMode =
        targetMode === 'diff' || targetMode === 'patch' || targetMode === 'merge' ? 'format' : targetMode;
      const isTargetInputSynced = syncInputAcrossModes && targetMode !== 'schemaMock';
      const targetInput = isTargetInputSynced ? sharedInput : inputByMode[targetInputMode];
      const baseSnapshot: WorkspaceSnapshotState = {
        syncInputAcrossModes,
        output,
        outputLanguage,
      };

      if (targetMode === 'diff') {
        return {
          ...baseSnapshot,
          diffOriginal,
          diffModified,
        };
      }

      if (targetMode === 'patch') {
        return {
          ...baseSnapshot,
          patchBaseInput,
          patchTargetInput,
          patchOperationsInput,
        };
      }

      if (targetMode === 'merge') {
        return {
          ...baseSnapshot,
          mergeLeftInput,
          mergeRightInput,
        };
      }

      const inputSnapshot: WorkspaceSnapshotState = {
        ...baseSnapshot,
        input: targetInput,
      };

      if (targetMode === 'query') {
        inputSnapshot.jsonPath = jsonPath;
      }

      if (targetMode === 'convert') {
        inputSnapshot.convertTargetFormat = convertTargetFormat;
      }

      if (targetMode === 'schemaMock') {
        inputSnapshot.mockDataCount = mockDataCount;
      }

      if (targetMode === 'convertCsv') {
        inputSnapshot.csvOptions = csvOptions;
      }

      if (targetMode === 'schemaValidate') {
        inputSnapshot.schemaInput = schemaInput;
        inputSnapshot.schemaImportsInput = schemaImportsInput;
        inputSnapshot.schemaDraft = schemaDraft;
        inputSnapshot.schemaCustomKeywordsInput = schemaCustomKeywordsInput;
      }

      if (targetMode === 'pipeline') {
        inputSnapshot.pipelineStepsInput = pipelineStepsInput;
      }

      if (targetMode === 'privacy') {
        inputSnapshot.privacyRulesInput = privacyRulesInput;
        inputSnapshot.privacyPreviewMaskedOnly = privacyPreviewMaskedOnly;
      }

      return inputSnapshot;
    },
    [
      convertTargetFormat,
      csvOptions,
      diffModified,
      diffOriginal,
      inputByMode,
      jsonPath,
      mergeLeftInput,
      mergeRightInput,
      output,
      outputLanguage,
      patchBaseInput,
      patchOperationsInput,
      patchTargetInput,
      pipelineStepsInput,
      privacyPreviewMaskedOnly,
      privacyRulesInput,
      mockDataCount,
      schemaCustomKeywordsInput,
      schemaDraft,
      schemaImportsInput,
      schemaInput,
      sharedInput,
      syncInputAcrossModes,
    ],
  );

  const applyWorkspaceSnapshotForMode = useCallback(
    (targetMode: Mode, snapshot: WorkspaceSnapshotState) => {
      workspaceHistoryRestoreRef.current = true;

      const nextSyncInputAcrossModes = snapshot.syncInputAcrossModes;
      const restoreOutputLanguage = snapshot.outputLanguage ?? 'yaml';

      setSyncInputAcrossModesState(nextSyncInputAcrossModes);
      setOutput(snapshot.output ?? '');
      setOutputLanguage(restoreOutputLanguage);
      setSchemaValidationIssues([]);
      setDiffParseError(null);

      if (targetMode === 'diff') {
        setDiffOriginal(snapshot.diffOriginal ?? '');
        setDiffModified(snapshot.diffModified ?? '');
      } else if (targetMode === 'patch') {
        setPatchBaseInput(snapshot.patchBaseInput ?? '');
        setPatchTargetInput(snapshot.patchTargetInput ?? '');
        setPatchOperationsInput(snapshot.patchOperationsInput ?? '');
      } else if (targetMode === 'merge') {
        setMergeLeftInput(snapshot.mergeLeftInput ?? '');
        setMergeRightInput(snapshot.mergeRightInput ?? '');
      } else {
        const targetInputMode = targetMode as InputMode;

        if (typeof snapshot.input === 'string') {
          setInputByMode((previous) => ({
            ...previous,
            [targetInputMode]: snapshot.input ?? '',
          }));

          if (nextSyncInputAcrossModes && targetMode !== 'schemaMock') {
            setSharedInput(snapshot.input);
          }
        }

        if (targetMode === 'query' && typeof snapshot.jsonPath === 'string') {
          setJsonPath(snapshot.jsonPath);
        }

        if (targetMode === 'convert' && isConvertTargetFormat(snapshot.convertTargetFormat)) {
          setConvertTargetFormat(snapshot.convertTargetFormat);
        }

        if (targetMode === 'schemaMock') {
          setMockDataCountState(normalizeMockDataCount(snapshot.mockDataCount));
        }

        if (targetMode === 'convertCsv' && snapshot.csvOptions) {
          const normalizedCsvOptions = normalizeCsvOptions(snapshot.csvOptions);
          if (normalizedCsvOptions) {
            setCsvOptions(normalizedCsvOptions);
          }
        }

        if (targetMode === 'schemaValidate') {
          if (typeof snapshot.schemaInput === 'string') {
            setSchemaInput(snapshot.schemaInput);
          }

          if (typeof snapshot.schemaImportsInput === 'string') {
            setSchemaImportsInput(snapshot.schemaImportsInput);
          }

          if (isSchemaDraft(snapshot.schemaDraft)) {
            setSchemaDraft(snapshot.schemaDraft);
          }

          if (typeof snapshot.schemaCustomKeywordsInput === 'string') {
            setSchemaCustomKeywordsInput(snapshot.schemaCustomKeywordsInput);
          }
        }

        if (targetMode === 'pipeline' && typeof snapshot.pipelineStepsInput === 'string') {
          setPipelineStepsInput(snapshot.pipelineStepsInput);
        }

        if (targetMode === 'privacy') {
          if (typeof snapshot.privacyRulesInput === 'string') {
            setPrivacyRulesInput(snapshot.privacyRulesInput);
          }

          if (typeof snapshot.privacyPreviewMaskedOnly === 'boolean') {
            setPrivacyPreviewMaskedOnly(snapshot.privacyPreviewMaskedOnly);
          }
        }
      }

      window.setTimeout(() => {
        workspaceHistoryRestoreRef.current = false;
      }, 0);
    },
    [],
  );

  const activeWorkspaceHistory = workspaceHistoryByMode[mode];
  const activeWorkspaceHistoryEntries = activeWorkspaceHistory?.entries ?? [];
  const activeWorkspaceHistoryCursor = activeWorkspaceHistory?.cursor ?? -1;
  const activeWorkspaceSnapshotId =
    activeWorkspaceHistoryCursor >= 0 && activeWorkspaceHistoryEntries[activeWorkspaceHistoryCursor]
      ? activeWorkspaceHistoryEntries[activeWorkspaceHistoryCursor].id
      : null;
  const canUndoWorkspaceHistory = historyEnabled && activeWorkspaceHistoryCursor > 0;
  const canRedoWorkspaceHistory =
    historyEnabled &&
    activeWorkspaceHistoryCursor >= 0 &&
    activeWorkspaceHistoryCursor < activeWorkspaceHistoryEntries.length - 1;
  const workspaceHistorySnapshots = activeWorkspaceHistoryEntries.map((entry) => ({
    id: entry.id,
    label: entry.label,
    createdAt: entry.createdAt,
  }));

  const saveWorkspaceSnapshot = useCallback(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const snapshot = createWorkspaceSnapshotForMode(mode);
    const snapshotSize = getWorkspaceSnapshotSize(snapshot);

    if (snapshotSize > MAX_WORKSPACE_SNAPSHOT_TEXT_LENGTH) {
      setErrorStatus({
        message: 'Snapshot too large. Please reduce input size before saving.',
        isError: true,
      });
      return;
    }

    const defaultSnapshotName = `Snapshot ${getTimestampLabelPrefix(new Date())}`;
    const rawName = window.prompt('Snapshot name', defaultSnapshotName);

    if (rawName === null) {
      return;
    }

    const snapshotName = rawName.trim() || defaultSnapshotName;

    setWorkspaceHistoryByMode((previous) => {
      const currentTimeline = previous[mode] ?? { entries: [], cursor: -1 };
      const entriesBeforeCursor =
        currentTimeline.cursor >= 0 ? currentTimeline.entries.slice(0, currentTimeline.cursor + 1) : currentTimeline.entries;
      const currentEntry =
        currentTimeline.cursor >= 0 && entriesBeforeCursor[currentTimeline.cursor]
          ? entriesBeforeCursor[currentTimeline.cursor]
          : null;

      if (currentEntry && areWorkspaceSnapshotsEqual(currentEntry.state, snapshot) && currentEntry.label === snapshotName) {
        return previous;
      }

      let nextEntries = entriesBeforeCursor;

      if (currentEntry && areWorkspaceSnapshotsEqual(currentEntry.state, snapshot)) {
        nextEntries = entriesBeforeCursor.map((entry, index) =>
          index === currentTimeline.cursor
            ? {
                ...entry,
                label: snapshotName,
              }
            : entry,
        );
      } else {
        nextEntries = [...entriesBeforeCursor, createWorkspaceHistoryEntry(snapshotName, snapshot)];
      }

      if (nextEntries.length > MAX_WORKSPACE_HISTORY_ENTRIES) {
        nextEntries = nextEntries.slice(nextEntries.length - MAX_WORKSPACE_HISTORY_ENTRIES);
      }

      return {
        ...previous,
        [mode]: {
          entries: nextEntries,
          cursor: nextEntries.length > 0 ? nextEntries.length - 1 : -1,
        },
      };
    });

    setErrorStatus({ message: `Saved snapshot "${snapshotName}"`, isError: false });
  }, [createWorkspaceSnapshotForMode, mode]);

  const restoreWorkspaceSnapshotById = useCallback(
    (snapshotId: string) => {
      if (!snapshotId) {
        return;
      }

      const activeTimeline = workspaceHistoryByMode[mode];
      const entryIndex = activeTimeline?.entries.findIndex((entry) => entry.id === snapshotId) ?? -1;
      if (entryIndex < 0 || !activeTimeline?.entries[entryIndex]) {
        return;
      }

      const entry = activeTimeline.entries[entryIndex];
      applyWorkspaceSnapshotForMode(mode, entry.state);

      setWorkspaceHistoryByMode((previous) => ({
        ...previous,
        [mode]: {
          ...previous[mode],
          cursor: entryIndex,
        },
      }));
      setErrorStatus({ message: `Restored snapshot "${entry.label}"`, isError: false });
    },
    [applyWorkspaceSnapshotForMode, mode, workspaceHistoryByMode],
  );

  const undoWorkspaceHistory = useCallback(() => {
    const activeTimeline = workspaceHistoryByMode[mode];
    if (!historyEnabled || !activeTimeline || activeTimeline.cursor <= 0) {
      return;
    }

    const nextCursor = activeTimeline.cursor - 1;
    const entry = activeTimeline.entries[nextCursor];
    if (!entry) {
      return;
    }

    applyWorkspaceSnapshotForMode(mode, entry.state);
    setWorkspaceHistoryByMode((previous) => ({
      ...previous,
      [mode]: {
        ...previous[mode],
        cursor: nextCursor,
      },
    }));
    setErrorStatus({ message: `Undo to "${entry.label}"`, isError: false });
  }, [applyWorkspaceSnapshotForMode, historyEnabled, mode, workspaceHistoryByMode]);

  const redoWorkspaceHistory = useCallback(() => {
    const activeTimeline = workspaceHistoryByMode[mode];
    if (!historyEnabled || !activeTimeline || activeTimeline.cursor >= activeTimeline.entries.length - 1) {
      return;
    }

    const nextCursor = activeTimeline.cursor + 1;
    const entry = activeTimeline.entries[nextCursor];
    if (!entry) {
      return;
    }

    applyWorkspaceSnapshotForMode(mode, entry.state);
    setWorkspaceHistoryByMode((previous) => ({
      ...previous,
      [mode]: {
        ...previous[mode],
        cursor: nextCursor,
      },
    }));
    setErrorStatus({ message: `Redo to "${entry.label}"`, isError: false });
  }, [applyWorkspaceSnapshotForMode, historyEnabled, mode, workspaceHistoryByMode]);

  useEffect(() => {
    if (!historyEnabled) {
      return;
    }

    const snapshot = createWorkspaceSnapshotForMode(mode);
    if (getWorkspaceSnapshotSize(snapshot) > MAX_WORKSPACE_SNAPSHOT_TEXT_LENGTH) {
      return;
    }

    setWorkspaceHistoryByMode((previous) => {
      const activeTimeline = previous[mode] ?? { entries: [], cursor: -1 };
      if (activeTimeline.entries.length > 0) {
        return previous;
      }

      const initialEntry = createWorkspaceHistoryEntry('Initial State', snapshot);
      return {
        ...previous,
        [mode]: {
          entries: [initialEntry],
          cursor: 0,
        },
      };
    });
  }, [createWorkspaceSnapshotForMode, historyEnabled, mode]);

  useEffect(() => {
    if (!historyEnabled || workspaceHistoryRestoreRef.current) {
      return;
    }

    const snapshot = createWorkspaceSnapshotForMode(mode);
    if (getWorkspaceSnapshotSize(snapshot) > MAX_WORKSPACE_SNAPSHOT_TEXT_LENGTH) {
      return;
    }

    const historyTimer = window.setTimeout(() => {
      const autoLabel = `Auto ${getTimestampLabelPrefix(new Date())}`;

      setWorkspaceHistoryByMode((previous) => {
        const activeTimeline = previous[mode] ?? { entries: [], cursor: -1 };
        const entriesBeforeCursor =
          activeTimeline.cursor >= 0 ? activeTimeline.entries.slice(0, activeTimeline.cursor + 1) : activeTimeline.entries;
        const currentEntry =
          activeTimeline.cursor >= 0 && entriesBeforeCursor[activeTimeline.cursor]
            ? entriesBeforeCursor[activeTimeline.cursor]
            : null;

        if (currentEntry && areWorkspaceSnapshotsEqual(currentEntry.state, snapshot)) {
          return previous;
        }

        let nextEntries = [...entriesBeforeCursor, createWorkspaceHistoryEntry(autoLabel, snapshot)];
        if (nextEntries.length > MAX_WORKSPACE_HISTORY_ENTRIES) {
          nextEntries = nextEntries.slice(nextEntries.length - MAX_WORKSPACE_HISTORY_ENTRIES);
        }

        return {
          ...previous,
          [mode]: {
            entries: nextEntries,
            cursor: nextEntries.length > 0 ? nextEntries.length - 1 : -1,
          },
        };
      });
    }, WORKSPACE_HISTORY_DEBOUNCE_MS);

    return () => window.clearTimeout(historyTimer);
  }, [createWorkspaceSnapshotForMode, historyEnabled, mode]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const url = new URL(window.location.href);
    const encodedSharePayload = url.searchParams.get(SHARE_QUERY_PARAM);

    if (!encodedSharePayload) {
      appliedShareTokenRef.current = null;
      return;
    }

    const currentShareToken = `${mode}:${encodedSharePayload}`;
    if (appliedShareTokenRef.current === currentShareToken) {
      return;
    }

    const payload = parseSharePayload(encodedSharePayload);
    if (!payload) {
      appliedShareTokenRef.current = currentShareToken;
      setErrorStatus({ message: 'Invalid share link payload', isError: true });
      return;
    }

    if (payload.mode !== mode) {
      return;
    }

    if (mode === 'diff') {
      setDiffOriginal(payload.diffOriginal ?? '');
      setDiffModified(payload.diffModified ?? '');
    } else if (mode === 'patch') {
      setPatchBaseInput(payload.patchBaseInput ?? '');
      setPatchTargetInput(payload.patchTargetInput ?? '');
      setPatchOperationsInput(payload.patchOperationsInput ?? '');
    } else if (mode === 'merge') {
      setMergeLeftInput(payload.mergeLeftInput ?? '');
      setMergeRightInput(payload.mergeRightInput ?? '');
    } else {
      const sharedValue = payload.input ?? '';
      const currentInputMode = mode as InputMode;

      if (mode !== 'schemaMock') {
        setSharedInput(sharedValue);
      }
      setInputByMode((previous) => ({
        ...previous,
        [currentInputMode]: sharedValue,
      }));

      if (mode === 'query') {
        setJsonPath(payload.jsonPath ?? '$');
      }

      if (mode === 'convert' && isConvertTargetFormat(payload.convertTargetFormat)) {
        setConvertTargetFormat(payload.convertTargetFormat);
      }

      if (mode === 'schemaMock') {
        setMockDataCountState(normalizeMockDataCount(payload.mockDataCount));
      }

      if (mode === 'convertCsv') {
        const nextCsvOptions = normalizeCsvOptions(payload.csvOptions);
        if (nextCsvOptions) {
          setCsvOptions(nextCsvOptions);
        }
      }

      if (mode === 'schemaValidate') {
        setSchemaInput(payload.schemaInput ?? '');
        setSchemaImportsInput(payload.schemaImportsInput ?? DEFAULT_SCHEMA_IMPORTS_INPUT);
        setSchemaCustomKeywordsInput(payload.schemaCustomKeywordsInput ?? '');
        if (isSchemaDraft(payload.schemaDraft)) {
          setSchemaDraft(payload.schemaDraft);
        }
      }

      if (mode === 'pipeline') {
        setPipelineStepsInput(payload.pipelineStepsInput ?? DEFAULT_PIPELINE_STEPS_INPUT);
      }

      if (mode === 'privacy') {
        setPrivacyRulesInput(payload.privacyRulesInput ?? DEFAULT_PRIVACY_RULES_INPUT);
        setPrivacyPreviewMaskedOnly(payload.privacyPreviewMaskedOnly ?? true);
      }
    }

    setErrorStatus({ message: 'Loaded shared link data', isError: false });
    appliedShareTokenRef.current = currentShareToken;
  }, [mode]);

  const processJson = useCallback(
    (action: ProcessAction = 'format', customInput = input) => {
      setErrorStatus(null);

      if (mode !== 'schemaValidate') {
        setSchemaValidationIssues([]);
      }

      if (!customInput.trim()) {
        setOutput('');
        return;
      }

      try {
        if (mode === 'convert') {
          const parsed = parseStructuredInput(customInput);
          const sourceFormat = inferStructuredSourceFormat(customInput);
          setConvertSourceFormat(sourceFormat);
          const sourceLabel = sourceFormat.toUpperCase();
          let targetLabel = '';
          let minifyApplied = false;

          if (convertTargetFormat === 'json') {
            targetLabel = 'JSON';
            setOutputLanguage('json');
            minifyApplied = action === 'minify';
            setOutput(JSON.stringify(parsed, null, minifyApplied ? 0 : 2));
          } else if (convertTargetFormat === 'xml') {
            targetLabel = 'XML';
            setOutputLanguage('xml');
            minifyApplied = action === 'minify';
            setOutput(
              convertJsonToXml(parsed, {
                pretty: action !== 'minify',
                rootName: 'root',
              }),
            );
          } else if (convertTargetFormat === 'typescriptDto') {
            targetLabel = 'TypeScript DTO';
            setOutputLanguage('typescript');
            setOutput(convertJsonToTypeScriptDto(parsed, 'RootDto'));
          } else if (convertTargetFormat === 'javaDto') {
            targetLabel = 'Java DTO';
            setOutputLanguage('java');
            setOutput(convertJsonToJavaDto(parsed, 'RootDto'));
          } else {
            targetLabel = 'Properties';
            setOutputLanguage('plaintext');
            setOutput(convertJsonToProperties(parsed));
          }

          if (action === 'validate') {
            setErrorStatus({ message: `Valid ${sourceLabel} (Converted to ${targetLabel})`, isError: false });
          } else if (action === 'minify' && minifyApplied) {
            setErrorStatus({ message: `Converted ${sourceLabel} to ${targetLabel} (Minified)`, isError: false });
          } else {
            setErrorStatus({ message: `Converted ${sourceLabel} to ${targetLabel}`, isError: false });
          }
          return;
        }

        if (mode === 'query') {
          setConvertSourceFormat(null);
          setOutputLanguage('yaml');
          const parsed = parseStructuredInput(customInput);

          try {
            const result = JSONPath({ path: jsonPath, json: parsed as any }) as unknown[];
            setOutput(stringifyAsYaml(result));
            setErrorStatus({ message: `Query matched ${result?.length || 0} items`, isError: false });
          } catch (error: any) {
            setErrorStatus({ message: `Invalid JSONPath: ${error.message}`, isError: true });
          }

          return;
        }

        if (mode === 'schemaGenerate') {
          setConvertSourceFormat(null);
          setOutputLanguage('yaml');
          const parsed = parseStructuredInput(customInput);
          const schema = generateJsonSchemaFromSample(parsed);
          setOutput(stringifyAsYaml(schema));
          setErrorStatus({ message: 'Generated schema', isError: false });
          return;
        }

        if (mode === 'schemaMock') {
          setConvertSourceFormat(null);
          setOutputLanguage('yaml');
          const schema = parseStructuredInput(customInput);
          const mockData = generateMockDataFromSchema(schema, {
            count: mockDataCount,
          });
          setOutput(stringifyAsYaml(mockData));
          setErrorStatus({
            message: `Generated mock data (${mockDataCount} row${mockDataCount > 1 ? 's' : ''})`,
            isError: false,
          });
          return;
        }

        if (mode === 'schemaValidate') {
          setConvertSourceFormat(null);
          setOutputLanguage('yaml');

          const data = parseStructuredInput(customInput);
          const schema = parseStructuredInput(schemaInput);
          if (!isObjectRecord(schema)) {
            throw new Error('Schema must be an object');
          }
          const importedSchemas = parseSchemaImportsInput(schemaImportsInput);
          const importedSchemaCount = countSchemaImports(importedSchemas);
          const customKeywords = schemaCustomKeywordsInput
            .split(',')
            .map((keyword) => keyword.trim())
            .filter(Boolean);

          const result = validateJsonBySchema(data, schema, {
            draft: schemaDraft,
            customKeywords,
            importedSchemas,
          });

          const normalizedErrors = result.errors.map((error) => ({
            path: error.instancePath || '/',
            message: error.message ?? 'Validation error',
            keyword: error.keyword,
          }));

          setSchemaValidationIssues(normalizedErrors);
          setOutput(
            stringifyAsYaml({
              valid: result.valid,
              draft: schemaDraft,
              customKeywords,
              importedSchemaCount,
              errorCount: normalizedErrors.length,
              errors: normalizedErrors,
            }),
          );

          if (result.valid) {
            setErrorStatus({ message: `Input is valid for schema (${schemaDraft})`, isError: false });
          } else {
            const firstPath = normalizedErrors[0]?.path ?? '/';
            setErrorStatus({
              message: `Input is invalid (${normalizedErrors.length} errors, first path: ${firstPath})`,
              isError: true,
            });
          }

          return;
        }

        if (mode === 'pipeline') {
          setConvertSourceFormat(null);
          const parsed = parseStructuredInput(customInput);
          const parsedSteps = pipelineStepsInput.trim() ? parseStructuredInput(pipelineStepsInput) : [];

          if (!Array.isArray(parsedSteps)) {
            throw new Error('Pipeline steps must be an array');
          }

          const pipelineResult = runJsonTransformPipeline(parsed, parsedSteps);
          setOutputLanguage(pipelineResult.outputLanguage);
          setOutput(pipelineResult.output);
          setErrorStatus({
            message: `Pipeline completed (${parsedSteps.length} steps)`,
            isError: false,
          });
          return;
        }

        if (mode === 'privacy') {
          setConvertSourceFormat(null);
          setOutputLanguage('yaml');
          const parsed = parseStructuredInput(customInput);
          const rules = privacyRulesInput.trim() ? parseStructuredInput(privacyRulesInput) : {};
          const maskedResult = maskJsonSensitiveData(parsed, rules);

          if (privacyPreviewMaskedOnly) {
            setOutput(stringifyAsYaml(maskedResult.masked));
          } else {
            setOutput(
              stringifyAsYaml({
                masked: maskedResult.masked,
                original: parsed,
                summary: {
                  maskedCount: maskedResult.maskedCount,
                  pathPatternMatches: maskedResult.pathPatternMatchCount,
                },
              }),
            );
          }

          setErrorStatus({
            message: `Masked ${maskedResult.maskedCount} fields (${maskedResult.pathPatternMatchCount} path matches)`,
            isError: false,
          });
          return;
        }

        if (mode === 'convertCsv') {
          setConvertSourceFormat(null);
          const customInputLooksLikeStructured = isLikelyStructuredInput(customInput);

          if (customInputLooksLikeStructured) {
            const parsed = parseStructuredInput(customInput);
            const csv = convertJsonToCsv(parsed, csvOptions);
            setOutput(csv);
            setOutputLanguage('plaintext');
            setErrorStatus({
              message: action === 'validate' ? 'Valid structured data (Converted to CSV)' : 'Converted structured data to CSV',
              isError: false,
            });
          } else {
            const json = convertCsvToJson(customInput, csvOptions);
            setOutputLanguage('yaml');

            setOutput(stringifyAsYaml(json, action === 'minify'));

            setErrorStatus({ message: 'Converted CSV to YAML', isError: false });
          }

          return;
        }

        if (mode === 'escape') {
          setConvertSourceFormat(null);
          const result = escapeOrUnescapeJsonString(customInput);
          setOutput(result.output);
          setOutputLanguage(result.outputLanguage);
          setErrorStatus({ message: result.message, isError: false });
          return;
        }

        if (mode === 'tree') {
          setConvertSourceFormat(null);
          setOutputLanguage('yaml');
          const parsed = parseStructuredInput(customInput);
          const prettyYaml = stringifyAsYaml(parsed);

          if (action === 'format') {
            setInput(prettyYaml);
            setOutput(prettyYaml);
            setErrorStatus({ message: 'Formatted structured input', isError: false });
            return;
          }

          setOutput(prettyYaml);
          setErrorStatus({ message: 'Valid structured input', isError: false });
          return;
        }

        if (mode === 'patch' || mode === 'diff' || mode === 'merge') {
          return;
        }

        setConvertSourceFormat(null);
        setOutputLanguage('yaml');

        const parsed = parseStructuredInput(customInput);

        if (action === 'minify') {
          setOutput(stringifyAsYaml(parsed, true));
          setErrorStatus({ message: 'Valid YAML (Minified)', isError: false });
          return;
        }

        if (action === 'validate') {
          setErrorStatus({ message: 'Valid YAML', isError: false });
          setOutput(stringifyAsYaml(parsed));
          return;
        }

        setOutput(stringifyAsYaml(parsed));
        setErrorStatus({ message: 'Valid YAML (Formatted)', isError: false });
      } catch (error: any) {
        if (mode === 'schemaValidate') {
          setSchemaValidationIssues([]);
        }
        setErrorStatus({ message: `Parse Error: ${error.message}`, isError: true });
      }
    },
    [
      convertTargetFormat,
      csvOptions,
      input,
      jsonPath,
      mockDataCount,
      mode,
      pipelineStepsInput,
      privacyPreviewMaskedOnly,
      privacyRulesInput,
      schemaCustomKeywordsInput,
      schemaDraft,
      schemaImportsInput,
      schemaInput,
      setInput,
    ],
  );

  const handleGeneratePatch = useCallback(() => {
    try {
      const original = parseStructuredInput(patchBaseInput);
      const modified = parseStructuredInput(patchTargetInput);
      const operations = generateJsonPatchOperations(original, modified);

      setPatchOperationsInput(stringifyAsYaml(operations));
      setOutput(stringifyAsYaml(operations));
      setOutputLanguage('yaml');
      setErrorStatus({ message: `Generated ${operations.length} patch operations`, isError: false });
    } catch (error: any) {
      setErrorStatus({ message: `Patch generate error: ${error.message}`, isError: true });
    }
  }, [patchBaseInput, patchTargetInput]);

  const handleApplyPatch = useCallback(() => {
    try {
      const original = parseStructuredInput(patchBaseInput);
      const operations = parseStructuredInput(patchOperationsInput);

      if (!Array.isArray(operations)) {
        throw new Error('Patch operations must be an array');
      }

      const patched = applyJsonPatchOperations(original, operations as any[]);
      setOutput(stringifyAsYaml(patched));
      setOutputLanguage('yaml');
      setErrorStatus({ message: `Applied ${operations.length} patch operations`, isError: false });
    } catch (error: any) {
      setErrorStatus({ message: `Patch apply error: ${error.message}`, isError: true });
    }
  }, [patchBaseInput, patchOperationsInput]);

  const handleMergeJson = useCallback(() => {
    try {
      const left = parseStructuredInput(mergeLeftInput);
      const right = parseStructuredInput(mergeRightInput);
      const merged = mergeJsonStructures(left, right);

      setOutput(stringifyAsYaml(merged.merged));
      setOutputLanguage('yaml');
      setErrorStatus({
        message:
          `Merged successfully | ops: ${merged.stats.operationCount}` +
          ` | +keys: ${merged.stats.addedKeys}` +
          ` | overwrite: ${merged.stats.overwrittenValues}` +
          ` | +array: ${merged.stats.appendedArrayItems}` +
          ` | type-conflict: ${merged.stats.typeConflicts}`,
        isError: false,
      });
    } catch (error: any) {
      setErrorStatus({ message: `Merge error: ${error.message}`, isError: true });
    }
  }, [mergeLeftInput, mergeRightInput]);

  const handleFormatMerge = useCallback(() => {
    try {
      const formattedLeft = stringifyAsYaml(parseStructuredInput(mergeLeftInput));
      const formattedRight = stringifyAsYaml(parseStructuredInput(mergeRightInput));
      setMergeLeftInput(formattedLeft);
      setMergeRightInput(formattedRight);
      setErrorStatus({ message: 'Formatted merge inputs', isError: false });
    } catch (error: any) {
      setErrorStatus({ message: `Merge format error: ${error.message}`, isError: true });
    }
  }, [mergeLeftInput, mergeRightInput]);

  const handleFormatDiff = useCallback(() => {
    const hasOriginal = diffOriginal.trim().length > 0;
    const hasModified = diffModified.trim().length > 0;

    if (!hasOriginal && !hasModified) {
      return;
    }

    let nextOriginal = diffOriginal;
    let nextModified = diffModified;

    if (hasOriginal) {
      try {
        nextOriginal = stringifyAsYaml(parseStructuredInput(diffOriginal));
      } catch (error: any) {
        setDiffParseError(`Cannot format original input: ${error.message}`);
        return;
      }
    }

    if (hasModified) {
      try {
        nextModified = stringifyAsYaml(parseStructuredInput(diffModified));
      } catch (error: any) {
        setDiffParseError(`Cannot format modified input: ${error.message}`);
        return;
      }
    }

    setDiffOriginal(nextOriginal);
    setDiffModified(nextModified);
    setDiffParseError(null);
  }, [diffModified, diffOriginal]);

  useEffect(() => {
    if (mode !== 'patch') {
      return;
    }

    setOutput(patchOperationsInput);
    setOutputLanguage('yaml');
    setErrorStatus(null);
  }, [mode, patchOperationsInput]);

  useEffect(() => {
    if (mode !== 'merge') {
      return;
    }

    handleMergeJson();
  }, [handleMergeJson, mode]);

  useEffect(() => {
    if (mode !== 'diff') {
      return;
    }

    if (!diffOriginal.trim() && !diffModified.trim()) {
      setDiffReport(null);
      setDiffParseError(null);
      return;
    }

    const diffTimer = window.setTimeout(() => {
      try {
        let originalParsed: unknown;
        let modifiedParsed: unknown;

        try {
          originalParsed = parseStructuredInput(diffOriginal);
        } catch (error: any) {
          throw new Error(`Original input invalid: ${error.message}`);
        }

        try {
          modifiedParsed = parseStructuredInput(diffModified);
        } catch (error: any) {
          throw new Error(`Modified input invalid: ${error.message}`);
        }

        setDiffReport(generateJsonDiffReport(originalParsed, modifiedParsed, { maxDetails: diffMaxDetails }));
        setDiffParseError(null);
      } catch (error: any) {
        setDiffReport(null);
        setDiffParseError(error.message);
      }
    }, diffDebounceMs);

    return () => window.clearTimeout(diffTimer);
  }, [diffDebounceMs, diffMaxDetails, diffModified, diffOriginal, mode]);

  useEffect(() => {
    if (mode === 'diff' || mode === 'patch' || mode === 'merge') {
      return;
    }

    const processTimer = window.setTimeout(() => {
      const defaultAction =
        mode === 'tree' || mode === 'pipeline' || mode === 'privacy' ? ('validate' as ProcessAction) : ('format' as ProcessAction);
      processJson(defaultAction);
    }, autoProcessDebounceMs);

    return () => window.clearTimeout(processTimer);
  }, [autoProcessDebounceMs, mode, processJson]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        if (mode === 'patch') {
          handleGeneratePatch();
        } else if (mode === 'merge') {
          handleMergeJson();
        } else {
          processJson('validate');
        }
      }

      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        if (mode === 'merge') {
          handleFormatMerge();
        } else if (mode !== 'patch' && mode !== 'pipeline' && mode !== 'privacy' && mode !== 'schemaMock') {
          processJson('format');
        }
      }

      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'm') {
        event.preventDefault();
        if (
          mode !== 'patch' &&
          mode !== 'merge' &&
          mode !== 'tree' &&
          mode !== 'pipeline' &&
          mode !== 'privacy' &&
          mode !== 'schemaMock'
        ) {
          processJson('minify');
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleFormatMerge, handleGeneratePatch, handleMergeJson, mode, processJson]);

  const handleEditorValidation = useCallback(
    (markers: MonacoMarker[]) => {
      if (
        mode === 'diff' ||
        mode === 'patch' ||
        mode === 'merge' ||
        mode === 'convert' ||
        (mode === 'convertCsv' && !csvInputLooksLikeJson) ||
        mode === 'escape'
      ) {
        return;
      }

      const errors = markers.filter((marker) => marker.severity === 8);
      if (errors.length === 0 || !input.trim()) {
        return;
      }

      const firstError = errors[0];
      setErrorStatus({
        message: `Line ${firstError.startLineNumber}, Col ${firstError.startColumn}: ${firstError.message}`,
        isError: true,
      });
    },
    [csvInputLooksLikeJson, input, mode],
  );

  const handleSchemaEditorValidation = useCallback(
    (markers: MonacoMarker[]) => {
      if (mode !== 'schemaValidate') return;
      const errors = markers.filter((marker) => marker.severity === 8);
      if (errors.length === 0 || !schemaInput.trim()) return;

      const firstError = errors[0];
      setErrorStatus({
        message: `Schema line ${firstError.startLineNumber}, Col ${firstError.startColumn}: ${firstError.message}`,
        isError: true,
      });
    },
    [mode, schemaInput],
  );

  const handleSchemaImportsEditorValidation = useCallback(
    (markers: MonacoMarker[]) => {
      if (mode !== 'schemaValidate') return;
      const errors = markers.filter((marker) => marker.severity === 8);
      if (errors.length === 0 || !schemaImportsInput.trim()) return;

      const firstError = errors[0];
      setErrorStatus({
        message: `Schema imports line ${firstError.startLineNumber}, Col ${firstError.startColumn}: ${firstError.message}`,
        isError: true,
      });
    },
    [mode, schemaImportsInput],
  );

  const handlePipelineStepsEditorValidation = useCallback(
    (markers: MonacoMarker[]) => {
      if (mode !== 'pipeline') return;
      const errors = markers.filter((marker) => marker.severity === 8);
      if (errors.length === 0 || !pipelineStepsInput.trim()) return;

      const firstError = errors[0];
      setErrorStatus({
        message: `Pipeline line ${firstError.startLineNumber}, Col ${firstError.startColumn}: ${firstError.message}`,
        isError: true,
      });
    },
    [mode, pipelineStepsInput],
  );

  const handlePrivacyRulesEditorValidation = useCallback(
    (markers: MonacoMarker[]) => {
      if (mode !== 'privacy') return;
      const errors = markers.filter((marker) => marker.severity === 8);
      if (errors.length === 0 || !privacyRulesInput.trim()) return;

      const firstError = errors[0];
      setErrorStatus({
        message: `Privacy rules line ${firstError.startLineNumber}, Col ${firstError.startColumn}: ${firstError.message}`,
        isError: true,
      });
    },
    [mode, privacyRulesInput],
  );

  const handleFormat = useCallback(() => processJson('format'), [processJson]);
  const handleMinify = useCallback(() => processJson('minify'), [processJson]);
  const handleValidate = useCallback(() => processJson('validate'), [processJson]);

  const handleExpandAll = useCallback(() => {
    if (outputEditorRef.current) {
      outputEditorRef.current.trigger('fold', 'editor.unfoldAll');
    }
  }, []);

  const handleCollapseAll = useCallback(() => {
    if (outputEditorRef.current) {
      outputEditorRef.current.trigger('fold', 'editor.foldAll');
    }
  }, []);

  const copyToClipboard = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setErrorStatus((previous) => {
        if (previous?.isError) {
          return previous;
        }

        return {
          message: 'Copied to clipboard',
          isError: false,
        };
      });
    } catch {
      setErrorStatus({ message: 'Clipboard permission denied', isError: true });
    }
  }, []);

  const createSharePayload = useCallback((): SharePayload => {
    if (mode === 'diff') {
      return {
        version: SHARE_VERSION,
        mode,
        diffOriginal,
        diffModified,
      };
    }

    if (mode === 'patch') {
      return {
        version: SHARE_VERSION,
        mode,
        patchBaseInput,
        patchTargetInput,
        patchOperationsInput,
      };
    }

    if (mode === 'merge') {
      return {
        version: SHARE_VERSION,
        mode,
        mergeLeftInput,
        mergeRightInput,
      };
    }

    const payload: SharePayload = {
      version: SHARE_VERSION,
      mode,
      input,
    };

    if (mode === 'query') {
      payload.jsonPath = jsonPath;
    }

    if (mode === 'convert') {
      payload.convertTargetFormat = convertTargetFormat;
    }

    if (mode === 'schemaMock') {
      payload.mockDataCount = mockDataCount;
    }

    if (mode === 'convertCsv') {
      payload.csvOptions = csvOptions;
    }

    if (mode === 'schemaValidate') {
      payload.schemaInput = schemaInput;
      payload.schemaImportsInput = schemaImportsInput;
      payload.schemaDraft = schemaDraft;
      payload.schemaCustomKeywordsInput = schemaCustomKeywordsInput;
    }

    if (mode === 'pipeline') {
      payload.pipelineStepsInput = pipelineStepsInput;
    }

    if (mode === 'privacy') {
      payload.privacyRulesInput = privacyRulesInput;
      payload.privacyPreviewMaskedOnly = privacyPreviewMaskedOnly;
    }

    return payload;
  }, [
    convertTargetFormat,
    csvOptions,
    diffModified,
    diffOriginal,
    input,
    jsonPath,
    mergeLeftInput,
    mergeRightInput,
    mockDataCount,
    mode,
    patchBaseInput,
    patchOperationsInput,
    patchTargetInput,
    pipelineStepsInput,
    privacyPreviewMaskedOnly,
    privacyRulesInput,
    schemaCustomKeywordsInput,
    schemaDraft,
    schemaImportsInput,
    schemaInput,
  ]);

  const handleShare = useCallback(async () => {
    if (typeof window === 'undefined') {
      return;
    }

    const sharePayload = createSharePayload();
    const encodedSharePayload = encodeBase64Url(JSON.stringify(sharePayload));
    const shareUrl = new URL(window.location.href);
    shareUrl.searchParams.set(SHARE_QUERY_PARAM, encodedSharePayload);

    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({
          title: 'YAML Dev Tool',
          text: `YAML Dev Tool - ${mode}`,
          url: shareUrl.toString(),
        });
        setErrorStatus({ message: 'Shared successfully', isError: false });
        return;
      }

      await navigator.clipboard.writeText(shareUrl.toString());
      setErrorStatus({ message: 'Share link copied', isError: false });
    } catch (error: any) {
      if (error?.name === 'AbortError') {
        return;
      }

      try {
        await navigator.clipboard.writeText(shareUrl.toString());
        setErrorStatus({ message: 'Share link copied', isError: false });
      } catch {
        setErrorStatus({ message: 'Cannot share on this browser', isError: true });
      }
    }
  }, [createSharePayload, mode]);

  const downloadFile = useCallback((content: string, filename: string) => {
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }, []);

  const importInputFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        setInput(text);
        setErrorStatus({ message: `Loaded input from ${file.name}`, isError: false });
      } catch {
        setErrorStatus({ message: `Failed to read ${file.name}`, isError: true });
      }
    },
    [setInput],
  );

  const importPatchBaseFile = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      setPatchBaseInput(text);
      setErrorStatus({ message: `Loaded base from ${file.name}`, isError: false });
    } catch {
      setErrorStatus({ message: `Failed to read ${file.name}`, isError: true });
    }
  }, []);

  const importPatchTargetFile = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      setPatchTargetInput(text);
      setErrorStatus({ message: `Loaded target from ${file.name}`, isError: false });
    } catch {
      setErrorStatus({ message: `Failed to read ${file.name}`, isError: true });
    }
  }, []);

  const importPatchOperationsFile = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      setPatchOperationsInput(text);
      setErrorStatus({ message: `Loaded patch from ${file.name}`, isError: false });
    } catch {
      setErrorStatus({ message: `Failed to read ${file.name}`, isError: true });
    }
  }, []);

  const importMergeLeftFile = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      setMergeLeftInput(text);
      setErrorStatus({ message: `Loaded left input from ${file.name}`, isError: false });
    } catch {
      setErrorStatus({ message: `Failed to read ${file.name}`, isError: true });
    }
  }, []);

  const importMergeRightFile = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      setMergeRightInput(text);
      setErrorStatus({ message: `Loaded right input from ${file.name}`, isError: false });
    } catch {
      setErrorStatus({ message: `Failed to read ${file.name}`, isError: true });
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const workspaceHistoryTextLength = JSON.stringify(workspaceHistoryByMode).length;
    const totalTextLength =
      sharedInput.length +
      schemaInput.length +
      schemaImportsInput.length +
      output.length +
      diffOriginal.length +
      diffModified.length +
      pipelineStepsInput.length +
      privacyRulesInput.length +
      patchBaseInput.length +
      patchTargetInput.length +
      patchOperationsInput.length +
      mergeLeftInput.length +
      mergeRightInput.length +
      INPUT_MODES.reduce((sum, inputModeKey) => sum + inputByMode[inputModeKey].length, 0) +
      workspaceHistoryTextLength;

    if (totalTextLength > MAX_PERSIST_TEXT_LENGTH) {
      return;
    }

    const nextState: PersistedState = {
      version: 4,
      sharedInput,
      inputByMode,
      syncInputAcrossModes,
      showArrayHints,
      historyEnabled,
      schemaInput,
      schemaImportsInput,
      output,
      outputLanguage,
      convertSourceFormat,
      convertTargetFormat,
      diffOriginal,
      diffModified,
      jsonPath,
      theme,
      csvOptions,
      schemaDraft,
      schemaCustomKeywordsInput,
      mockDataCount,
      pipelineStepsInput,
      privacyRulesInput,
      privacyPreviewMaskedOnly,
      patchBaseInput,
      patchTargetInput,
      patchOperationsInput,
      mergeLeftInput,
      mergeRightInput,
      workspaceHistoryByMode,
      lastMode: mode,
    };

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    } catch {
      // Ignore storage quota errors for very large sessions.
    }
  }, [
    convertSourceFormat,
    convertTargetFormat,
    csvOptions,
    diffModified,
    diffOriginal,
    inputByMode,
    jsonPath,
    mode,
    output,
    outputLanguage,
    patchBaseInput,
    patchOperationsInput,
    patchTargetInput,
    mergeLeftInput,
    mergeRightInput,
    mockDataCount,
    pipelineStepsInput,
    privacyPreviewMaskedOnly,
    privacyRulesInput,
    schemaCustomKeywordsInput,
    schemaDraft,
    schemaImportsInput,
    schemaInput,
    showArrayHints,
    historyEnabled,
    sharedInput,
    syncInputAcrossModes,
    theme,
    workspaceHistoryByMode,
  ]);

  return {
    input,
    setInput,
    syncInputAcrossModes,
    setSyncInputAcrossModes,
    showArrayHints,
    setShowArrayHints,
    historyEnabled,
    setHistoryEnabled,
    canUndoWorkspaceHistory,
    canRedoWorkspaceHistory,
    activeWorkspaceSnapshotId,
    workspaceHistorySnapshots,
    undoWorkspaceHistory,
    redoWorkspaceHistory,
    saveWorkspaceSnapshot,
    restoreWorkspaceSnapshotById,
    schemaInput,
    setSchemaInput,
    schemaImportsInput,
    setSchemaImportsInput,
    output,
    outputLanguage,
    convertSourceFormat,
    convertTargetFormat,
    setConvertTargetFormat,
    diffOriginal,
    setDiffOriginal,
    diffModified,
    setDiffModified,
    diffReport,
    diffParseError,
    jsonPath,
    setJsonPath,
    theme,
    setTheme,
    csvInputLooksLikeJson,
    errorStatus,
    csvOptions,
    setCsvOptions,
    schemaDraft,
    setSchemaDraft,
    schemaCustomKeywordsInput,
    setSchemaCustomKeywordsInput,
    mockDataCount,
    setMockDataCount,
    pipelineStepsInput,
    setPipelineStepsInput,
    privacyRulesInput,
    setPrivacyRulesInput,
    privacyPreviewMaskedOnly,
    setPrivacyPreviewMaskedOnly,
    schemaValidationIssues,
    patchBaseInput,
    setPatchBaseInput,
    patchTargetInput,
    setPatchTargetInput,
    patchOperationsInput,
    setPatchOperationsInput,
    mergeLeftInput,
    setMergeLeftInput,
    mergeRightInput,
    setMergeRightInput,
    inputEditorRef,
    outputEditorRef,
    schemaEditorRef,
    schemaImportsEditorRef,
    pipelineStepsEditorRef,
    privacyRulesEditorRef,
    handleEditorValidation,
    handleSchemaEditorValidation,
    handleSchemaImportsEditorValidation,
    handlePipelineStepsEditorValidation,
    handlePrivacyRulesEditorValidation,
    handleFormat,
    handleMinify,
    handleValidate,
    handleGeneratePatch,
    handleApplyPatch,
    handleMergeJson,
    handleFormatMerge,
    handleFormatDiff,
    handleExpandAll,
    handleCollapseAll,
    copyToClipboard,
    handleShare,
    downloadFile,
    importInputFile,
    importPatchBaseFile,
    importPatchTargetFile,
    importPatchOperationsFile,
    importMergeLeftFile,
    importMergeRightFile,
  };
}
