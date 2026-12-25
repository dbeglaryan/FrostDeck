// ---------------------------------------------------------------------------
// FrostDeck  -  The documentation inside the program
// ---------------------------------------------------------------------------
// Say only what the program does. The list of steps is made from the step
// definitions, so it cannot go out of date.
// ---------------------------------------------------------------------------

import type { ComponentType, ReactNode } from 'react'
import { LayoutDashboard, Rocket, Settings, Workflow, Wrench } from 'lucide-react'
import { Kbd } from '@/components/ui/Kbd'
import { nodeDefinitions } from '@/constants/node-definitions'

export interface Article {
  id: string
  title: string
  /** Extra words that find this article. */
  words: string
  body: () => ReactNode
}

export interface DocSection {
  id: string
  title: string
  icon: ComponentType<{ className?: string }>
  children: Article[]
}

// -- Parts ------------------------------------------------------------------

const H = ({ children }: { children: ReactNode }) => (
  <h3 className="text-large font-semibold text-text mt-6 mb-3">{children}</h3>
)
const P = ({ children }: { children: ReactNode }) => (
  <p className="text-body leading-relaxed text-text-2 mb-3">{children}</p>
)
const Code = ({ children }: { children: ReactNode }) => (
  <code className="px-1.5 py-0.5 rounded-small bg-over text-accent text-note font-mono">{children}</code>
)
const Block = ({ children }: { children: string }) => (
  <pre className="my-3 p-4 rounded-control bg-over border border-edge overflow-x-auto text-note font-mono leading-relaxed text-text-2">
    {children}
  </pre>
)
const Warning = ({ children }: { children: ReactNode }) => (
  <div className="my-4 p-4 rounded-control border border-edge text-note leading-relaxed text-text-2">
    <span className="font-semibold text-warn mr-1.5">Careful:</span>
    {children}
  </div>
)
const Steps = ({ items }: { items: ReactNode[] }) => (
  <ol className="list-decimal text-body leading-relaxed text-text-2 mb-3 space-y-1.5 pl-5">
    {items.map((item, i) => (
      <li key={i}>{item}</li>
    ))}
  </ol>
)
const Points = ({ items }: { items: ReactNode[] }) => (
  <ul className="list-disc text-body leading-relaxed text-text-2 mb-3 space-y-1.5 pl-5">
    {items.map((item, i) => (
      <li key={i}>{item}</li>
    ))}
  </ul>
)
const Table = ({ rows }: { rows: Array<[ReactNode, ReactNode]> }) => (
  <table className="w-full my-3 text-note text-text-2">
    <tbody>
      {rows.map(([name, text], i) => (
        <tr key={i} className="border-b border-line align-top">
          <td className="py-2 pr-4 w-[210px] text-text">{name}</td>
          <td className="py-2">{text}</td>
        </tr>
      ))}
    </tbody>
  </table>
)
const keys = (...names: string[]) => (
  <span className="flex gap-1">
    {names.map((name) => (
      <Kbd key={name}>{name}</Kbd>
    ))}
  </span>
)

// -- Articles ---------------------------------------------------------------

const Welcome = () => (
  <>
    <P>
      FrostDeck starts programs, opens pages and runs automations from one window on your own computer. There is no
      account, and nobody counts what you do.
    </P>
    <Points
      items={[
        <><strong>Tiles</strong> on the dashboard do one thing with one click.</>,
        <><strong>Workflows</strong> do many things in a row: steps joined by lines on a canvas.</>,
        <><strong>Macros</strong> repeat what you did with the mouse and the keyboard.</>,
        <><strong>Scheduler</strong> runs a tile or a workflow at set times, <strong>Webhooks</strong> when another program calls.</>,
      ]}
    />
    <H>Your first tile</H>
    <Steps
      items={[
        <>Open <strong>Dashboard</strong> and choose <strong>Add a tile</strong>.</>,
        <>Choose what it does, for example <strong>Web link</strong> or <strong>Program</strong>, and fill in the target.</>,
        <>Save it. One click runs the tile, a double click edits it.</>,
      ]}
    />
    <H>Your first workflow</H>
    <Steps
      items={[
        <>Open <strong>Workflows</strong>, choose <strong>New workflow</strong>, and start empty or from a template.</>,
        <>Press <Kbd>N</Kbd> to add a step. The first step is always a trigger, for example Manual Trigger.</>,
        <>Drag from the dot on the right of one step to the dot on the left of the next.</>,
        <>Click a step to fill in its settings, then press <Kbd>Ctrl</Kbd> <Kbd>Enter</Kbd> to run it.</>,
      ]}
    />
  </>
)

