// ---------------------------------------------------------------------------
// FrostDeck  -  Page Template Dialog  (Enhanced)
// ---------------------------------------------------------------------------

import { useState, useCallback, useMemo } from 'react'
import {
  FileText,
  Code2,
  Server,
  Search,
  Sun,
  Focus,
  Video,
  LayoutDashboard,
  MonitorSmartphone,
  HardDrive,
  Shield,
  Wrench,
  Palette,
  Radio,
  TrendingUp,
  Calculator,
  Database,
  Network,
} from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/Dialog'
import type { TileType, TileSize, IconConfig } from '@/types'

// ---------------------------------------------------------------------------
// Template types
// ---------------------------------------------------------------------------

interface TemplateTile {
  name: string
  type: TileType
  description: string
  icon: IconConfig
  size: TileSize
  color: string
  config: Record<string, unknown>
}

type TemplateCategory = 'all' | 'productivity' | 'development' | 'system' | 'media' | 'business'

interface PageTemplate {
  id: string
  name: string
  description: string
  icon: React.ReactNode
  category: TemplateCategory
  tiles: TemplateTile[]
}

// ---------------------------------------------------------------------------
// Category definitions
// ---------------------------------------------------------------------------

const CATEGORIES: { id: TemplateCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'productivity', label: 'Productivity' },
  { id: 'development', label: 'Development' },
  { id: 'system', label: 'System' },
  { id: 'media', label: 'Media' },
  { id: 'business', label: 'Business' },
]

// ---------------------------------------------------------------------------
// Template definitions  (16 templates)
// ---------------------------------------------------------------------------

