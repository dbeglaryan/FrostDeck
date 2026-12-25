export type OutputHandle = string | undefined

export interface WorkflowExecutorResult {
  output: unknown
  activeHandle: OutputHandle
}