const Shortcuts = () => (
  <>
    <H>From any program</H>
    <P>You can change these three in Settings, under Keyboard.</P>
    <Table
      rows={[
        [keys('Ctrl', 'Space'), 'Show or hide FrostDeck'],
        [keys('Ctrl', 'Shift', 'K'), 'Find anything'],
        [keys('Ctrl', 'Shift', 'R'), 'Record a macro'],
        [keys('Esc'), 'Stop a macro while it records or plays'],
      ]}
    />
    <H>Everywhere in FrostDeck</H>
    <Table
      rows={[
        [keys('Ctrl', 'K'), 'Find anything'],
        [keys('Ctrl', '/'), 'List of shortcuts'],
        [keys('Ctrl', '+'), 'Everything larger. Ctrl - makes it smaller, Ctrl 0 normal'],
      ]}
    />
    <H>Dashboard</H>
    <Table
      rows={[
        [keys('Ctrl', 'Click'), 'Select more than one tile'],
        [keys('Ctrl', 'A'), 'Select all tiles on the page'],
        [keys('Ctrl', 'D'), 'Duplicate the selected tiles'],
        [keys('Delete'), 'Delete the selected tiles'],
        [keys('Esc'), 'Select nothing'],
      ]}
    />
    <H>Workflow editor</H>
    <Table
      rows={[
        [keys('Space'), 'Run, pause or go on'],
        [keys('Ctrl', 'Enter'), 'Run'],
        [keys('Esc'), 'Stop'],
        [keys('N'), 'Add a step'],
        [keys('Delete'), 'Delete the selected step'],
        [keys('Ctrl', 'C'), 'Copy, and Ctrl V to paste'],
        [keys('Ctrl', 'D'), 'Duplicate'],
        [keys('Ctrl', 'Z'), 'Undo, and Ctrl Shift Z or Ctrl Y to redo'],
        [keys('F'), 'Show the whole workflow'],
        [keys('F5'), 'Test only the selected step'],
        [keys('F9'), 'Stop at this step when the workflow runs, or not'],
        [keys('F10'), 'Do the next step, when stopped'],
        [keys('?'), 'List of shortcuts'],
      ]}
    />
  </>
)

const Tiles = () => (
  <>
    <P>A tile has a type, a name, an icon and a size. Pages are the tabs that hold tiles.</P>
    <Table
      rows={[
        ['Web link', 'Opens a page in your browser. It can open in a private window.'],
        ['Program, Folder, File', 'Opens it, as a double click in Explorer would.'],
        ['Script', 'Runs PowerShell, CMD, Bash, Python or Node.js code. Bash, Python and Node.js must be installed.'],
        ['CLI command', 'Runs one command.'],
        ['Workflow, Macro', 'Runs a workflow or a macro you made.'],
        ['API endpoint, Webhook', 'Sends a request to an address.'],
        ['System action', 'Locks, sleeps, restarts, changes the volume and so on.'],
        ['Snippet', 'Copies a saved text.'],
        ['Multi action', 'Does several of these in a row.'],
        ['Widgets', 'Clock, countdown, notes, processor and memory, weather, or a web page.'],
      ]}
    />
    <H>Good to know</H>
    <Points
      items={[
        'Right-click a tile to edit, copy or delete it. Drag it to move it.',
        'Double-click the name of a page to change it.',
        'Turn on "Confirm before running" for a tile that you do not want to start by accident.',
        <>The weather widget asks wttr.in, or openweathermap.org when you give it a key. They see the place you typed.</>,
      ]}
    />
  </>
)

const Workflows = () => (
  <>
    <P>
      Steps run along the lines, from left to right. When a step has two lines going out, both paths run. When two paths
      come together in one step, it waits for both.
    </P>
    <H>If something goes wrong</H>
    <P>
      A step that fails turns red and the workflow stops, unless you set it to go on. A run counts as done only when every
      step that ran did its work. To deal with a failure yourself, put the step behind the "success" side of Try / Catch.
    </P>
    <H>Decide and repeat</H>
    <Table
      rows={[
        ['If / Else', 'Goes one of two ways, by one condition or several.'],
        ['Switch', 'Goes one of many ways.'],
        ['Loop', <>Repeats the steps between "Loop Body" and Loop End, a number of times, for each item, or while something is true. Draw a line from Loop End back to Loop. In the loop, <Code>{'{{_loopItem}}'}</Code> is the item and <Code>{'{{_loopIteration}}'}</Code> counts from 1.</>],
        ['Parallel and Merge', 'Splits into paths that run at the same time, and joins them.'],
        ['Try / Catch', 'Tries again when a step fails, then goes the "catch" way. The reason is in {{_error}}.'],
        ['Run Workflow', 'Runs another workflow. You can give it values.'],
      ]}
    />
    <H>Look inside a run</H>
    <P>
      Below the canvas are the log of this run, the history of earlier runs, a timeline, what each step gave back, and a
      check of the workflow for mistakes. Notes on the canvas do nothing.
    </P>
  </>
)

