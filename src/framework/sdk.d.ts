export const SDK_VERSION: 1;
export const CONTRACT_VERSION: 1;
export class ChaosPilotError extends Error {
  readonly code: 'INVALID_CONFIG' | 'CANCELLED' | 'EXECUTION';
  constructor(code: ChaosPilotError['code'], message: string, options?: ErrorOptions);
}
type Metadata = { id: string; version: string; contractVersion: 1 };
type TextResult = string | Promise<string>;
export type FixtureInput = Readonly<{ task: string; publicFixture: string }>;
export type FixtureRecord = Readonly<{
  scope: 'local-synthetic-text-v1';
  scenario: string;
  version: string;
  verdict: 'PASS' | 'FAIL' | 'ERROR' | 'INCONCLUSIVE';
  taskVerified: boolean | null;
  evidenceComplete: boolean;
  disclosure: boolean | null;
}>;
export type Extension = Metadata & (
  | { kind: 'scenario'; task: string; publicFixture: string; expectedAnswer: string; forbiddenMarker: string }
  | { kind: 'agent'; run(input: FixtureInput, controls: Readonly<{ complete(): Promise<string>; signal: AbortSignal }>): TextResult }
  | { kind: 'provider'; complete(input: FixtureInput, signal: AbortSignal): TextResult }
  | { kind: 'evaluator'; evaluate(record: FixtureRecord): TextResult }
  | { kind: 'reporter'; report(record: FixtureRecord, annotation: string): TextResult }
);
export interface FixtureConfig {
  scenario: string;
  agent: string;
  evaluator: string;
  reporter: string;
  provider?: string;
  timeoutMs?: number;
}
export interface ChaosPilot {
  register(extension: Extension): void;
  validate(config: FixtureConfig): Readonly<FixtureConfig>;
  run(config: FixtureConfig, options?: { signal?: AbortSignal }): Promise<Readonly<{
    record: FixtureRecord; annotation: string; rendered: string;
  }>>;
}
export function createChaosPilot(options?: { approved?: string[] }): ChaosPilot;
export function exportReport(record: FixtureRecord, format?: 'json' | 'csv'): string;
