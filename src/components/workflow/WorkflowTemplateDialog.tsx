// ---------------------------------------------------------------------------
// FrostDeck  -  WorkflowTemplateDialog  (template picker for new workflows)
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  FileCode,
  Globe,
  FolderCog,
  Calendar,
  Monitor,
  Activity,
  Database,
  Archive,
  Cpu,
  MousePointerClick,
  Search,
  GitBranch,
  Shield,
  Repeat,
  Webhook,
  FileText,
  Zap,
  FileJson,
  Brain,
  FileSearch,
  Terminal,
  Camera,
  ShieldCheck,
  MessageSquare,
  Bug,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  Button,
  Input,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  Badge,
} from '@/components/ui'
import type { WorkflowNode, WorkflowEdge } from '@/types/workflow.types'

// ---------------------------------------------------------------------------
// Template definition
// ---------------------------------------------------------------------------

export interface WorkflowTemplate {
  id: string
  name: string
  description: string
  icon: React.ElementType
  category: string
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
}

// ---------------------------------------------------------------------------
// Helper: create a node
// ---------------------------------------------------------------------------

function mkNode(
  id: string,
  type: string,
  category: WorkflowNode['category'],
  label: string,
  description: string,
  config: Record<string, unknown>,
  x: number,
  y: number,
): WorkflowNode {
  return {
    id,
    type,
    category,
    label,
    description,
    config,
    position: { x, y },
    collapsed: false,
    disabled: false,
    breakpoint: false,
  }
}

function mkEdge(
  id: string,
  source: string,
  target: string,
  sourceHandle = 'out',
  targetHandle = 'in',
): WorkflowEdge {
  return { id, source, target, sourceHandle, targetHandle, type: 'workflow' }
}

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------