const PAGE_TEMPLATES: PageTemplate[] = [
  // -----------------------------------------------------------------------
  // Meta
  // -----------------------------------------------------------------------
  {
    id: 'blank',
    name: 'Blank',
    description: 'Empty page with no tiles',
    icon: <FileText className="h-5 w-5" />,
    category: 'all',
    tiles: [],
  },

  // -----------------------------------------------------------------------
  // Productivity  (4)
  // -----------------------------------------------------------------------
  {
    id: 'morning-routine',
    name: 'Morning Routine',
    description: 'Clock, Weather, Email, Calendar, Notes & News',
    icon: <Sun className="h-5 w-5" />,
    category: 'productivity',
    tiles: [
      {
        name: 'Clock',
        type: 'widget-clock',
        description: 'Current time & date',
        icon: { type: 'lucide', value: 'Clock' },
        size: '2x1',
        color: '#6366f1',
        config: {},
      },
      {
        name: 'Weather',
        type: 'widget-weather',
        description: 'Current weather conditions',
        icon: { type: 'lucide', value: 'CloudSun' },
        size: '2x1',
        color: '#0ea5e9',
        config: {},
      },
      {
        name: 'Gmail',
        type: 'web-link',
        description: 'Open Gmail inbox',
        icon: { type: 'lucide', value: 'Mail' },
        size: '1x1',
        color: '#ef4444',
        config: { target: 'https://mail.google.com' },
      },
      {
        name: 'Calendar',
        type: 'web-link',
        description: 'Google Calendar',
        icon: { type: 'lucide', value: 'Calendar' },
        size: '1x1',
        color: '#14b8a6',
        config: { target: 'https://calendar.google.com' },
      },
      {
        name: 'Notes',
        type: 'widget-notes',
        description: 'Quick notes',
        icon: { type: 'lucide', value: 'StickyNote' },
        size: '2x1',
        color: '#eab308',
        config: { notesContent: '' },
      },
      {
        name: 'News',
        type: 'web-link',
        description: 'Google News RSS feed',
        icon: { type: 'lucide', value: 'Newspaper' },
        size: '1x1',
        color: '#8b5cf6',
        config: { target: 'https://news.google.com' },
      },
    ],
  },
  {
    id: 'focus-mode',
    name: 'Focus Mode',
    description: 'Pomodoro timer, Notes, Spotify & DND',
    icon: <Focus className="h-5 w-5" />,
    category: 'productivity',
    tiles: [
      {
        name: 'Pomodoro Timer',
        type: 'widget-countdown',
        description: '25-minute focus timer',
        icon: { type: 'lucide', value: 'Timer' },
        size: '2x1',
        color: '#ef4444',
        config: { durationMinutes: 25 },
      },
      {
        name: 'Notes',
        type: 'widget-notes',
        description: 'Focus session notes',
        icon: { type: 'lucide', value: 'StickyNote' },
        size: '2x1',
        color: '#eab308',
        config: { notesContent: '' },
      },
      {
        name: 'Spotify',
        type: 'web-link',
        description: 'Open Spotify Web Player',
        icon: { type: 'lucide', value: 'Music' },
        size: '1x1',
        color: '#22c55e',
        config: { target: 'https://open.spotify.com' },
      },
      {
        name: 'Do Not Disturb',
        type: 'system-action',
        description: 'Toggle Focus Assist',
        icon: { type: 'lucide', value: 'BellOff' },
        size: '1x1',
        color: '#6366f1',
        config: { target: 'ms-settings:quiethours' },
      },
    ],
  },
  {
    id: 'meeting-prep',
    name: 'Meeting Prep',
    description: 'Zoom, Meet, Notes, Calendar & Screen Share',
    icon: <Video className="h-5 w-5" />,
    category: 'productivity',
    tiles: [
      {
        name: 'Zoom',
        type: 'program',
        description: 'Launch Zoom',
        icon: { type: 'lucide', value: 'Video' },
        size: '1x1',
        color: '#2563eb',
        config: { target: 'zoom' },
      },
      {
        name: 'Google Meet',
        type: 'web-link',
        description: 'Open Google Meet',
        icon: { type: 'lucide', value: 'VideoIcon' },
        size: '1x1',
        color: '#059669',
        config: { target: 'https://meet.google.com' },
      },
      {
        name: 'Notes',
        type: 'widget-notes',
        description: 'Meeting notes & agenda',
        icon: { type: 'lucide', value: 'StickyNote' },
        size: '2x1',
        color: '#eab308',
        config: { notesContent: '' },
      },
      {
        name: 'Calendar',
        type: 'web-link',
        description: 'Google Calendar',
        icon: { type: 'lucide', value: 'Calendar' },
        size: '1x1',
        color: '#14b8a6',
        config: { target: 'https://calendar.google.com' },
      },
      {
        name: 'Screen Share',
        type: 'system-action',
        description: 'Windows screen sharing',
        icon: { type: 'lucide', value: 'ScreenShare' },
        size: '1x1',
        color: '#7c3aed',
        config: { target: 'ms-screenclip:' },
      },
      {
        name: 'Mute Mic',
        type: 'system-action',
        description: 'Toggle microphone mute',
        icon: { type: 'lucide', value: 'MicOff' },
        size: '1x1',
        color: '#dc2626',
        config: { target: 'ms-settings:sound' },
      },
    ],
  },
  {
    id: 'project-dashboard',
    name: 'Project Dashboard',
    description: 'Clock, GitHub, Jira, Slack, VS Code & Monitor',
    icon: <LayoutDashboard className="h-5 w-5" />,
    category: 'productivity',
    tiles: [
      {
        name: 'Clock',
        type: 'widget-clock',
        description: 'Current time',
        icon: { type: 'lucide', value: 'Clock' },
        size: '2x1',
        color: '#6366f1',
        config: {},
      },
      {
        name: 'GitHub',
        type: 'web-link',
        description: 'Open GitHub',
        icon: { type: 'lucide', value: 'Github' },
        size: '1x1',
        color: '#0f172a',
        config: { target: 'https://github.com' },
      },
      {
        name: 'Jira',
        type: 'web-link',
        description: 'Open Jira board',
        icon: { type: 'lucide', value: 'KanbanSquare' },
        size: '1x1',
        color: '#2563eb',
        config: { target: 'https://jira.atlassian.com' },
      },
      {
        name: 'Slack',
        type: 'web-link',
        description: 'Open Slack',
        icon: { type: 'lucide', value: 'MessageSquare' },
        size: '1x1',
        color: '#7c3aed',
        config: { target: 'https://app.slack.com' },
      },
      {
        name: 'VS Code',
        type: 'program',
        description: 'Open Visual Studio Code',
        icon: { type: 'lucide', value: 'Code2' },
        size: '1x1',
        color: '#3b82f6',
        config: { target: 'code' },
      },
      {
        name: 'Notes',
        type: 'widget-notes',
        description: 'Project notes',
        icon: { type: 'lucide', value: 'StickyNote' },
        size: '2x1',
        color: '#eab308',
        config: { notesContent: '' },
      },
      {
        name: 'System Monitor',
        type: 'widget-system',
        description: 'CPU & Memory usage',
        icon: { type: 'lucide', value: 'Activity' },
        size: '2x1',
        color: '#22c55e',
        config: {},
      },
    ],
  },

  // -----------------------------------------------------------------------
  // Development  (4)
  // -----------------------------------------------------------------------
  {
    id: 'frontend-dev',
    name: 'Frontend Dev',
    description: 'VS Code, Chrome, localhost, Terminal & GitHub',
    icon: <Code2 className="h-5 w-5" />,
    category: 'development',
    tiles: [
      {
        name: 'VS Code',
        type: 'program',
        description: 'Open Visual Studio Code',
        icon: { type: 'lucide', value: 'Code2' },
        size: '1x1',
        color: '#3b82f6',
        config: { target: 'code' },
      },
      {
        name: 'Chrome',
        type: 'program',
        description: 'Open Google Chrome',
        icon: { type: 'lucide', value: 'Chrome' },
        size: '1x1',
        color: '#eab308',
        config: { target: 'chrome' },
      },
      {
        name: 'localhost:3000',
        type: 'web-link',
        description: 'React / Next dev server',
        icon: { type: 'lucide', value: 'Globe' },
        size: '1x1',
        color: '#22c55e',
        config: { target: 'http://localhost:3000' },
      },
      {
        name: 'localhost:5173',
        type: 'web-link',
        description: 'Vite dev server',
        icon: { type: 'lucide', value: 'Zap' },
        size: '1x1',
        color: '#a855f7',
        config: { target: 'http://localhost:5173' },
      },
      {
        name: 'Terminal',
        type: 'program',
        description: 'Open terminal',
        icon: { type: 'lucide', value: 'Terminal' },
        size: '1x1',
        color: '#1e293b',
        config: { target: 'wt' },
      },
      {
        name: 'npm start',
        type: 'cli-command',
        description: 'Run npm start',
        icon: { type: 'lucide', value: 'Play' },
        size: '1x1',
        color: '#ef4444',
        config: { target: 'npm start' },
      },
      {
        name: 'GitHub',
        type: 'web-link',
        description: 'Open GitHub',
        icon: { type: 'lucide', value: 'Github' },
        size: '1x1',
        color: '#0f172a',
        config: { target: 'https://github.com' },
      },
    ],
  },
  {
    id: 'backend-dev',
    name: 'Backend Dev',
    description: 'VS Code, Postman, Database, Docker & SSH',
    icon: <Server className="h-5 w-5" />,
    category: 'development',
    tiles: [
      {
        name: 'VS Code',
        type: 'program',
        description: 'Open Visual Studio Code',
        icon: { type: 'lucide', value: 'Code2' },
        size: '1x1',
        color: '#3b82f6',
        config: { target: 'code' },
      },
      {
        name: 'Postman',
        type: 'program',
        description: 'Open Postman API client',
        icon: { type: 'lucide', value: 'Send' },
        size: '1x1',
        color: '#f97316',
        config: { target: 'postman' },
      },
      {
        name: 'Database',
        type: 'program',
        description: 'Open database client',
        icon: { type: 'lucide', value: 'Database' },
        size: '1x1',
        color: '#0ea5e9',
        config: { target: 'dbeaver' },
      },
      {
        name: 'Docker Desktop',
        type: 'program',
        description: 'Open Docker Desktop',
        icon: { type: 'lucide', value: 'Container' },
        size: '1x1',
        color: '#2563eb',
        config: { target: 'docker' },
      },
      {
        name: 'Terminal',
        type: 'program',
        description: 'Open terminal',
        icon: { type: 'lucide', value: 'Terminal' },
        size: '1x1',
        color: '#1e293b',
        config: { target: 'wt' },
      },
      {
        name: 'SSH Session',
        type: 'cli-command',
        description: 'Start SSH connection',
        icon: { type: 'lucide', value: 'KeyRound' },
        size: '1x1',
        color: '#059669',
        config: { target: 'ssh user@host' },
      },
      {
        name: 'Logs',
        type: 'cli-command',
        description: 'Tail application logs',
        icon: { type: 'lucide', value: 'ScrollText' },
        size: '1x1',
        color: '#64748b',
        config: { target: 'docker logs -f app' },
      },
    ],
  },
  {
    id: 'devops',
    name: 'DevOps',
    description: 'Terminal, Docker, AWS, Grafana & Jenkins',
    icon: <HardDrive className="h-5 w-5" />,
    category: 'development',
    tiles: [
      {
        name: 'Terminal',
        type: 'program',
        description: 'Open terminal',
        icon: { type: 'lucide', value: 'Terminal' },
        size: '1x1',
        color: '#1e293b',
        config: { target: 'wt' },
      },
      {
        name: 'Docker Desktop',
        type: 'program',
        description: 'Open Docker Desktop',
        icon: { type: 'lucide', value: 'Container' },
        size: '1x1',
        color: '#2563eb',
        config: { target: 'docker' },
      },
      {
        name: 'AWS Console',
        type: 'web-link',
        description: 'Open AWS Console',
        icon: { type: 'lucide', value: 'Cloud' },
        size: '1x1',
        color: '#f97316',
        config: { target: 'https://console.aws.amazon.com' },
      },
      {
        name: 'Grafana',
        type: 'web-link',
        description: 'Open Grafana dashboards',
        icon: { type: 'lucide', value: 'BarChart3' },
        size: '1x1',
        color: '#f97316',
        config: { target: 'http://localhost:3000' },
      },
      {
        name: 'Jenkins',
        type: 'web-link',
        description: 'Open Jenkins CI',
        icon: { type: 'lucide', value: 'Cog' },
        size: '1x1',
        color: '#dc2626',
        config: { target: 'http://localhost:8080' },
      },
      {
        name: 'System Monitor',
        type: 'widget-system',
        description: 'CPU & Memory usage',
        icon: { type: 'lucide', value: 'Activity' },
        size: '2x1',
        color: '#22c55e',
        config: {},
      },
      {
        name: 'SSH Session',
        type: 'cli-command',
        description: 'Start SSH connection',
        icon: { type: 'lucide', value: 'KeyRound' },
        size: '1x1',
        color: '#059669',
        config: { target: 'ssh user@host' },
      },
    ],
  },
  {
    id: 'database-admin',
    name: 'Database Admin',
    description: 'pgAdmin, MySQL, MongoDB, Terminal & Backup',
    icon: <Database className="h-5 w-5" />,
    category: 'development',
    tiles: [
      {
        name: 'pgAdmin',
        type: 'program',
        description: 'Open pgAdmin for PostgreSQL',
        icon: { type: 'lucide', value: 'Database' },
        size: '1x1',
        color: '#3b82f6',
        config: { target: 'pgAdmin4' },
      },
      {
        name: 'MySQL Workbench',
        type: 'program',
        description: 'Open MySQL Workbench',
        icon: { type: 'lucide', value: 'Database' },
        size: '1x1',
        color: '#0ea5e9',
        config: { target: 'MySQLWorkbench' },
      },
      {
        name: 'MongoDB Compass',
        type: 'program',
        description: 'Open MongoDB Compass',
        icon: { type: 'lucide', value: 'Database' },
        size: '1x1',
        color: '#22c55e',
        config: { target: 'MongoDBCompass' },
      },
      {
        name: 'Terminal',
        type: 'program',
        description: 'Open terminal',
        icon: { type: 'lucide', value: 'Terminal' },
        size: '1x1',
        color: '#1e293b',
        config: { target: 'wt' },
      },
      {
        name: 'SQL Snippet',
        type: 'snippet',
        description: 'Common SQL queries',
        icon: { type: 'lucide', value: 'FileCode' },
        size: '1x1',
        color: '#8b5cf6',
        config: { target: 'SELECT * FROM table LIMIT 100;' },
      },
      {
        name: 'Backup Script',
        type: 'script',
        description: 'Run database backup',
        icon: { type: 'lucide', value: 'HardDriveDownload' },
        size: '1x1',
        color: '#f97316',
        config: { target: 'pg_dump -h localhost -U postgres mydb > backup.sql' },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // System  (4)
  // -----------------------------------------------------------------------
  {
    id: 'system-monitor',
    name: 'System Monitor',
    description: 'System widget, Task Manager, Disk & Network',
    icon: <MonitorSmartphone className="h-5 w-5" />,
    category: 'system',
    tiles: [
      {
        name: 'System Monitor',
        type: 'widget-system',
        description: 'CPU, Memory & Disk usage',
        icon: { type: 'lucide', value: 'Activity' },
        size: '2x1',
        color: '#22c55e',
        config: {},
      },
      {
        name: 'Task Manager',
        type: 'program',
        description: 'Open Task Manager',
        icon: { type: 'lucide', value: 'ListChecks' },
        size: '1x1',
        color: '#ef4444',
        config: { target: 'taskmgr' },
      },
      {
        name: 'Disk Cleanup',
        type: 'program',
        description: 'Open Disk Cleanup',
        icon: { type: 'lucide', value: 'HardDrive' },
        size: '1x1',
        color: '#64748b',
        config: { target: 'cleanmgr' },
      },
      {
        name: 'Network Monitor',
        type: 'program',
        description: 'Resource Monitor - Network',
        icon: { type: 'lucide', value: 'Wifi' },
        size: '1x1',
        color: '#0ea5e9',
        config: { target: 'resmon' },
      },
      {
        name: 'Event Viewer',
        type: 'program',
        description: 'Open Event Viewer',
        icon: { type: 'lucide', value: 'FileWarning' },
        size: '1x1',
        color: '#f97316',
        config: { target: 'eventvwr' },
      },
      {
        name: 'Services',
        type: 'program',
        description: 'Open Services manager',
        icon: { type: 'lucide', value: 'Cog' },
        size: '1x1',
        color: '#7c3aed',
        config: { target: 'services.msc' },
      },
    ],
  },
  {
    id: 'network-tools',
    name: 'Network Tools',
    description: 'Browser, Ping, nslookup, ipconfig & VPN',
    icon: <Network className="h-5 w-5" />,
    category: 'system',
    tiles: [
      {
        name: 'Browser',
        type: 'program',
        description: 'Open default browser',
        icon: { type: 'lucide', value: 'Globe' },
        size: '1x1',
        color: '#3b82f6',
        config: { target: 'msedge' },
      },
      {
        name: 'Ping Test',
        type: 'cli-command',
        description: 'Ping 8.8.8.8',
        icon: { type: 'lucide', value: 'Radio' },
        size: '1x1',
        color: '#22c55e',
        config: { target: 'ping 8.8.8.8 -n 4' },
      },
      {
        name: 'DNS Lookup',
        type: 'cli-command',
        description: 'Run nslookup',
        icon: { type: 'lucide', value: 'Search' },
        size: '1x1',
        color: '#0ea5e9',
        config: { target: 'nslookup google.com' },
      },
      {
        name: 'IP Config',
        type: 'cli-command',
        description: 'Show IP configuration',
        icon: { type: 'lucide', value: 'Network' },
        size: '1x1',
        color: '#f97316',
        config: { target: 'ipconfig /all' },
      },
      {
        name: 'Wireshark',
        type: 'program',
        description: 'Open Wireshark',
        icon: { type: 'lucide', value: 'Scan' },
        size: '1x1',
        color: '#2563eb',
        config: { target: 'wireshark' },
      },
      {
        name: 'VPN',
        type: 'system-action',
        description: 'Open VPN settings',
        icon: { type: 'lucide', value: 'ShieldCheck' },
        size: '1x1',
        color: '#059669',
        config: { target: 'ms-settings:network-vpn' },
      },
    ],
  },
  {
    id: 'security',
    name: 'Security',
    description: 'Password Manager, VPN, Firewall & Encryption',
    icon: <Shield className="h-5 w-5" />,
    category: 'system',
    tiles: [
      {
        name: 'Password Manager',
        type: 'program',
        description: 'Open password manager',
        icon: { type: 'lucide', value: 'KeyRound' },
        size: '1x1',
        color: '#3b82f6',
        config: { target: 'keepass' },
      },
      {
        name: 'VPN',
        type: 'system-action',
        description: 'Open VPN settings',
        icon: { type: 'lucide', value: 'ShieldCheck' },
        size: '1x1',
        color: '#059669',
        config: { target: 'ms-settings:network-vpn' },
      },
      {
        name: 'Firewall',
        type: 'program',
        description: 'Windows Defender Firewall',
        icon: { type: 'lucide', value: 'Flame' },
        size: '1x1',
        color: '#f97316',
        config: { target: 'wf.msc' },
      },
      {
        name: 'Windows Security',
        type: 'program',
        description: 'Open Windows Security',
        icon: { type: 'lucide', value: 'ShieldAlert' },
        size: '1x1',
        color: '#22c55e',
        config: { target: 'windowsdefender:' },
      },
      {
        name: 'Encryption',
        type: 'program',
        description: 'BitLocker Drive Encryption',
        icon: { type: 'lucide', value: 'Lock' },
        size: '1x1',
        color: '#7c3aed',
        config: { target: 'manage-bde' },
      },
      {
        name: 'Credential Manager',
        type: 'program',
        description: 'Windows Credential Manager',
        icon: { type: 'lucide', value: 'KeySquare' },
        size: '1x1',
        color: '#1e293b',
        config: { target: 'control /name Microsoft.CredentialManager' },
      },
    ],
  },
  {
    id: 'maintenance',
    name: 'Maintenance',
    description: 'Disk Cleanup, Updates, Defrag & Backup',
    icon: <Wrench className="h-5 w-5" />,
    category: 'system',
    tiles: [
      {
        name: 'Disk Cleanup',
        type: 'program',
        description: 'Open Disk Cleanup',
        icon: { type: 'lucide', value: 'HardDrive' },
        size: '1x1',
        color: '#64748b',
        config: { target: 'cleanmgr' },
      },
      {
        name: 'Windows Update',
        type: 'system-action',
        description: 'Open Windows Update settings',
        icon: { type: 'lucide', value: 'Download' },
        size: '1x1',
        color: '#3b82f6',
        config: { target: 'ms-settings:windowsupdate' },
      },
      {
        name: 'Defragment',
        type: 'program',
        description: 'Optimize Drives',
        icon: { type: 'lucide', value: 'Layers' },
        size: '1x1',
        color: '#0ea5e9',
        config: { target: 'dfrgui' },
      },
      {
        name: 'Clear Temp',
        type: 'script',
        description: 'Clean temporary files',
        icon: { type: 'lucide', value: 'Trash2' },
        size: '1x1',
        color: '#ef4444',
        config: { target: 'del /q/f/s %TEMP%\\*' },
      },
      {
        name: 'Backup',
        type: 'system-action',
        description: 'Open Backup settings',
        icon: { type: 'lucide', value: 'FolderArchive' },
        size: '1x1',
        color: '#22c55e',
        config: { target: 'ms-settings:backup' },
      },
      {
        name: 'System Restore',
        type: 'program',
        description: 'Open System Restore',
        icon: { type: 'lucide', value: 'RotateCcw' },
        size: '1x1',
        color: '#7c3aed',
        config: { target: 'rstrui' },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // Media & Creative  (2)
  // -----------------------------------------------------------------------
  {
    id: 'content-creation',
    name: 'Content Creation',
    description: 'Photoshop, Premiere, OBS, YouTube & Canva',
    icon: <Palette className="h-5 w-5" />,
    category: 'media',
    tiles: [
      {
        name: 'Photoshop',
        type: 'program',
        description: 'Open Adobe Photoshop',
        icon: { type: 'lucide', value: 'Image' },
        size: '1x1',
        color: '#2563eb',
        config: { target: 'photoshop' },
      },
      {
        name: 'Premiere Pro',
        type: 'program',
        description: 'Open Adobe Premiere Pro',
        icon: { type: 'lucide', value: 'Film' },
        size: '1x1',
        color: '#7c3aed',
        config: { target: 'premiere' },
      },
      {
        name: 'OBS Studio',
        type: 'program',
        description: 'Open OBS Studio',
        icon: { type: 'lucide', value: 'Camera' },
        size: '1x1',
        color: '#1e293b',
        config: { target: 'obs64' },
      },
      {
        name: 'YouTube Studio',
        type: 'web-link',
        description: 'Open YouTube Studio',
        icon: { type: 'lucide', value: 'Youtube' },
        size: '1x1',
        color: '#ef4444',
        config: { target: 'https://studio.youtube.com' },
      },
      {
        name: 'Canva',
        type: 'web-link',
        description: 'Open Canva design tool',
        icon: { type: 'lucide', value: 'PenTool' },
        size: '1x1',
        color: '#0ea5e9',
        config: { target: 'https://www.canva.com' },
      },
      {
        name: 'Notes',
        type: 'widget-notes',
        description: 'Content ideas & scripts',
        icon: { type: 'lucide', value: 'StickyNote' },
        size: '2x1',
        color: '#eab308',
        config: { notesContent: '' },
      },
    ],
  },
  {
    id: 'streaming-setup',
    name: 'Streaming Setup',
    description: 'OBS, Stream Deck, Chat, Music & Alerts',
    icon: <Radio className="h-5 w-5" />,
    category: 'media',
    tiles: [
      {
        name: 'OBS Studio',
        type: 'program',
        description: 'Open OBS Studio',
        icon: { type: 'lucide', value: 'Camera' },
        size: '1x1',
        color: '#1e293b',
        config: { target: 'obs64' },
      },
      {
        name: 'Stream Deck',
        type: 'program',
        description: 'Open Stream Deck software',
        icon: { type: 'lucide', value: 'LayoutGrid' },
        size: '1x1',
        color: '#7c3aed',
        config: { target: 'StreamDeck' },
      },
      {
        name: 'Twitch Chat',
        type: 'web-link',
        description: 'Open Twitch chat popout',
        icon: { type: 'lucide', value: 'MessageCircle' },
        size: '1x1',
        color: '#9333ea',
        config: { target: 'https://www.twitch.tv/popout/chat' },
      },
      {
        name: 'Spotify',
        type: 'web-link',
        description: 'Open Spotify for music',
        icon: { type: 'lucide', value: 'Music' },
        size: '1x1',
        color: '#22c55e',
        config: { target: 'https://open.spotify.com' },
      },
      {
        name: 'Stream Alerts',
        type: 'web-link',
        description: 'Open StreamElements',
        icon: { type: 'lucide', value: 'Bell' },
        size: '1x1',
        color: '#f97316',
        config: { target: 'https://streamelements.com/dashboard' },
      },
      {
        name: 'Start Stream',
        type: 'cli-command',
        description: 'OBS scene: Go Live',
        icon: { type: 'lucide', value: 'Play' },
        size: '1x1',
        color: '#ef4444',
        config: { target: 'obs-cli scene switch "Go Live"' },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // Business  (2)
  // -----------------------------------------------------------------------
  {
    id: 'sales-dashboard',
    name: 'Sales Dashboard',
    description: 'CRM, Email, Calendar, Phone & Spreadsheet',
    icon: <TrendingUp className="h-5 w-5" />,
    category: 'business',
    tiles: [
      {
        name: 'CRM',
        type: 'web-link',
        description: 'Open Salesforce / HubSpot',
        icon: { type: 'lucide', value: 'Users' },
        size: '1x1',
        color: '#0ea5e9',
        config: { target: 'https://app.hubspot.com' },
      },
      {
        name: 'Email',
        type: 'web-link',
        description: 'Open email inbox',
        icon: { type: 'lucide', value: 'Mail' },
        size: '1x1',
        color: '#ef4444',
        config: { target: 'https://mail.google.com' },
      },
      {
        name: 'Calendar',
        type: 'web-link',
        description: 'Open calendar',
        icon: { type: 'lucide', value: 'Calendar' },
        size: '1x1',
        color: '#14b8a6',
        config: { target: 'https://calendar.google.com' },
      },
      {
        name: 'Phone',
        type: 'web-link',
        description: 'Open dialer / Aircall',
        icon: { type: 'lucide', value: 'Phone' },
        size: '1x1',
        color: '#22c55e',
        config: { target: 'https://app.aircall.io' },
      },
      {
        name: 'Notes',
        type: 'widget-notes',
        description: 'Call notes & follow-ups',
        icon: { type: 'lucide', value: 'StickyNote' },
        size: '2x1',
        color: '#eab308',
        config: { notesContent: '' },
      },
      {
        name: 'Spreadsheet',
        type: 'web-link',
        description: 'Open Google Sheets',
        icon: { type: 'lucide', value: 'Table' },
        size: '1x1',
        color: '#22c55e',
        config: { target: 'https://sheets.google.com' },
      },
    ],
  },
  {
    id: 'finance',
    name: 'Finance',
    description: 'Calculator, Spreadsheet, Banking & Invoice',
    icon: <Calculator className="h-5 w-5" />,
    category: 'business',
    tiles: [
      {
        name: 'Calculator',
        type: 'program',
        description: 'Open Calculator',
        icon: { type: 'lucide', value: 'Calculator' },
        size: '1x1',
        color: '#64748b',
        config: { target: 'calc' },
      },
      {
        name: 'Spreadsheet',
        type: 'web-link',
        description: 'Open Google Sheets',
        icon: { type: 'lucide', value: 'Table' },
        size: '1x1',
        color: '#22c55e',
        config: { target: 'https://sheets.google.com' },
      },
      {
        name: 'Banking',
        type: 'web-link',
        description: 'Online banking portal',
        icon: { type: 'lucide', value: 'Landmark' },
        size: '1x1',
        color: '#1e293b',
        config: { target: 'https://bank.example.com' },
      },
      {
        name: 'Invoicing',
        type: 'web-link',
        description: 'Open invoice tool',
        icon: { type: 'lucide', value: 'Receipt' },
        size: '1x1',
        color: '#3b82f6',
        config: { target: 'https://invoice.zoho.com' },
      },
      {
        name: 'Clock',
        type: 'widget-clock',
        description: 'Current time',
        icon: { type: 'lucide', value: 'Clock' },
        size: '2x1',
        color: '#6366f1',
        config: {},
      },
      {
        name: 'Notes',
        type: 'widget-notes',
        description: 'Financial notes',
        icon: { type: 'lucide', value: 'StickyNote' },
        size: '2x1',
        color: '#eab308',
        config: { notesContent: '' },
      },
    ],
  },
]

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface PageTemplateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelectTemplate: (template: PageTemplate) => void
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function PageTemplateDialog({ open, onOpenChange, onSelectTemplate }: PageTemplateDialogProps) {
  const [activeCategory, setActiveCategory] = useState<TemplateCategory>('all')
  const [searchQuery, setSearchQuery] = useState('')

  const handleSelect = useCallback(
    (template: PageTemplate) => {
      onSelectTemplate(template)
      onOpenChange(false)
    },
    [onSelectTemplate, onOpenChange],
  )

  // Reset state when dialog closes
  const handleOpenChange = useCallback(
    (value: boolean) => {
      if (!value) {
        setActiveCategory('all')
        setSearchQuery('')
      }
      onOpenChange(value)
    },
    [onOpenChange],
  )

  // Filter templates by category and search query
  const filteredTemplates = useMemo(() => {
    let templates = PAGE_TEMPLATES

    // Category filter (blank shows in all categories)
    if (activeCategory !== 'all') {
      templates = templates.filter(
        (t) => t.category === activeCategory || t.id === 'blank',
      )
    }

    // Search filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      templates = templates.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.tiles.some((tile) => tile.name.toLowerCase().includes(q)),
      )
    }

    return templates
  }, [activeCategory, searchQuery])

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-w-[760px] flex-col gap-4 p-0">
        <header className="flex flex-col gap-3 pl-8 pr-6 pt-6">
          <DialogTitle>New page</DialogTitle>
          <label className="fr-field">
            <Search className="fr-icon" />
            <span className="fr-hidden-text">Find a template</span>
            <input
              placeholder="Find a template"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </label>
          <div className="fr-tabs self-start" role="group" aria-label="Kind of template">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                className="fr-tab"
                aria-pressed={activeCategory === cat.id}
                onClick={() => setActiveCategory(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto border-t border-line p-5">
          {filteredTemplates.length === 0 ? (
            <div className="fr-empty">
              <Search className="fr-icon" aria-hidden />
              <h3>No template found</h3>
              <p>Try another word, or start with a blank page.</p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              {filteredTemplates.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => handleSelect(template)}
                  className="deck-tile flex cursor-pointer flex-col gap-2 p-4 text-left"
                >
                  <span className="flex items-center gap-2.5 text-text-2">
                    {template.icon}
                    <span className="truncate font-medium text-text">{template.name}</span>
                  </span>
                  <span className="line-clamp-2 text-small text-text-2">{template.description}</span>
                  <span className="mt-auto text-small text-text-3">
                    {template.tiles.length === 0
                      ? 'No tiles'
                      : `${template.tiles.length} tile${template.tiles.length !== 1 ? 's' : ''}`}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

export type { PageTemplate, TemplateTile }
