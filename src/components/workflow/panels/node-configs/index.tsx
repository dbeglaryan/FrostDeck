// ---------------------------------------------------------------------------
// FrostDeck  -  NodeConfigForm  (maps node types to config components)
// ---------------------------------------------------------------------------

import React, { Suspense } from 'react'

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface NodeConfigFormProps {
  nodeType: string
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

type ConfigProps = { config: Record<string, unknown>; onChange: (key: string, value: unknown) => void }

// ---------------------------------------------------------------------------
// Lazy-load helper for named exports
// ---------------------------------------------------------------------------

function lazyNamed<K extends string>(
  factory: () => Promise<Record<K, React.ComponentType<ConfigProps>>>,
  name: K,
): React.LazyExoticComponent<React.ComponentType<ConfigProps>> {
  return React.lazy(() => factory().then((m) => ({ default: m[name] })))
}

// ---------------------------------------------------------------------------
// Type -> Lazy Component mapping
// ---------------------------------------------------------------------------

const CONFIG_COMPONENTS: Record<string, React.LazyExoticComponent<React.ComponentType<ConfigProps>>> = {
  // Mouse
  'click':       lazyNamed(() => import('./MouseClickConfig'), 'ClickConfig'),
  'mouse-move':  lazyNamed(() => import('./MouseClickConfig'), 'MouseMoveConfig'),
  'scroll':      lazyNamed(() => import('./MouseClickConfig'), 'ScrollConfig'),

  // Keyboard
  'type-text':   lazyNamed(() => import('./KeyboardConfig'), 'TypeTextConfig'),
  'send-keys':   lazyNamed(() => import('./KeyboardConfig'), 'SendKeysConfig'),

  // Timing
  'wait':        lazyNamed(() => import('./TimingConfig'), 'WaitConfig'),
  'wait-random': lazyNamed(() => import('./TimingConfig'), 'WaitRandomConfig'),

  // Flow Control
  'if-else':     lazyNamed(() => import('./FlowControlConfig'), 'IfElseConfig'),
  'loop':        lazyNamed(() => import('./FlowControlConfig'), 'LoopConfig'),
  'try-catch':   lazyNamed(() => import('./FlowControlConfig'), 'TryCatchConfig'),
  'switch-case': lazyNamed(() => import('./FlowControlConfig'), 'SwitchCaseConfig'),
  'parallel':    lazyNamed(() => import('./FlowControlConfig'), 'ParallelConfig'),
  'merge':       lazyNamed(() => import('./FlowControlConfig'), 'MergeConfig'),

  // System
  'open-program':    lazyNamed(() => import('./SystemConfig'), 'OpenProgramConfig'),
  'open-url':        lazyNamed(() => import('./SystemConfig'), 'OpenUrlConfig'),
  'run-script':      lazyNamed(() => import('./SystemConfig'), 'RunScriptConfig'),
  'clipboard-copy':  lazyNamed(() => import('./SystemConfig'), 'ClipboardCopyConfig'),
  'clipboard-paste': lazyNamed(() => import('./SystemConfig'), 'ClipboardPasteConfig'),

  // Data
  'set-variable':   lazyNamed(() => import('./DataConfig'), 'SetVariableConfig'),
  'transform-data': lazyNamed(() => import('./DataConfig'), 'TransformDataConfig'),
  'parse-json':     lazyNamed(() => import('./DataConfig'), 'ParseJsonConfig'),

  // Network
  'http-request': lazyNamed(() => import('./NetworkConfig'), 'HttpRequestConfig'),
  'webhook-send': lazyNamed(() => import('./NetworkConfig'), 'WebhookSendConfig'),

  // File
  'read-file':  lazyNamed(() => import('./FileConfig'), 'ReadFileConfig'),
  'write-file': lazyNamed(() => import('./FileConfig'), 'WriteFileConfig'),
  'copy-file':  lazyNamed(() => import('./FileConfig'), 'CopyFileConfig'),

  // Output
  'notification': lazyNamed(() => import('./OutputConfig'), 'NotificationConfig'),
  'log-output':   lazyNamed(() => import('./OutputConfig'), 'LogOutputConfig'),
  'write-output': lazyNamed(() => import('./OutputConfig'), 'WriteOutputConfig'),

  // Window Management
  'find-window':     lazyNamed(() => import('./WindowConfig'), 'FindWindowConfig'),
  'focus-window':    lazyNamed(() => import('./WindowConfig'), 'FocusWindowConfig'),
  'move-window':     lazyNamed(() => import('./WindowConfig'), 'MoveWindowConfig'),
  'close-window':    lazyNamed(() => import('./WindowConfig'), 'CloseWindowConfig'),
  'wait-for-window': lazyNamed(() => import('./WindowConfig'), 'WaitForWindowConfig'),

  // Triggers
  'schedule-trigger': lazyNamed(() => import('./TriggerConfig'), 'ScheduleTriggerConfig'),
  'webhook-trigger':  lazyNamed(() => import('./TriggerConfig'), 'WebhookTriggerConfig'),
  'manual-trigger':   lazyNamed(() => import('./TriggerConfig'), 'ManualTriggerConfig'),
  'clipboard-change': lazyNamed(() => import('./TriggerConfig'), 'ClipboardChangeTriggerConfig'),

  // Screen & Image
  'screenshot':  lazyNamed(() => import('./ScreenConfig'), 'ScreenshotConfig'),
  'find-image':  lazyNamed(() => import('./ScreenConfig'), 'FindImageConfig'),
  'ocr-read':    lazyNamed(() => import('./ScreenConfig'), 'OCRConfig'),
  'pixel-color': lazyNamed(() => import('./ScreenConfig'), 'PixelColorConfig'),

  // Subworkflow
  'run-workflow': lazyNamed(() => import('./RunWorkflowConfig'), 'RunWorkflowConfig'),

  // Advanced Data
  'regex-extract':   lazyNamed(() => import('./AdvancedDataConfig'), 'RegexExtractConfig'),
  'date-time':       lazyNamed(() => import('./AdvancedDataConfig'), 'DateTimeConfig'),
  'math-expression': lazyNamed(() => import('./AdvancedDataConfig'), 'MathExpressionConfig'),

  // Database / Data Sources
  'sql-query': lazyNamed(() => import('./DatabaseConfig'), 'SQLQueryConfig'),
  'csv-read':  lazyNamed(() => import('./DatabaseConfig'), 'CSVReadConfig'),

  // Email
  'send-email': lazyNamed(() => import('./EmailConfig'), 'SendEmailConfig'),

  // Process / Service Management
  'list-processes': lazyNamed(() => import('./ProcessConfig'), 'ListProcessesConfig'),
  'kill-process':   lazyNamed(() => import('./ProcessConfig'), 'KillProcessConfig'),
  'start-service':  lazyNamed(() => import('./ProcessConfig'), 'StartServiceConfig'),
  'system-info':    lazyNamed(() => import('./ProcessConfig'), 'SystemInfoConfig'),

  // Mouse (drag & hold)
  'drag-drop':  lazyNamed(() => import('./DragDropConfig'), 'DragDropNodeConfig'),
  'click-hold': lazyNamed(() => import('./DragDropConfig'), 'ClickHoldConfig'),

  // File Operations
  'delete-file':   lazyNamed(() => import('./FileOpsConfig'), 'DeleteFileConfig'),
  'move-file':     lazyNamed(() => import('./FileOpsConfig'), 'MoveFileConfig'),
  'list-files':    lazyNamed(() => import('./FileOpsConfig'), 'ListFilesConfig'),
  'zip-files':     lazyNamed(() => import('./FileOpsConfig'), 'ZipFilesConfig'),
  'upload-file':   lazyNamed(() => import('./FileOpsConfig'), 'UploadFileConfig'),
  'download-file': lazyNamed(() => import('./FileOpsConfig'), 'DownloadFileConfig'),

  // CLI / Docker / Git
  'run-cli':      lazyNamed(() => import('./CLINodesConfig'), 'RunCLIConfig'),
  'docker-exec':  lazyNamed(() => import('./CLINodesConfig'), 'DockerExecConfig'),
  'git-command':  lazyNamed(() => import('./CLINodesConfig'), 'GitCommandConfig'),

  // SSH / FTP
  'ssh-exec':    lazyNamed(() => import('./CLINodesConfig'), 'SSHExecConfig'),
  'ftp-transfer': lazyNamed(() => import('./CLINodesConfig'), 'FTPTransferConfig'),

  // Data Utilities
  'json-merge':       lazyNamed(() => import('./CLINodesConfig'), 'JsonMergeConfig'),
  'string-builder':   lazyNamed(() => import('./CLINodesConfig'), 'StringBuilderConfig'),

  // Conditional Wait
  'conditional-wait': lazyNamed(() => import('./CLINodesConfig'), 'ConditionalWaitConfig'),

  // Macro Playback
  'run-macro': lazyNamed(() => import('./MacroConfig'), 'RunMacroConfig'),

  // Text & Data Processing
  'text-case-convert': lazyNamed(() => import('./TextDataConfig'), 'TextCaseConvertConfig'),
  'text-split':        lazyNamed(() => import('./TextDataConfig'), 'TextSplitConfig'),
  'text-replace':      lazyNamed(() => import('./TextDataConfig'), 'TextReplaceConfig'),
  'url-encode-decode': lazyNamed(() => import('./TextDataConfig'), 'UrlEncodeDecodeConfig'),
  'hash-generate':     lazyNamed(() => import('./TextDataConfig'), 'HashGenerateConfig'),
  'array-operations':  lazyNamed(() => import('./TextDataConfig'), 'ArrayOperationsConfig'),
  'object-operations': lazyNamed(() => import('./TextDataConfig'), 'ObjectOperationsConfig'),
  'type-converter':    lazyNamed(() => import('./TextDataConfig'), 'TypeConverterConfig'),
  'data-validator':    lazyNamed(() => import('./TextDataConfig'), 'DataValidatorConfig'),
  'csv-write':         lazyNamed(() => import('./TextDataConfig'), 'CsvWriteConfig'),

  // API Integrations — Slack
  'slack-send-message': lazyNamed(() => import('./APIIntegrationConfig'), 'SlackSendMessageConfig'),
  'slack-upload-file':  lazyNamed(() => import('./APIIntegrationConfig'), 'SlackUploadFileConfig'),

  // API Integrations — GitHub
  'github-create-issue': lazyNamed(() => import('./APIIntegrationConfig'), 'GitHubCreateIssueConfig'),
  'github-create-pr':    lazyNamed(() => import('./APIIntegrationConfig'), 'GitHubCreatePRConfig'),
  'github-list-issues':  lazyNamed(() => import('./APIIntegrationConfig'), 'GitHubListIssuesConfig'),

  // API Integrations — Google Sheets
  'sheets-read-range':  lazyNamed(() => import('./APIIntegrationConfig'), 'SheetsReadRangeConfig'),
  'sheets-append-row':  lazyNamed(() => import('./APIIntegrationConfig'), 'SheetsAppendRowConfig'),

  // API Integrations — AI
  'ai-chat-completion': lazyNamed(() => import('./APIIntegrationConfig'), 'AIChatCompletionConfig'),
  'jev-decision': lazyNamed(() => import('./JevDecisionConfig'), 'JevDecisionConfig'),

  // API Integrations — Notion
  'notion-create-page':    lazyNamed(() => import('./APIIntegrationConfig'), 'NotionCreatePageConfig'),
  'notion-query-database': lazyNamed(() => import('./APIIntegrationConfig'), 'NotionQueryDatabaseConfig'),

  // Messaging
  'discord-send-message':  lazyNamed(() => import('./MessagingConfig'), 'DiscordSendMessageConfig'),
  'telegram-send-message': lazyNamed(() => import('./MessagingConfig'), 'TelegramSendMessageConfig'),
  'teams-send-message':    lazyNamed(() => import('./MessagingConfig'), 'TeamsSendMessageConfig'),
  'sms-send':              lazyNamed(() => import('./MessagingConfig'), 'SmsSendConfig'),
  'push-notification':     lazyNamed(() => import('./MessagingConfig'), 'PushNotificationConfig'),

  // Cloud Storage
  's3-upload':     lazyNamed(() => import('./CloudStorageConfig'), 'S3UploadConfig'),
  's3-download':   lazyNamed(() => import('./CloudStorageConfig'), 'S3DownloadConfig'),
  's3-list':       lazyNamed(() => import('./CloudStorageConfig'), 'S3ListConfig'),
  'gdrive-upload': lazyNamed(() => import('./CloudStorageConfig'), 'GDriveUploadConfig'),

  // Filesystem Pro Pack
  'create-folder':    lazyNamed(() => import('./FilesystemConfig'), 'CreateFolderConfig'),
  'file-exists':      lazyNamed(() => import('./FilesystemConfig'), 'FileExistsConfig'),
  'file-info':        lazyNamed(() => import('./FilesystemConfig'), 'FileInfoConfig'),
  'rename-file':      lazyNamed(() => import('./FilesystemConfig'), 'RenameFileConfig'),
  'reveal-in-folder': lazyNamed(() => import('./FilesystemConfig'), 'RevealInFolderConfig'),
  'open-folder':      lazyNamed(() => import('./FilesystemConfig'), 'OpenFolderConfig'),
  'open-with':        lazyNamed(() => import('./FilesystemConfig'), 'OpenWithConfig'),
  'trash-file':       lazyNamed(() => import('./FilesystemConfig'), 'TrashFileConfig'),
  'find-files':       lazyNamed(() => import('./FilesystemConfig'), 'FindFilesConfig'),
  'file-hash':        lazyNamed(() => import('./FilesystemConfig'), 'FileHashConfig'),
  'path-expand':      lazyNamed(() => import('./FilesystemConfig'), 'PathExpandConfig'),

  // System Shortcuts
  'system-paths':         lazyNamed(() => import('./SystemShortcutsConfig'), 'SystemPathsConfig'),
  'show-desktop':         lazyNamed(() => import('./SystemShortcutsConfig'), 'ShowDesktopConfig'),
  'lock-screen':          lazyNamed(() => import('./SystemShortcutsConfig'), 'LockScreenConfig'),
  'set-wallpaper':        lazyNamed(() => import('./SystemShortcutsConfig'), 'SetWallpaperConfig'),
  'open-settings':        lazyNamed(() => import('./SystemShortcutsConfig'), 'OpenSettingsConfig'),
  'volume-control':       lazyNamed(() => import('./SystemShortcutsConfig'), 'VolumeControlConfig'),
  'brightness-control':   lazyNamed(() => import('./SystemShortcutsConfig'), 'BrightnessControlConfig'),
  'cpu-memory-snapshot':  lazyNamed(() => import('./SystemShortcutsConfig'), 'CpuMemorySnapshotConfig'),

  // Browser / URL
  'open-url-in':        lazyNamed(() => import('./BrowserConfig'), 'OpenUrlInConfig'),
  'browser-bookmarks':  lazyNamed(() => import('./BrowserConfig'), 'BrowserBookmarksConfig'),
  'tab-control':        lazyNamed(() => import('./BrowserConfig'), 'TabControlConfig'),
  'url-title-lookup':   lazyNamed(() => import('./BrowserConfig'), 'UrlTitleLookupConfig'),
  'get-active-url':     lazyNamed(() => import('./BrowserConfig'), 'GetActiveUrlConfig'),

  // Developer Tools
  'run-npm':            lazyNamed(() => import('./DevToolsConfig'), 'RunNpmConfig'),
  'run-docker-compose': lazyNamed(() => import('./DevToolsConfig'), 'RunDockerComposeConfig'),
  'git-status':         lazyNamed(() => import('./DevToolsConfig'), 'GitStatusConfig'),
  'env-get':            lazyNamed(() => import('./DevToolsConfig'), 'EnvGetConfig'),
  'env-set':            lazyNamed(() => import('./DevToolsConfig'), 'EnvSetConfig'),
  'kill-port':          lazyNamed(() => import('./DevToolsConfig'), 'KillPortConfig'),
  'wait-for-port':      lazyNamed(() => import('./DevToolsConfig'), 'WaitForPortConfig'),

  // Utility nodes
  'base64':         lazyNamed(() => import('./UtilityConfig'), 'Base64Config'),
  'json-path':      lazyNamed(() => import('./UtilityConfig'), 'JsonPathConfig'),
  'generate-uuid':  lazyNamed(() => import('./UtilityConfig'), 'GenerateUuidConfig'),
  'web-scrape':     lazyNamed(() => import('./UtilityConfig'), 'WebScrapeConfig'),

  // Public free-API nodes (no auth required)
  'weather-current':    lazyNamed(() => import('./PublicApiConfig'), 'WeatherCurrentConfig'),
  'currency-exchange':  lazyNamed(() => import('./PublicApiConfig'), 'CurrencyExchangeConfig'),
  'wikipedia-search':   lazyNamed(() => import('./PublicApiConfig'), 'WikipediaSearchConfig'),
  'geolocation-by-ip':  lazyNamed(() => import('./PublicApiConfig'), 'GeolocationByIpConfig'),
  'public-holidays':    lazyNamed(() => import('./PublicApiConfig'), 'PublicHolidaysConfig'),
  'timezone-lookup':    lazyNamed(() => import('./PublicApiConfig'), 'TimezoneLookupConfig'),
  'dns-query':          lazyNamed(() => import('./PublicApiConfig'), 'DnsQueryConfig'),
  'qr-code-generate':   lazyNamed(() => import('./PublicApiConfig'), 'QrCodeGenerateConfig'),
  'rss-feed-parse':     lazyNamed(() => import('./PublicApiConfig'), 'RssFeedParseConfig'),
  'dictionary-lookup':  lazyNamed(() => import('./PublicApiConfig'), 'DictionaryLookupConfig'),
  'http-status-check':  lazyNamed(() => import('./PublicApiConfig'), 'HttpStatusCheckConfig'),

  // additional free-API / local nodes
  'weather-forecast':     lazyNamed(() => import('./PublicApiConfig'), 'WeatherForecastConfig'),
  'weather-hourly':       lazyNamed(() => import('./PublicApiConfig'), 'WeatherHourlyConfig'),
  'thesaurus-lookup':     lazyNamed(() => import('./PublicApiConfig'), 'ThesaurusLookupConfig'),
  'translate':            lazyNamed(() => import('./PublicApiConfig'), 'TranslateConfig'),
  'url-shorten':          lazyNamed(() => import('./PublicApiConfig'), 'UrlShortenConfig'),
  'lorem-ipsum':          lazyNamed(() => import('./PublicApiConfig'), 'LoremIpsumConfig'),
  'fake-data-generator':  lazyNamed(() => import('./PublicApiConfig'), 'FakeDataGeneratorConfig'),

  // Provider extension nodes
  'slack-update-message':  lazyNamed(() => import('./APIIntegrationConfig'), 'SlackUpdateMessageConfig'),
  'slack-add-reaction':    lazyNamed(() => import('./APIIntegrationConfig'), 'SlackAddReactionConfig'),
  'slack-block-message':   lazyNamed(() => import('./APIIntegrationConfig'), 'SlackBlockMessageConfig'),
  'github-comment-issue':  lazyNamed(() => import('./APIIntegrationConfig'), 'GithubCommentIssueConfig'),
  'github-close-issue':    lazyNamed(() => import('./APIIntegrationConfig'), 'GithubCloseIssueConfig'),
  'github-merge-pr':       lazyNamed(() => import('./APIIntegrationConfig'), 'GithubMergePrConfig'),
  'notion-append-blocks':  lazyNamed(() => import('./APIIntegrationConfig'), 'NotionAppendBlocksConfig'),
  'notion-update-page':    lazyNamed(() => import('./APIIntegrationConfig'), 'NotionUpdatePageConfig'),
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function NodeConfigForm({ nodeType, config, onChange }: NodeConfigFormProps) {
  const ConfigComponent = CONFIG_COMPONENTS[nodeType]

  if (!ConfigComponent) {
    // Fallback for unmapped types (triggers, clipboard-paste, etc.)
    if (Object.keys(config).length === 0) {
      return (
        <p className="text-small text-text-3 italic">
          No configuration needed for this node.
        </p>
      )
    }

    return (
      <p className="text-small text-text-3 italic">
        Configuration is available through the generic fields above.
      </p>
    )
  }

  return (
    <Suspense fallback={<div className="p-4 text-small text-text-3">Loading...</div>}>
      <ConfigComponent config={config} onChange={onChange} />
    </Suspense>
  )
}