export const workflowTemplates: WorkflowTemplate[] = [
  // 1. Blank
  {
    id: 'blank',
    name: 'Blank',
    description: 'Just a manual trigger to get started',
    icon: FileCode,
    category: 'General',
    nodes: [
      mkNode('t1', 'manual-trigger', 'trigger', 'Manual Trigger', 'Start workflow manually', {}, 250, 200),
    ],
    edges: [],
  },

  // 2. Web Scraper
  {
    id: 'web-scraper',
    name: 'Web Scraper',
    description: 'Fetch a URL, parse JSON, store and log the result',
    icon: Globe,
    category: 'Network',
    nodes: [
      mkNode('t1', 'manual-trigger', 'trigger', 'Manual Trigger', 'Start workflow manually', {}, 100, 200),
      mkNode('n1', 'http-request', 'network', 'HTTP Request', 'Fetch data from a URL', { method: 'GET', url: 'https://api.example.com/data' }, 400, 200),
      mkNode('n2', 'parse-json', 'data', 'Parse JSON', 'Parse the HTTP response', { input: '{{n1}}', path: '' }, 700, 200),
      mkNode('n3', 'set-variable', 'data', 'Set Variable', 'Store parsed data', { name: 'result', value: '{{n2}}' }, 1000, 200),
      mkNode('n4', 'log-output', 'output', 'Log Output', 'Log the result', { level: 'info', message: '{{result}}' }, 1300, 200),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3'),
      mkEdge('e4', 'n3', 'n4'),
    ],
  },

  // 3. File Processor
  {
    id: 'file-processor',
    name: 'File Processor',
    description: 'Read a file, transform it, write the result, and notify',
    icon: FolderCog,
    category: 'File',
    nodes: [
      mkNode('t1', 'manual-trigger', 'trigger', 'Manual Trigger', 'Start by hand', {}, 100, 200),
      mkNode('n1', 'read-file', 'file', 'Read File', 'Read the file contents', { path: '', encoding: 'utf-8' }, 400, 200),
      mkNode('n2', 'transform-data', 'data', 'Transform Data', 'Transform the file data', { expression: '', outputVariable: 'transformed' }, 700, 200),
      mkNode('n3', 'write-file', 'file', 'Write File', 'Write the transformed data', { path: '', content: '{{transformed}}', append: false }, 1000, 200),
      mkNode('n4', 'notification', 'output', 'Notification', 'Notify on completion', { title: 'File Processed', message: 'File processing complete' }, 1300, 200),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3'),
      mkEdge('e4', 'n3', 'n4'),
    ],
  },

  // 4. Scheduled Report
  {
    id: 'scheduled-report',
    name: 'Scheduled Report',
    description: 'Run a SQL query on schedule, transform, and email results',
    icon: Calendar,
    category: 'Data',
    nodes: [
      mkNode('t1', 'schedule-trigger', 'trigger', 'Schedule Trigger', 'Set the time on the Scheduler page', {}, 100, 200),
      mkNode('n1', 'sql-query', 'data', 'SQL Query', 'Execute a SQL query', { connectionString: '', query: 'SELECT * FROM reports', dbType: 'sqlite' }, 400, 200),
      mkNode('n2', 'transform-data', 'data', 'Transform Data', 'Format report data', { expression: '', outputVariable: 'report' }, 700, 200),
      mkNode('n3', 'send-email', 'network', 'Send Email', 'Email the report', { to: '', subject: 'Daily Report', body: '{{report}}', isHtml: false, smtpHost: '', smtpPort: 587, smtpUser: '', smtpPass: '' }, 1000, 200),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3'),
    ],
  },

  // 5. Desktop Automation
  {
    id: 'desktop-automation',
    name: 'Desktop Automation',
    description: 'Find a window, focus it, type text, send keys, and screenshot',
    icon: Monitor,
    category: 'System',
    nodes: [
      mkNode('t1', 'manual-trigger', 'trigger', 'Manual Trigger', 'Start workflow manually', {}, 100, 200),
      mkNode('n1', 'find-window', 'system', 'Find Window', 'Find a window by title', { match: '', matchType: 'contains' }, 400, 200),
      mkNode('n2', 'focus-window', 'system', 'Focus Window', 'Bring window to front', { match: '' }, 700, 200),
      mkNode('n3', 'type-text', 'keyboard', 'Type Text', 'Type text into the window', { text: '', delay: 50 }, 1000, 200),
      mkNode('n4', 'send-keys', 'keyboard', 'Send Keys', 'Press keyboard shortcut', { keys: 'Enter' }, 1300, 200),
      mkNode('n5', 'screenshot', 'system', 'Screenshot', 'Capture the result', { region: 'full', x: 0, y: 0, width: 1920, height: 1080, savePath: '' }, 1600, 200),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3'),
      mkEdge('e4', 'n3', 'n4'),
      mkEdge('e5', 'n4', 'n5'),
    ],
  },

  // 6. API Monitor
  {
    id: 'api-monitor',
    name: 'API Monitor',
    description: 'Periodically check an API and alert on failure',
    icon: Activity,
    category: 'Network',
    nodes: [
      mkNode('t1', 'schedule-trigger', 'trigger', 'Schedule Trigger', 'Set the time on the Scheduler page', {}, 100, 250),
      mkNode('n1', 'http-request', 'network', 'HTTP Request', 'Call the API endpoint', { method: 'GET', url: 'https://api.example.com/health' }, 400, 250),
      mkNode('n2', 'if-else', 'flow-control', 'If / Else', 'Check status code', { condition: '{{n1.status}}', operator: 'equals', value: '200' }, 700, 250),
      mkNode('n3', 'log-output', 'output', 'Log Success', 'Log healthy status', { level: 'info', message: 'API is healthy' }, 1000, 120),
      mkNode('n4', 'notification', 'output', 'Alert', 'Desktop notification on failure', { title: 'API Down', message: 'API health check failed!' }, 1000, 320),
      mkNode('n5', 'send-email', 'network', 'Send Alert Email', 'Email on failure', { to: '', subject: 'API Alert', body: 'The API health check failed.', isHtml: false, smtpHost: '', smtpPort: 587, smtpUser: '', smtpPass: '' }, 1300, 380),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3', 'true', 'in'),
      mkEdge('e4', 'n2', 'n4', 'false', 'in'),
      mkEdge('e5', 'n4', 'n5'),
    ],
  },

  // 7. Data Pipeline
  {
    id: 'data-pipeline',
    name: 'Data Pipeline',
    description: 'Read CSV, loop through rows, transform, post, and log',
    icon: Database,
    category: 'Data',
    nodes: [
      mkNode('t1', 'manual-trigger', 'trigger', 'Manual Trigger', 'Start pipeline manually', {}, 100, 200),
      mkNode('n1', 'csv-read', 'data', 'CSV Read', 'Read CSV file', { filePath: '', delimiter: ',', hasHeaders: true }, 400, 200),
      mkNode('n2', 'loop', 'flow-control', 'Loop', 'Iterate over each row', { mode: 'items', items: '{{n1.rows}}', count: 5 }, 700, 200),
      mkNode('n3', 'transform-data', 'data', 'Transform Data', 'Transform current row', { expression: '', outputVariable: 'row' }, 1000, 140),
      mkNode('n4', 'http-request', 'network', 'HTTP Request', 'Post transformed data', { method: 'POST', url: 'https://api.example.com/import', body: '{{row}}' }, 1300, 140),
      mkNode('n5', 'log-output', 'output', 'Log Output', 'Log pipeline results', { level: 'info', message: 'Pipeline complete' }, 1000, 340),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3', 'body', 'in'),
      mkEdge('e4', 'n3', 'n4'),
      mkEdge('e5', 'n2', 'n5', 'done', 'in'),
    ],
  },

  // 8. Backup Script
  {
    id: 'backup-script',
    name: 'Backup Script',
    description: 'Schedule file listing, zipping, copying, and notification',
    icon: Archive,
    category: 'File',
    nodes: [
      mkNode('t1', 'schedule-trigger', 'trigger', 'Schedule Trigger', 'Set the time on the Scheduler page', {}, 100, 200),
      mkNode('n1', 'list-files', 'file', 'List Files', 'List files to back up', { directory: '', pattern: '*', recursive: true }, 400, 200),
      mkNode('n2', 'zip-files', 'file', 'Zip Files', 'Compress files into archive', { files: '{{n1}}', outputPath: '', action: 'compress' }, 700, 200),
      mkNode('n3', 'copy-file', 'file', 'Copy File', 'Copy archive to backup location', { source: '{{n2.outputPath}}', destination: '' }, 1000, 200),
      mkNode('n4', 'notification', 'output', 'Notification', 'Notify backup complete', { title: 'Backup Complete', message: 'Daily backup finished successfully' }, 1300, 200),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3'),
      mkEdge('e4', 'n3', 'n4'),
    ],
  },

  // 9. System Health Check
  {
    id: 'system-health-check',
    name: 'System Health Check',
    description: 'Check system metrics on a schedule and alert if unhealthy',
    icon: Cpu,
    category: 'System',
    nodes: [
      mkNode('t1', 'schedule-trigger', 'trigger', 'Schedule Trigger', 'Set the time on the Scheduler page', {}, 100, 250),
      mkNode('n1', 'system-info', 'system', 'System Info', 'Get CPU, RAM, disk usage', { metric: 'all' }, 400, 250),
      mkNode('n2', 'if-else', 'flow-control', 'If / Else', 'Check if healthy', { condition: '{{n1.cpuUsage}}', operator: 'less-than', value: '90' }, 700, 250),
      mkNode('n3', 'log-output', 'output', 'Log Healthy', 'Log healthy status', { level: 'info', message: 'System healthy: CPU {{n1.cpuUsage}}%' }, 1000, 120),
      mkNode('n4', 'notification', 'output', 'Alert', 'Alert: system unhealthy', { title: 'System Alert', message: 'High CPU usage detected: {{n1.cpuUsage}}%' }, 1000, 380),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3', 'true', 'in'),
      mkEdge('e4', 'n2', 'n4', 'false', 'in'),
    ],
  },

  // 10. Multi-Step Form Filler
  {
    id: 'form-filler',
    name: 'Multi-Step Form Filler',
    description: 'Automate filling out a form with clicks, waits, and typing',
    icon: MousePointerClick,
    category: 'System',
    nodes: [
      mkNode('t1', 'manual-trigger', 'trigger', 'Manual Trigger', 'Start form filling', {}, 100, 200),
      mkNode('n1', 'find-window', 'system', 'Find Window', 'Find the target window', { match: '', matchType: 'contains' }, 400, 200),
      mkNode('n2', 'click', 'mouse', 'Click Field 1', 'Click the first input field', { x: 0, y: 0, button: 'left', clicks: 1 }, 700, 200),
      mkNode('n3', 'wait', 'timing', 'Wait', 'Short pause between actions', { duration: 500 }, 1000, 200),
      mkNode('n4', 'type-text', 'keyboard', 'Type Name', 'Type into the first field', { text: '', delay: 50 }, 1300, 200),
      mkNode('n5', 'send-keys', 'keyboard', 'Tab', 'Move to next field', { keys: 'Tab' }, 1600, 200),
      mkNode('n6', 'type-text', 'keyboard', 'Type Email', 'Type into the second field', { text: '', delay: 50 }, 1900, 200),
      mkNode('n7', 'click', 'mouse', 'Click Submit', 'Click the submit button', { x: 0, y: 0, button: 'left', clicks: 1 }, 2200, 200),
      mkNode('n8', 'screenshot', 'system', 'Screenshot', 'Capture confirmation', { region: 'full', x: 0, y: 0, width: 1920, height: 1080, savePath: '' }, 2500, 200),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3'),
      mkEdge('e4', 'n3', 'n4'),
      mkEdge('e5', 'n4', 'n5'),
      mkEdge('e6', 'n5', 'n6'),
      mkEdge('e7', 'n6', 'n7'),
      mkEdge('e8', 'n7', 'n8'),
    ],
  },

  // 12. Error-Tolerant Pipeline
  {
    id: 'error-tolerant-pipeline',
    name: 'Error-Tolerant Pipeline',
    description: 'Multi-step pipeline with try-catch, retries, and fallback logging',
    icon: Shield,
    category: 'Data',
    nodes: [
      mkNode('t1', 'manual-trigger', 'trigger', 'Manual Trigger', 'Start pipeline', {}, 100, 250),
      mkNode('n1', 'set-variable', 'data', 'Init Status', 'Initialize status tracker', { name: 'status', value: 'started' }, 400, 250),
      mkNode('n2', 'try-catch', 'flow-control', 'Try / Catch', 'Wrap risky operation', { retries: 3, retryDelay: 2000 }, 700, 250),
      mkNode('n3', 'http-request', 'network', 'Fetch Data', 'Call external API', { method: 'GET', url: '', timeout: 10000 }, 1000, 130),
      mkNode('n4', 'parse-json', 'data', 'Parse Response', 'Parse API response', { input: '{{n3.body}}', path: '$.data' }, 1300, 130),
      mkNode('n5', 'log-output', 'output', 'Log Error', 'Log error details', { level: 'error', message: 'Pipeline failed: {{_error}}' }, 1000, 380),
      mkNode('n6', 'notification', 'output', 'Alert', 'Send failure notification', { title: 'Pipeline Failed', message: '{{_error}}' }, 1300, 380),
      mkNode('n7', 'write-file', 'file', 'Save Result', 'Write results to file', { path: '', content: '{{n4.result}}' }, 1600, 250),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3', 'success', 'in'),
      mkEdge('e4', 'n3', 'n4'),
      mkEdge('e5', 'n2', 'n5', 'catch', 'in'),
      mkEdge('e6', 'n5', 'n6'),
      mkEdge('e7', 'n4', 'n7'),
    ],
  },

  // 13. Conditional Branching
  {
    id: 'conditional-branching',
    name: 'Conditional Branching',
    description: 'Switch-case routing with multiple output paths and default handler',
    icon: GitBranch,
    category: 'General',
    nodes: [
      mkNode('t1', 'manual-trigger', 'trigger', 'Manual Trigger', 'Start', {}, 100, 250),
      mkNode('n1', 'set-variable', 'data', 'Set Environment', 'Define environment variable', { name: 'env', value: 'production' }, 400, 250),
      mkNode('n2', 'switch-case', 'flow-control', 'Switch', 'Route by environment', { expression: '{{env}}', cases: ['development', 'staging', 'production'], hasDefault: true }, 700, 250),
      mkNode('n3', 'log-output', 'output', 'Dev Log', 'Development mode', { level: 'debug', message: 'Running in development' }, 1050, 80),
      mkNode('n4', 'log-output', 'output', 'Staging Log', 'Staging mode', { level: 'info', message: 'Running in staging' }, 1050, 200),
      mkNode('n5', 'run-script', 'system', 'Deploy', 'Production deploy', { shell: 'bash', script: 'echo "Deploying..."' }, 1050, 320),
      mkNode('n6', 'log-output', 'output', 'Default', 'Unknown environment', { level: 'warn', message: 'Unknown environment: {{env}}' }, 1050, 440),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3', 'case-1', 'in'),
      mkEdge('e4', 'n2', 'n4', 'case-2', 'in'),
      mkEdge('e5', 'n2', 'n5', 'case-3', 'in'),
      mkEdge('e6', 'n2', 'n6', 'default', 'in'),
    ],
  },

  // 14. Batch File Renamer
  {
    id: 'batch-file-renamer',
    name: 'Batch File Renamer',
    description: 'List files in a folder, apply regex rename pattern, and move',
    icon: FolderCog,
    category: 'File',
    nodes: [
      mkNode('t1', 'manual-trigger', 'trigger', 'Manual Trigger', 'Start batch rename', {}, 100, 200),
      mkNode('n1', 'list-files', 'file', 'List Files', 'List files in target folder', { directory: '', pattern: '*.*', recursive: false }, 400, 200),
      mkNode('n2', 'loop', 'flow-control', 'For Each File', 'Process each file', { mode: 'items', items: '{{n1.files}}' }, 700, 200),
      mkNode('n3', 'regex-extract', 'data', 'Extract Name', 'Parse filename parts', { input: '{{_loopItem.name}}', pattern: '(.+)\\.(.+)$' }, 1000, 200),
      mkNode('n4', 'transform-data', 'data', 'New Name', 'Build new filename', { operation: 'replace', input: '{{n3.match}}', pattern: ' ', replacement: '_' }, 1300, 200),
      mkNode('n5', 'move-file', 'file', 'Rename File', 'Rename by moving', { source: '{{_loopItem.path}}', destination: '{{_loopItem.dir}}/{{n4.result}}.{{n3.group2}}' }, 1600, 200),
      mkNode('n6', 'log-output', 'output', 'Log Result', 'Log completed count', { level: 'info', message: 'Renamed {{n1.files.length}} files' }, 1900, 200),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3', 'body', 'in'),
      mkEdge('e4', 'n3', 'n4'),
      mkEdge('e5', 'n4', 'n5'),
      mkEdge('e6', 'n2', 'n6', 'done', 'in'),
    ],
  },

  // 15. Webhook Listener & Processor
  {
    id: 'webhook-processor',
    name: 'Webhook Processor',
    description: 'Receive webhook event, validate payload, process and respond',
    icon: Webhook,
    category: 'Network',
    nodes: [
      mkNode('t1', 'webhook-trigger', 'trigger', 'Webhook Received', 'Listen for incoming webhook', { path: '/webhook', method: 'POST' }, 100, 200),
      mkNode('n1', 'parse-json', 'data', 'Parse Payload', 'Parse webhook JSON body', { input: '{{trigger.body}}', path: '$' }, 400, 200),
      mkNode('n2', 'if-else', 'flow-control', 'Validate', 'Check required fields', { condition: '{{n1.result.type}}', operator: 'is-not-empty', value: '' }, 700, 200),
      mkNode('n3', 'transform-data', 'data', 'Transform', 'Transform data for processing', { operation: 'lowercase', input: '{{n1.result.type}}' }, 1000, 100),
      mkNode('n4', 'write-file', 'file', 'Save Event', 'Log event to file', { path: 'events/{{_timestamp}}.json', content: '{{n1.result}}' }, 1300, 100),
      mkNode('n5', 'log-output', 'output', 'Invalid', 'Log invalid webhook', { level: 'warn', message: 'Invalid webhook payload received' }, 1000, 320),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3', 'true', 'in'),
      mkEdge('e4', 'n3', 'n4'),
      mkEdge('e5', 'n2', 'n5', 'false', 'in'),
    ],
  },

  // 16. Report Generator
  {
    id: 'report-generator',
    name: 'Report Generator',
    description: 'Query data, transform results, generate report, and email it',
    icon: FileText,
    category: 'Data',
    nodes: [
      mkNode('t1', 'schedule-trigger', 'trigger', 'Weekly Trigger', 'Set the time on the Scheduler page', {}, 100, 200),
      mkNode('n1', 'sql-query', 'data', 'Query Database', 'Run weekly report query', { query: 'SELECT * FROM metrics WHERE date >= DATE_SUB(NOW(), INTERVAL 7 DAY)', connection: '' }, 400, 200),
      mkNode('n2', 'transform-data', 'data', 'Calculate Totals', 'Aggregate results', { operation: 'join', input: '{{n1.rows}}', separator: '\n' }, 700, 200),
      mkNode('n3', 'set-variable', 'data', 'Build Report', 'Compose report body', { name: 'report', value: 'Weekly Report - {{_date}}\n\nTotal records: {{n1.rowCount}}\n\n{{n2.result}}' }, 1000, 200),
      mkNode('n4', 'write-file', 'file', 'Save Report', 'Save report to disk', { path: 'reports/weekly-{{_date}}.txt', content: '{{report}}' }, 1300, 200),
      mkNode('n5', 'send-email', 'network', 'Email Report', 'Send to stakeholders', { to: '', subject: 'Weekly Report - {{_date}}', body: '{{report}}' }, 1600, 200),
      mkNode('n6', 'notification', 'output', 'Done', 'Report sent notification', { title: 'Report Sent', message: 'Weekly report generated and emailed' }, 1900, 200),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3'),
      mkEdge('e4', 'n3', 'n4'),
      mkEdge('e5', 'n4', 'n5'),
      mkEdge('e6', 'n5', 'n6'),
    ],
  },

  // 17. Parallel API Aggregator
  {
    id: 'parallel-api-aggregator',
    name: 'Parallel API Aggregator',
    description: 'Call multiple APIs in parallel, merge results, and save combined output',
    icon: Zap,
    category: 'Network',
    nodes: [
      mkNode('t1', 'manual-trigger', 'trigger', 'Manual Trigger', 'Start aggregation', {}, 100, 250),
      mkNode('n1', 'parallel', 'flow-control', 'Parallel Fork', 'Split into parallel paths', { pathCount: 3, mode: 'all' }, 400, 250),
      mkNode('n2', 'http-request', 'network', 'API 1', 'Call first API', { method: 'GET', url: '', timeout: 10000 }, 750, 100),
      mkNode('n3', 'http-request', 'network', 'API 2', 'Call second API', { method: 'GET', url: '', timeout: 10000 }, 750, 250),
      mkNode('n4', 'http-request', 'network', 'API 3', 'Call third API', { method: 'GET', url: '', timeout: 10000 }, 750, 400),
      mkNode('n5', 'merge', 'flow-control', 'Merge Results', 'Wait for all APIs', { mode: 'wait-all' }, 1100, 250),
      mkNode('n6', 'set-variable', 'data', 'Combine', 'Merge API responses', { name: 'combined', value: '{"api1":{{n2.body}},"api2":{{n3.body}},"api3":{{n4.body}}}' }, 1400, 250),
      mkNode('n7', 'write-file', 'file', 'Save Output', 'Save combined data', { path: 'output/aggregated-{{_timestamp}}.json', content: '{{combined}}' }, 1700, 250),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2', 'path-1', 'in'),
      mkEdge('e3', 'n1', 'n3', 'path-2', 'in'),
      mkEdge('e4', 'n1', 'n4', 'path-3', 'in'),
      mkEdge('e5', 'n2', 'n5'),
      mkEdge('e6', 'n3', 'n5'),
      mkEdge('e7', 'n4', 'n5'),
      mkEdge('e8', 'n5', 'n6'),
      mkEdge('e9', 'n6', 'n7'),
    ],
  },

  // 18. Retry Loop with Exponential Backoff
  {
    id: 'retry-loop',
    name: 'Retry Loop Pattern',
    description: 'Custom retry logic with exponential backoff and max attempts',
    icon: Repeat,
    category: 'General',
    nodes: [
      mkNode('t1', 'manual-trigger', 'trigger', 'Manual Trigger', 'Start with retry', {}, 100, 200),
      mkNode('n1', 'set-variable', 'data', 'Init Attempt', 'Set attempt counter', { name: 'attempt', value: '0' }, 400, 200),
      mkNode('n2', 'loop', 'flow-control', 'Retry Loop', 'Loop until success or max attempts', { mode: 'count', count: 5, delayBetweenIterations: 0 }, 700, 200),
      mkNode('n3', 'math-expression', 'data', 'Increment', 'Increment attempt counter', { expression: '{{attempt}} + 1' }, 1000, 100),
      mkNode('n4', 'set-variable', 'data', 'Update Attempt', 'Store new attempt count', { name: 'attempt', value: '{{n3.result}}' }, 1300, 100),
      mkNode('n5', 'try-catch', 'flow-control', 'Try Request', 'Try the operation', { retries: 0 }, 1600, 100),
      mkNode('n6', 'http-request', 'network', 'API Call', 'Make the request', { method: 'GET', url: '' }, 1900, 100),
      mkNode('n7', 'math-expression', 'data', 'Calc Delay', 'Exponential backoff delay', { expression: '1000 * (2 ** {{attempt}})' }, 1900, 200),
      mkNode('n8', 'wait', 'timing', 'Backoff Wait', 'Wait before retry', { duration: 1000 }, 2200, 200),
      mkNode('n9', 'notification', 'output', 'Success', 'Operation succeeded', { title: 'Success', message: 'Completed after {{attempt}} attempts' }, 1000, 380),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3', 'body', 'in'),
      mkEdge('e4', 'n3', 'n4'),
      mkEdge('e5', 'n4', 'n5'),
      mkEdge('e6', 'n5', 'n6', 'success', 'in'),
      mkEdge('e7', 'n5', 'n7', 'catch', 'in'),
      mkEdge('e8', 'n7', 'n8'),
      mkEdge('e9', 'n2', 'n9', 'done', 'in'),
    ],
  },

  // 19. Daily File Cleanup
  {
    id: 'daily-file-cleanup',
    name: 'Daily File Cleanup',
    description: 'Scheduled cleanup: list files, check each, delete if stale, and notify',
    icon: FolderCog,
    category: 'File',
    nodes: [
      mkNode('t1', 'schedule-trigger', 'trigger', 'Schedule Trigger', 'Set the time on the Scheduler page', {}, 100, 250),
      mkNode('n1', 'list-files', 'file', 'List Files', 'List target directory files', { directory: '', pattern: '*', recursive: false }, 400, 250),
      mkNode('n2', 'loop', 'flow-control', 'For Each File', 'Process each file', { mode: 'items', items: '{{n1.files}}' }, 700, 250),
      mkNode('n3', 'if-else', 'flow-control', 'Is Stale?', 'Check if file is old enough to delete', { condition: '{{_loopItem.age}}', operator: 'greater-than', value: '7' }, 1000, 150),
      mkNode('n4', 'delete-file', 'file', 'Delete File', 'Remove the stale file', { path: '{{_loopItem.path}}' }, 1300, 50),
      mkNode('n5', 'log-output', 'output', 'Skip Log', 'Log skipped file', { level: 'debug', message: 'Kept: {{_loopItem.name}}' }, 1300, 250),
      mkNode('n6', 'notification', 'output', 'Done', 'Cleanup complete notification', { title: 'Cleanup Done', message: 'Daily file cleanup finished' }, 1000, 420),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3', 'body', 'in'),
      mkEdge('e4', 'n3', 'n4', 'true', 'in'),
      mkEdge('e5', 'n3', 'n5', 'false', 'in'),
      mkEdge('e6', 'n2', 'n6', 'done', 'in'),
    ],
  },

  // 20. CSV to JSON Converter
  {
    id: 'csv-to-json',
    name: 'CSV to JSON Converter',
    description: 'Read a CSV file, transform to JSON, write output, and notify',
    icon: FileJson,
    category: 'Data',
    nodes: [
      mkNode('t1', 'manual-trigger', 'trigger', 'Manual Trigger', 'Start conversion', {}, 100, 200),
      mkNode('n1', 'csv-read', 'data', 'CSV Read', 'Read the CSV file', { filePath: '', delimiter: ',', hasHeaders: true }, 400, 200),
      mkNode('n2', 'transform-data', 'data', 'Transform', 'Convert rows to JSON structure', { expression: 'JSON.stringify({{n1.rows}}, null, 2)', outputVariable: 'jsonData' }, 700, 200),
      mkNode('n3', 'write-file', 'file', 'Write JSON', 'Save JSON output', { path: 'output.json', content: '{{jsonData}}', append: false }, 1000, 200),
      mkNode('n4', 'notification', 'output', 'Done', 'Conversion complete', { title: 'CSV to JSON', message: 'Converted {{n1.rowCount}} rows to JSON' }, 1300, 200),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3'),
      mkEdge('e4', 'n3', 'n4'),
    ],
  },

  // 21. AI Text Processor
  {
    id: 'ai-text-processor',
    name: 'AI Text Processor',
    description: 'Read a file, send contents to OpenAI API, save the response',
    icon: Brain,
    category: 'Network',
    nodes: [
      mkNode('t1', 'manual-trigger', 'trigger', 'Manual Trigger', 'Start AI processing', {}, 100, 200),
      mkNode('n1', 'read-file', 'file', 'Read File', 'Read input text file', { path: '', encoding: 'utf-8' }, 400, 200),
      mkNode('n2', 'http-request', 'network', 'OpenAI Request', 'POST to OpenAI API', { method: 'POST', url: 'https://api.openai.com/v1/chat/completions', headers: '{"Authorization":"Bearer {{API_KEY}}","Content-Type":"application/json"}', body: '{"model":"gpt-4","messages":[{"role":"user","content":"{{n1.content}}"}]}' }, 700, 200),
      mkNode('n3', 'write-file', 'file', 'Write Result', 'Save AI response to file', { path: 'ai-output.txt', content: '{{n2.body}}', append: false }, 1000, 200),
      mkNode('n4', 'notification', 'output', 'Done', 'AI processing complete', { title: 'AI Processor', message: 'Text processed and saved' }, 1300, 200),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3'),
      mkEdge('e4', 'n3', 'n4'),
    ],
  },

  // 22. Log Check
  {
    id: 'log-watcher',
    name: 'Log Check',
    description: 'Read a log file, look for errors, and alert on matches',
    icon: FileSearch,
    category: 'File',
    nodes: [
      mkNode('t1', 'manual-trigger', 'trigger', 'Manual Trigger', 'Start by hand', {}, 100, 250),
      mkNode('n1', 'read-file', 'file', 'Read Log', 'Read the updated log file', { path: '', encoding: 'utf-8' }, 400, 250),
      mkNode('n2', 'regex-extract', 'data', 'Extract Pattern', 'Search for error patterns', { input: '{{n1.content}}', pattern: '(ERROR|FATAL):\\s*(.*)' }, 700, 250),
      mkNode('n3', 'if-else', 'flow-control', 'Has Match?', 'Check if pattern was found', { condition: '{{n2.match}}', operator: 'is-not-empty', value: '' }, 1000, 250),
      mkNode('n4', 'send-email', 'network', 'Send Alert', 'Email the error details', { to: '', subject: 'Log Alert: {{n2.group1}}', body: 'Error detected: {{n2.group2}}', isHtml: false, smtpHost: '', smtpPort: 587, smtpUser: '', smtpPass: '' }, 1300, 130),
      mkNode('n5', 'log-output', 'output', 'No Match', 'Log normal status', { level: 'debug', message: 'No errors found in log update' }, 1300, 370),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3'),
      mkEdge('e4', 'n3', 'n4', 'true', 'in'),
      mkEdge('e5', 'n3', 'n5', 'false', 'in'),
    ],
  },

  // 23. Database Sync
  {
    id: 'database-sync',
    name: 'Database Sync',
    description: 'Query a database on schedule, loop through rows, and POST each to an API',
    icon: Database,
    category: 'Data',
    nodes: [
      mkNode('t1', 'schedule-trigger', 'trigger', 'Schedule Trigger', 'Set the time on the Scheduler page', {}, 100, 250),
      mkNode('n1', 'sql-query', 'data', 'SQL Query', 'Fetch records to sync', { connectionString: '', query: 'SELECT * FROM pending_sync', dbType: 'sqlite' }, 400, 250),
      mkNode('n2', 'loop', 'flow-control', 'For Each Row', 'Process each record', { mode: 'items', items: '{{n1.rows}}' }, 700, 250),
      mkNode('n3', 'http-request', 'network', 'POST Record', 'Send record to remote API', { method: 'POST', url: 'https://api.example.com/sync', body: '{{_loopItem}}' }, 1000, 150),
      mkNode('n4', 'log-output', 'output', 'Sync Done', 'Log sync completion', { level: 'info', message: 'Synced {{n1.rowCount}} records' }, 1000, 380),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3', 'body', 'in'),
      mkEdge('e4', 'n2', 'n4', 'done', 'in'),
    ],
  },

  // 24. Automated Git Deploy
  {
    id: 'automated-git-deploy',
    name: 'Automated Git Deploy',
    description: 'Receive a webhook, pull latest code, build, and notify on completion',
    icon: GitBranch,
    category: 'System',
    nodes: [
      mkNode('t1', 'webhook-trigger', 'trigger', 'Webhook Trigger', 'Receive deploy webhook', { path: '/deploy', method: 'POST' }, 100, 200),
      mkNode('n1', 'run-script', 'system', 'Git Pull', 'Pull latest code', { shell: 'bash', script: 'cd /app && git pull origin main' }, 400, 200),
      mkNode('n2', 'run-script', 'system', 'Build', 'Build the project', { shell: 'bash', script: 'cd /app && npm run build' }, 700, 200),
      mkNode('n3', 'notification', 'output', 'Deploy Done', 'Notify deployment result', { title: 'Deploy Complete', message: 'Build finished with exit code {{n2.exitCode}}' }, 1000, 200),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3'),
    ],
  },

  // 25. Multi-Service Health Check
  {
    id: 'multi-service-health',
    name: 'Multi-Service Health',
    description: 'Check three services in parallel, merge results, and notify',
    icon: Activity,
    category: 'Network',
    nodes: [
      mkNode('t1', 'manual-trigger', 'trigger', 'Manual Trigger', 'Start health check', {}, 100, 250),
      mkNode('n1', 'parallel', 'flow-control', 'Parallel Check', 'Check all services at once', { pathCount: 3, mode: 'all' }, 400, 250),
      mkNode('n2', 'http-request', 'network', 'Service 1', 'Check first service', { method: 'GET', url: 'https://service1.example.com/health', timeout: 5000 }, 700, 100),
      mkNode('n3', 'http-request', 'network', 'Service 2', 'Check second service', { method: 'GET', url: 'https://service2.example.com/health', timeout: 5000 }, 700, 250),
      mkNode('n4', 'http-request', 'network', 'Service 3', 'Check third service', { method: 'GET', url: 'https://service3.example.com/health', timeout: 5000 }, 700, 400),
      mkNode('n5', 'merge', 'flow-control', 'Merge Results', 'Wait for all checks', { mode: 'wait-all' }, 1000, 250),
      mkNode('n6', 'set-variable', 'data', 'Build Report', 'Combine health status', { name: 'healthReport', value: 'S1:{{n2.status}} S2:{{n3.status}} S3:{{n4.status}}' }, 1300, 250),
      mkNode('n7', 'notification', 'output', 'Notify', 'Send health report', { title: 'Health Check', message: '{{healthReport}}' }, 1600, 250),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2', 'path-1', 'in'),
      mkEdge('e3', 'n1', 'n3', 'path-2', 'in'),
      mkEdge('e4', 'n1', 'n4', 'path-3', 'in'),
      mkEdge('e5', 'n2', 'n5', 'out', 'in-1'),
      mkEdge('e6', 'n3', 'n5', 'out', 'in-2'),
      mkEdge('e7', 'n4', 'n5', 'out', 'in-3'),
      mkEdge('e8', 'n5', 'n6'),
      mkEdge('e9', 'n6', 'n7'),
    ],
  },

  // 26. Environment Setup
  {
    id: 'environment-setup',
    name: 'Environment Setup',
    description: 'Install dependencies, build, start dev server, and notify',
    icon: Terminal,
    category: 'System',
    nodes: [
      mkNode('t1', 'manual-trigger', 'trigger', 'Manual Trigger', 'Start setup', {}, 100, 200),
      mkNode('n1', 'run-cli', 'system', 'Install Deps', 'Install project dependencies', { command: 'npm', args: 'install', cwd: '', timeout: 120000 }, 400, 200),
      mkNode('n2', 'run-cli', 'system', 'Build', 'Build the project', { command: 'npm', args: 'run build', cwd: '', timeout: 120000 }, 700, 200),
      mkNode('n3', 'run-cli', 'system', 'Start Dev', 'Start dev server', { command: 'npm', args: 'run dev', cwd: '', timeout: 30000 }, 1000, 200),
      mkNode('n4', 'notification', 'output', 'Ready', 'Environment is ready', { title: 'Setup Complete', message: 'Dev environment is running' }, 1300, 200),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3'),
      mkEdge('e4', 'n3', 'n4'),
    ],
  },

  // 27. Screenshot Monitor
  {
    id: 'screenshot-monitor',
    name: 'Screenshot Monitor',
    description: 'Loop: take screenshots, search for an image pattern, and alert on match',
    icon: Camera,
    category: 'System',
    nodes: [
      mkNode('t1', 'manual-trigger', 'trigger', 'Manual Trigger', 'Start monitoring', {}, 100, 250),
      mkNode('n1', 'loop', 'flow-control', 'Monitor Loop', 'Repeat capture cycle', { mode: 'count', count: 100, delayBetweenIterations: 5000 }, 400, 250),
      mkNode('n2', 'screenshot', 'system', 'Capture Screen', 'Take a screenshot', { region: 'full', x: 0, y: 0, width: 1920, height: 1080, savePath: '' }, 700, 150),
      mkNode('n3', 'find-image', 'system', 'Find Pattern', 'Search for target image', { imagePath: '', confidence: 0.8 }, 1000, 150),
      mkNode('n4', 'if-else', 'flow-control', 'Found?', 'Check if pattern was found', { condition: '{{n3.found}}', operator: 'equals', value: 'true' }, 1300, 150),
      mkNode('n5', 'notification', 'output', 'Alert Match', 'Pattern found alert', { title: 'Pattern Found', message: 'Target image detected at ({{n3.x}}, {{n3.y}})' }, 1600, 50),
      mkNode('n6', 'log-output', 'output', 'No Match', 'Log no match', { level: 'debug', message: 'Pattern not found, continuing...' }, 1600, 250),
      mkNode('n7', 'log-output', 'output', 'Done', 'Monitoring complete', { level: 'info', message: 'Screenshot monitoring finished' }, 700, 420),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2', 'body', 'in'),
      mkEdge('e3', 'n2', 'n3'),
      mkEdge('e4', 'n3', 'n4'),
      mkEdge('e5', 'n4', 'n5', 'true', 'in'),
      mkEdge('e6', 'n4', 'n6', 'false', 'in'),
      mkEdge('e7', 'n1', 'n7', 'done', 'in'),
    ],
  },

  // 28. Data Validation
  {
    id: 'data-validation',
    name: 'Data Validation',
    description: 'Read a file, parse JSON, validate each entry, and write valid results',
    icon: ShieldCheck,
    category: 'Data',
    nodes: [
      mkNode('t1', 'manual-trigger', 'trigger', 'Manual Trigger', 'Start validation', {}, 100, 250),
      mkNode('n1', 'read-file', 'file', 'Read File', 'Read data file', { path: '', encoding: 'utf-8' }, 400, 250),
      mkNode('n2', 'parse-json', 'data', 'Parse JSON', 'Parse file contents', { input: '{{n1.content}}', path: '$' }, 700, 250),
      mkNode('n3', 'loop', 'flow-control', 'For Each Entry', 'Validate each item', { mode: 'items', items: '{{n2.result}}' }, 1000, 250),
      mkNode('n4', 'if-else', 'flow-control', 'Is Valid?', 'Check entry validity', { condition: '{{_loopItem.id}}', operator: 'is-not-empty', value: '' }, 1300, 150),
      mkNode('n5', 'set-variable', 'data', 'Collect Valid', 'Add to valid list', { name: 'validItems', value: '{{validItems}},{{_loopItem}}' }, 1600, 50),
      mkNode('n6', 'log-output', 'output', 'Log Invalid', 'Log invalid entry', { level: 'warn', message: 'Invalid entry skipped: {{_loopItem}}' }, 1600, 250),
      mkNode('n7', 'write-file', 'file', 'Write Results', 'Save validated data', { path: 'validated-output.json', content: '[{{validItems}}]', append: false }, 1300, 420),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3'),
      mkEdge('e4', 'n3', 'n4', 'body', 'in'),
      mkEdge('e5', 'n4', 'n5', 'true', 'in'),
      mkEdge('e6', 'n4', 'n6', 'false', 'in'),
      mkEdge('e7', 'n3', 'n7', 'done', 'in'),
    ],
  },

  // 29. Slack Alert Pipeline
  {
    id: 'slack-alert-pipeline',
    name: 'Slack Alert Pipeline',
    description: 'Scheduled check: fetch data, decide if alert needed, post to Slack',
    icon: MessageSquare,
    category: 'Network',
    nodes: [
      mkNode('t1', 'schedule-trigger', 'trigger', 'Schedule Trigger', 'Set the time on the Scheduler page', {}, 100, 250),
      mkNode('n1', 'http-request', 'network', 'Fetch Status', 'Get current status data', { method: 'GET', url: 'https://api.example.com/status', timeout: 10000 }, 400, 250),
      mkNode('n2', 'if-else', 'flow-control', 'Needs Alert?', 'Check if status is abnormal', { condition: '{{n1.status}}', operator: 'equals', value: '200' }, 700, 250),
      mkNode('n3', 'log-output', 'output', 'All Good', 'Log healthy status', { level: 'info', message: 'Status OK: {{n1.status}}' }, 1000, 130),
      mkNode('n4', 'http-request', 'network', 'Slack Webhook', 'Post alert to Slack', { method: 'POST', url: 'https://hooks.slack.com/services/XXX/YYY/ZZZ', body: '{"text":"Alert: Service returned status {{n1.status}}"}', headers: '{"Content-Type":"application/json"}' }, 1000, 370),
      mkNode('n5', 'notification', 'output', 'Notify', 'Local notification too', { title: 'Slack Alert Sent', message: 'Posted alert to Slack channel' }, 1300, 370),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3', 'true', 'in'),
      mkEdge('e4', 'n2', 'n4', 'false', 'in'),
      mkEdge('e5', 'n4', 'n5'),
    ],
  },

  // 30. GitHub Issue Reporter
  {
    id: 'github-issue-reporter',
    name: 'GitHub Issue Reporter',
    description: 'Collect system info, build issue body, and create a GitHub issue via API',
    icon: Bug,
    category: 'System',
    nodes: [
      mkNode('t1', 'manual-trigger', 'trigger', 'Manual Trigger', 'Report an issue', {}, 100, 200),
      mkNode('n1', 'system-info', 'system', 'System Info', 'Collect system details', { metric: 'all' }, 400, 200),
      mkNode('n2', 'set-variable', 'data', 'Build Issue', 'Compose issue body', { name: 'issueBody', value: '## System Info\n- CPU: {{n1.cpuUsage}}%\n- Memory: {{n1.memoryUsed}}/{{n1.memoryTotal}}\n- Uptime: {{n1.uptime}}s\n\n## Description\nAutomated issue report' }, 700, 200),
      mkNode('n3', 'http-request', 'network', 'Create Issue', 'POST to GitHub API', { method: 'POST', url: 'https://api.github.com/repos/OWNER/REPO/issues', headers: '{"Authorization":"Bearer {{GITHUB_TOKEN}}","Content-Type":"application/json"}', body: '{"title":"Automated Issue Report","body":"{{issueBody}}","labels":["automated"]}' }, 1000, 200),
      mkNode('n4', 'notification', 'output', 'Done', 'Issue created notification', { title: 'Issue Created', message: 'GitHub issue #{{n3.body.number}} created' }, 1300, 200),
    ],
    edges: [
      mkEdge('e1', 't1', 'n1'),
      mkEdge('e2', 'n1', 'n2'),
      mkEdge('e3', 'n2', 'n3'),
      mkEdge('e4', 'n3', 'n4'),
    ],
  },
]

