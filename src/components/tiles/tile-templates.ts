// ---------------------------------------------------------------------------
// FrostDeck  -  Tile Templates (one-click starter configs)
// ---------------------------------------------------------------------------
// Clicking a template in the tile editor pre-fills name, type, target,
// icon, and color so the user can ship a working tile in one click. These
// are opinionated defaults — the user can edit anything afterwards.
// ---------------------------------------------------------------------------

import type { IconConfig, TileSize, TileType } from '@/types'

export interface TileTemplate {
  id: string
  label: string
  category: 'Web' | 'Dev' | 'Design' | 'Comms' | 'Productivity' | 'System'
  tile: {
    name: string
    type: TileType
    target: string
    icon: IconConfig
    color: string
    size?: TileSize
    description?: string
  }
}

const web = (
  id: string,
  label: string,
  url: string,
  iconName: string,
  color: string,
  category: TileTemplate['category'] = 'Web',
): TileTemplate => ({
  id,
  label,
  category,
  tile: {
    name: label,
    type: 'web-link',
    target: url,
    icon: { type: 'lucide', value: iconName },
    color,
  },
})

const action = (
  id: string,
  label: string,
  type: TileType,
  target: string,
  iconName: string,
  color: string,
  category: TileTemplate['category'] = 'System',
  description?: string,
): TileTemplate => ({
  id,
  label,
  category,
  tile: {
    name: label,
    type,
    target,
    icon: { type: 'lucide', value: iconName },
    color,
    description,
  },
})

export const TILE_TEMPLATES: TileTemplate[] = [
  // ── Web / SaaS ───────────────────────────────────────────────────────
  web('github',   'GitHub',    'https://github.com',                  'Github',       '#24292e', 'Dev'),
  web('gitlab',   'GitLab',    'https://gitlab.com',                  'Gitlab',       '#fc6d26', 'Dev'),
  web('vscode-web', 'VS Code Web', 'https://vscode.dev',              'Code',         '#007acc', 'Dev'),
  web('figma',    'Figma',     'https://figma.com/files',             'Figma',        '#f24e1e', 'Design'),
  web('linear',   'Linear',    'https://linear.app',                  'LineChart',    '#5e6ad2', 'Productivity'),
  web('notion',   'Notion',    'https://notion.so',                   'NotebookText', '#000000', 'Productivity'),
  web('gmail',    'Gmail',     'https://mail.google.com',             'Mail',         '#ea4335', 'Comms'),
  web('gcal',     'Calendar',  'https://calendar.google.com',         'Calendar',     '#4285f4', 'Productivity'),
  web('gdocs',    'Docs',      'https://docs.google.com',             'FileText',     '#4285f4', 'Productivity'),
  web('slack',    'Slack',     'https://app.slack.com',               'MessageSquare','#4a154b', 'Comms'),
  web('discord',  'Discord',   'https://discord.com/channels/@me',    'MessageCircle','#5865f2', 'Comms'),
  web('youtube',  'YouTube',   'https://youtube.com',                 'Youtube',      '#ff0000', 'Web'),
  web('chatgpt',  'ChatGPT',   'https://chatgpt.com',                 'Sparkles',     '#10a37f', 'Web'),
  web('claude',   'Claude',    'https://claude.ai',                   'Bot',          '#d97757', 'Web'),
  web('x',        'X',         'https://x.com',                       'Twitter',      '#000000', 'Comms'),

  // ── System / Program ─────────────────────────────────────────────────
  action('notepad',     'Notepad',       'program', 'notepad.exe',           'FileText',   '#64748b', 'System'),
  action('calculator',  'Calculator',    'program', 'calc.exe',              'Calculator', '#0ea5e9', 'System'),
  action('explorer',    'File Explorer', 'program', 'explorer.exe',          'FolderOpen', '#eab308', 'System'),
  action('terminal',    'Terminal',      'program', 'wt.exe',                'Terminal',   '#0f172a', 'Dev',
         'Opens Windows Terminal'),
  action('task-mgr',    'Task Manager',  'program', 'taskmgr.exe',           'Activity',   '#dc2626', 'System'),
  action('settings',    'Windows Settings', 'program', 'ms-settings:',       'Settings',   '#3b82f6', 'System'),

  // ── Folders / Paths (use expression-engine built-ins at run time) ────
  action('downloads',   'Downloads',     'folder',  '{{_downloads}}',        'Download',   '#10b981', 'System'),
  action('desktop',     'Desktop',       'folder',  '{{_desktop}}',          'Monitor',    '#6366f1', 'System'),
  action('documents',   'Documents',     'folder',  '{{_documents}}',        'FolderOpen', '#f59e0b', 'System'),

  // ── Scripts / quick utilities ────────────────────────────────────────
  action('lock-screen', 'Lock Screen',   'script',  'rundll32.exe user32.dll,LockWorkStation', 'Lock', '#475569', 'System'),
  action('sleep',       'Sleep',         'script',  'rundll32.exe powrprof.dll,SetSuspendState 0,1,0', 'Moon', '#8b5cf6', 'System'),
]

export const TEMPLATE_CATEGORIES: TileTemplate['category'][] = [
  'Web', 'Dev', 'Design', 'Comms', 'Productivity', 'System',
]