const Triggers = () => (
  <>
    <Table
      rows={[
        ['Manual Trigger', 'You start it, or a tile does.'],
        ['Schedule Trigger', <>Open <strong>Scheduler</strong>, add a schedule and choose the workflow there. The step alone does not start anything. In the step you can limit the days and hours.</>],
        ['Webhook Trigger', <>Another program starts it. See "Webhooks".</>],
        ['Clipboard Changed', <>Starts when you copy something. The text is in <Code>{'{{clipboard_text}}'}</Code>.</>],
      ]}
    />
    <P>FrostDeck must be running, also for schedules. It can stay in the tray, next to the clock.</P>
  </>
)

const Values = () => (
  <>
    <P>Put a name in double braces in any setting of a step, and the value is filled in when the step runs.</P>
    <Table
      rows={[
        [<Code key="a">{'{{stepId.field}}'}</Code>, 'What an earlier step gave back. Run the workflow once, open the Inspector and drag a field into a setting.'],
        [<Code key="b">{'{{name}}'}</Code>, 'A variable: from Set Variable, or the "Output variable" of a step.'],
        [<Code key="c">{'{{trigger.body.name}}'}</Code>, 'What came with a webhook. Also trigger.query, trigger.headers and trigger.method.'],
        [<Code key="d">{'{{secrets.NAME}}'}</Code>, 'A secret from the Secrets page.'],
        [<Code key="e">{'{{_date}} {{_time:HH:mm}}'}</Code>, 'Now. You can choose the form: {{_date:DD.MM.YYYY}}.'],
        [<Code key="f">{'{{_desktop}} {{_documents}}'}</Code>, 'Folders. Also _home, _downloads, _pictures, _temp.'],
        [<Code key="g">{'{{clipboard}}'}</Code>, 'The text you copied last.'],
        [<Code key="h">{'{{env.NAME}}'}</Code>, 'An environment variable of Windows.'],
        [<Code key="i">{'{{=price * 1.2}}'}</Code>, 'A sum. + - * / % and brackets work.'],
        [<Code key="j">{'{{?count > 3:many:few}}'}</Code>, 'One of two texts.'],
        [<Code key="k">{'{{name | trim | upper}}'}</Code>, 'Changes the value. Also lower, capitalize, slug, length, first:3, last:3, urlencode, base64.'],
      ]}
    />
    <P>A name that does not exist becomes an empty text.</P>
  </>
)

const CATEGORY_NAMES: Record<string, string> = {
  trigger: 'Triggers',
  'flow-control': 'Decide and repeat',
  system: 'Programs, windows and screen',
  mouse: 'Mouse',
  keyboard: 'Keyboard',
  timing: 'Waiting',
  data: 'Data and text',
  file: 'Files',
  network: 'Internet',
  integrations: 'Services',
  output: 'Messages and results',
  annotation: 'Notes',
}

const StepList = () => {
  const categories = [...new Set(nodeDefinitions.map((step) => step.category))]
  return (
    <>
      <P>All {nodeDefinitions.length} steps.</P>
      {categories.map((category) => (
        <div key={category}>
          <H>{CATEGORY_NAMES[category] ?? category}</H>
          <Table
            rows={nodeDefinitions
              .filter((step) => step.category === category)
              .map((step): [ReactNode, ReactNode] => [step.label, step.description])}
          />
        </div>
      ))}
    </>
  )
}

const Secrets = () => (
  <>
    <P>
      Keep passwords, tokens and keys on the <strong>Secrets</strong> page. Windows encrypts them for your user account.
      In a step write <Code>{'{{secrets.NAME}}'}</Code> instead of the value.
    </P>
    <Warning>
      What you type straight into a step is saved as plain text in the database of FrostDeck. It also goes into the file
      when you export the workflow. Always use a secret for a password or a key.
    </Warning>
    <Points
      items={[
        'Any workflow can use any secret. Look at a workflow from somebody else before you run it.',
        'An exported workflow has only the names of the secrets, not the values.',
        'Export on the Secrets page writes all values into a file that is not encrypted.',
        'Known forms of keys and passwords are blacked out in the log file. That is a safety net, not a promise.',
      ]}
    />
  </>
)

const Webhooks = () => (
  <>
    <P>The page has two things: a server that starts your workflows, and a list of addresses you call yourself.</P>
    <H>Start a workflow from another program</H>
    <Steps
      items={[
        <>Begin the workflow with <strong>Webhook Trigger</strong> and give it a path, for example <Code>/order</Code>.</>,
        <>Open <strong>Webhooks</strong> and press <strong>Start</strong>. Do this again after you restart FrostDeck.</>,
        <>Call the address:</>,
      ]}
    />
    <Block>{`curl -X POST http://localhost:8765/order -H "Content-Type: application/json" -d "{\\"id\\": 7}"`}</Block>
    <P>
      The steps read it as <Code>{'{{trigger.body.id}}'}</Code>. The answer comes at once, or with the result of a step when
      you choose "Return result".
    </P>
    <Warning>
      Without a token, every program on this computer can start these workflows. Web pages and other devices need a token, and
      other devices only get in when you allow them: <Code>?token=...</Code> or the header <Code>X-Auth-Token</Code>.
    </Warning>
  </>
)