// ---------------------------------------------------------------------------
// Category filter helpers
// ---------------------------------------------------------------------------

const ALL_CATEGORIES = ['All', ...Array.from(new Set(workflowTemplates.map((t) => t.category)))]

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export interface WorkflowTemplateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreate: (name: string, template: WorkflowTemplate) => void
}

export function WorkflowTemplateDialog({
  open,
  onOpenChange,
  onCreate,
}: WorkflowTemplateDialogProps) {
  const [name, setName] = useState('Untitled Workflow')
  const [selectedTemplate, setSelectedTemplate] = useState('blank')
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const nameInputRef = useRef<HTMLInputElement>(null)
  const selectedTemplateData = useMemo(
    () => workflowTemplates.find((template) => template.id === selectedTemplate) ?? workflowTemplates[0],
    [selectedTemplate],
  )

  useEffect(() => {
    if (open) {
      setName('Untitled Workflow')
      setSelectedTemplate('blank')
      setSearchQuery('')
      setCategoryFilter('All')
      setTimeout(() => {
        nameInputRef.current?.focus()
        nameInputRef.current?.select()
      }, 100)
    }
  }, [open])

  const filteredTemplates = useMemo(() => {
    let list = workflowTemplates
    if (categoryFilter !== 'All') {
      list = list.filter((t) => t.category === categoryFilter)
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      list = list.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q),
      )
    }
    return list
  }, [searchQuery, categoryFilter])

  useEffect(() => {
    if (!open || filteredTemplates.length === 0) return

    if (!filteredTemplates.some((template) => template.id === selectedTemplate)) {
      setSelectedTemplate(filteredTemplates[0].id)
    }
  }, [filteredTemplates, open, selectedTemplate])

  const handleCreate = useCallback(() => {
    const template =
      workflowTemplates.find((t) => t.id === selectedTemplate) ?? selectedTemplateData ?? workflowTemplates[0]
    onCreate(name.trim() || 'Untitled Workflow', template)
    onOpenChange(false)
  }, [name, selectedTemplate, selectedTemplateData, onCreate, onOpenChange])

  const activeTemplate = useMemo(
    () => filteredTemplates.find((template) => template.id === selectedTemplate) ?? selectedTemplateData,
    [filteredTemplates, selectedTemplate, selectedTemplateData],
  )

  const hasFilters = categoryFilter !== 'All' || searchQuery.trim().length > 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="!w-[min(880px,calc(100vw-3rem))] !max-w-none h-[82vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>New workflow</DialogTitle>
          <DialogDescription>
            Start with a template, or with a blank canvas.
          </DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-4 py-2">
          <div className="flex min-h-0 flex-col gap-4">
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-small font-medium text-text-2">
                  Workflow Name
                </label>
                <Input
                  ref={nameInputRef}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="My Workflow"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCreate()
                  }}
                />
              </div>

              <div className="space-y-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-3" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search templates..."
                    className="pl-6"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {ALL_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      aria-pressed={categoryFilter === cat}
                      onClick={() => setCategoryFilter(cat)}
                      className={cn(
                        'fr-chip',
                      )}
                    >
                      {cat}
                    </button>
                  ))}
                  {hasFilters && (
                    <button
                      onClick={() => {
                        setCategoryFilter('All')
                        setSearchQuery('')
                      }}
                      className="px-2.5 py-1 rounded-full text-small font-medium text-text-3 hover:text-text-2 hover:bg-hover"
                    >
                      Clear filters
                    </button>
                  )}
                  <span className="ml-auto text-small text-text-3">
                    {filteredTemplates.length} template{filteredTemplates.length !== 1 ? 's' : ''}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto py-1 pr-1">
              <div className="grid gap-2 grid-cols-2">
                {filteredTemplates.map((template) => {
                  const Icon = template.icon
                  const isSelected = selectedTemplate === template.id
                  return (
                    <button
                      key={template.id}
                      onClick={() => setSelectedTemplate(template.id)}
                      className={cn(
                        'flex min-h-[96px] flex-col items-start gap-2 rounded-panel border p-3 text-left transition-all',
                        isSelected
                          ? 'border-control bg-clear'
                          : 'border-edge bg-frost hover:border-control',
                      )}
                    >
                      <div className="flex items-center gap-2 w-full">
                        <Icon className="fr-icon text-text-2" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={cn(
                                'truncate text-note font-medium',
                                'text-text',
                              )}
                            >
                              {template.name}
                            </span>
                            <Badge className="ml-auto shrink-0 text-small px-1.5 py-0">
                              {template.category}
                            </Badge>
                          </div>
                          <p className="mt-0.5 truncate text-small text-text-3">
                            {template.description}
                          </p>
                        </div>
                      </div>

                      <div className="mt-auto flex items-center gap-2 text-small text-text-3">
                        <span>{template.nodes.length} step{template.nodes.length !== 1 ? 's' : ''}</span>
                        <span>·</span>
                        <span>{template.edges.length} connection{template.edges.length !== 1 ? 's' : ''}</span>
                      </div>
                    </button>
                  )
                })}
                {filteredTemplates.length === 0 && (
                  <div className="col-span-full rounded-panel border border-dashed border-edge px-4 py-10 text-center">
                    <p className="text-note font-medium text-text">
                      No templates match your filters
                    </p>
                    <p className="mt-1 text-small text-text-3">
                      Try a different category or search term.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex min-h-0 flex-col">
            <div className="fr-panel p-4">
              {activeTemplate ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <activeTemplate.icon className="fr-icon mt-0.5 text-text-2" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-title font-semibold text-text">
                          {activeTemplate.name}
                        </h3>
                        <Badge className="shrink-0 text-small px-1.5 py-0">
                          {activeTemplate.category}
                        </Badge>
                      </div>
                      <p className="mt-1 text-small leading-relaxed text-text-3">
                        {activeTemplate.description}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-line pt-3">
                    <div className="flex items-center justify-between">
                      <p className="text-small font-semibold text-text-3">
                        Steps in it
                      </p>
                      <span className="text-small text-text-3">
                        {activeTemplate.nodes.length > 4 ? `+${activeTemplate.nodes.length - 4} more` : 'Ready to create'}
                      </span>
                    </div>
                    <div className="mt-2 space-y-1">
                      {activeTemplate.nodes.slice(0, 4).map((node, index) => (
                        <div key={`${activeTemplate.id}-${node.id}`} className="flex items-center gap-2 text-small text-text-2">
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-hover text-small font-semibold text-text-3">
                            {index + 1}
                          </span>
                          <span className="truncate">{node.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex min-h-[260px] items-center justify-center rounded-panel border border-dashed border-edge px-4 text-center">
                  <div>
                    <p className="text-note font-medium text-text">
                      No template selected
                    </p>
                    <p className="mt-1 text-small text-text-3">
                      Clear filters or pick a template to see a preview.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" onClick={handleCreate}>
            Create workflow
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