const Macros = () => (
  <>
    <Steps
      items={[
        <>Open <strong>Macros</strong>, choose <strong>Record macro</strong> and do the work once.</>,
        <>Stop the recording and give the macro a name.</>,
        <>Play it there, from a tile, from the step Run Macro, or with its own hotkey.</>,
      ]}
    />
    <Points
      items={[
        <>Press <Kbd>Esc</Kbd> to stop a macro that plays.</>,
        '"Capture window anchors" makes clicks follow a window that moved.',
        'With CSV data the macro runs once for each row. {{column}} in a text becomes the value of the row.',
      ]}
    />
    <Warning>A recording has every key you press. Do not type passwords while you record.</Warning>
  </>
)

const Schedules = () => (
  <>
    <P>
      A schedule runs a tile or a workflow, for example every weekday at 8. Choose the time, or write a cron rule:
    </P>
    <Block>{`minute  hour  day  month  weekday
0       8     *    *      1-5      weekdays at 8:00
*/30    *     *    *      *        every 30 minutes`}</Block>
    <P>Times are in the time of this computer. When FrostDeck is closed or the computer sleeps, the run is missed.</P>
  </>
)

const Data = () => (
  <>
    <P>Everything is on this computer, in this folder:</P>
    <Table
      rows={[
        [<Code key="a">%APPDATA%\FrostDeck</Code>, ''],
        ['frostdeck.db', 'Tiles, workflows, macros, schedules, settings and history'],
        ['secrets.encrypted', 'Secrets. Only your Windows user on this computer can open them'],
        ['backups', 'A copy of the database for each day you started FrostDeck, the last five'],
        ['logs', 'The log file, for bug reports'],
      ]}
    />
    <H>Move to another computer</H>
    <P>
      <strong>Import / export</strong> saves pages, tiles, workflows, variables, snippets, webhooks, schedules and settings in
      one file. Macros are saved one by one on the Macros page, secrets on the Secrets page.
    </P>
    <H>What goes to the internet</H>
    <Points
      items={[
        'FrostDeck asks GitHub for a new version after the start and every 6 hours, downloads it, and installs it when you quit.',
        'Reading text from the screen downloads the language file once.',
        'Everything else goes out only from tiles, widgets and steps that you make.',
      ]}
    />
  </>
)

export const DOC_SECTIONS: DocSection[] = [
  {
    id: 'start',
    title: 'Start here',
    icon: Rocket,
    children: [
      { id: 'welcome', title: 'Welcome', words: 'first tile workflow begin overview', body: Welcome },
      { id: 'shortcuts', title: 'Keyboard shortcuts', words: 'hotkey keys ctrl', body: Shortcuts },
    ],
  },
  {
    id: 'dashboard',
    title: 'Dashboard',
    icon: LayoutDashboard,
    children: [{ id: 'tiles', title: 'Tiles and pages', words: 'widget script program weather clock size', body: Tiles }],
  },
  {
    id: 'workflows',
    title: 'Workflows',
    icon: Workflow,
    children: [
      { id: 'workflows', title: 'How workflows run', words: 'loop if else switch try catch parallel merge error node canvas', body: Workflows },
      { id: 'triggers', title: 'What starts a workflow', words: 'trigger schedule webhook clipboard manual', body: Triggers },
      { id: 'values', title: 'Values and variables', words: 'expression braces variable template date', body: Values },
      { id: 'steps', title: 'List of steps', words: `node ${nodeDefinitions.map((step) => step.label).join(' ')}`, body: StepList },
    ],
  },
  {
    id: 'tools',
    title: 'Tools',
    icon: Wrench,
    children: [
      { id: 'secrets', title: 'Secrets', words: 'password token key encrypted plain text security', body: Secrets },
      { id: 'schedules', title: 'Scheduler', words: 'cron time daily timer', body: Schedules },
      { id: 'webhooks', title: 'Webhooks', words: 'http server port token phone lan curl', body: Webhooks },
      { id: 'macros', title: 'Macros', words: 'record mouse keyboard csv play', body: Macros },
    ],
  },
  {
    id: 'data',
    title: 'Your data',
    icon: Settings,
    children: [{ id: 'data', title: 'Files, backup and internet', words: 'export import move update privacy telemetry database folder', body: Data }],
  },
]
