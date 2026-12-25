// ---------------------------------------------------------------------------
// FrostDeck  -  Onboarding Wizard
// ---------------------------------------------------------------------------

import { Fragment, useState, useCallback, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Code2, Globe, SquareTerminal } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/Dialog'
import { Kbd } from '@/components/ui/Kbd'
import { useSettingsStore } from '@/stores/settingsStore'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const TOTAL_STEPS = 5

// ---------------------------------------------------------------------------
// Step Components
// ---------------------------------------------------------------------------

function Step({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2">
      <DialogTitle>
        {title}
      </DialogTitle>
      <p className="max-w-sm text-text-2">{text}</p>
      {children && <div className="mt-4 w-full">{children}</div>}
    </div>
  )
}

function StepWelcome() {
  return (
    <div className="flex flex-col items-start gap-4">
      <span className="fr-mark fr-mark-large" />
      <Step
        title="Welcome to FrostDeck"
        text="Open programs, run scripts and automate your work from one place. Everything stays on this computer."
      />
    </div>
  )
}

function StepDashboard() {
  return (
    <Step
      title="Your dashboard"
      text="A tile opens a program or a web page, or runs a script. Sort your tiles into pages."
    >
      <div className="grid grid-cols-3 gap-3">
        {[
          { name: 'Editor', icon: Code2 },
          { name: 'Browser', icon: Globe },
          { name: 'Terminal', icon: SquareTerminal },
        ].map(({ name, icon: Icon }) => (
          <div key={name} className="deck-tile flex flex-col items-center gap-2 p-4">
            <Icon className="fr-icon text-text-2" aria-hidden />
            <span className="text-note">{name}</span>
          </div>
        ))}
      </div>
    </Step>
  )
}

function StepWorkflows() {
  return (
    <Step
      title="Workflows"
      text="A workflow is a row of steps. Draw it on the canvas, run it by hand, or let it start by itself."
    >
      <div className="flex items-center">
        {['Start', 'Do something', 'Show the result'].map((label, i) => (
          <Fragment key={label}>
            {i > 0 && <span className="w-6 shrink-0 border-t border-dashed border-control" />}
            <span className="flex-1 rounded-control border border-edge bg-frost px-2 py-3 text-center text-note">{label}</span>
          </Fragment>
        ))}
      </div>
    </Step>
  )
}

function StepCommandPalette() {
  return (
    <Step
      title="Find anything"
      text="Press these keys on any page to find a tile, a workflow or a setting and open it."
    >
      <div className="flex items-center gap-2">
        <Kbd>Ctrl</Kbd>
        <span className="text-text-3">and</span>
        <Kbd>K</Kbd>
      </div>
    </Step>
  )
}

function StepReady({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <Step title="You are ready" text="Make your first tile on the dashboard, or look at the settings first.">
      <Button variant="secondary" onClick={() => onNavigate('/settings')}>
        Open the settings
      </Button>
    </Step>
  )
}

// ---------------------------------------------------------------------------
// OnboardingWizard
// ---------------------------------------------------------------------------

export function OnboardingWizard(): React.ReactElement | null {
  const onboardingCompleted = useSettingsStore((s) => s.settings.onboardingCompleted)
  const updateSetting = useSettingsStore((s) => s.updateSetting)
  const [step, setStep] = useState(0)
  const navigate = useNavigate()

  const complete = useCallback(() => {
    updateSetting('onboardingCompleted', true)
  }, [updateSetting])

  const goNext = useCallback(() => {
    if (step < TOTAL_STEPS - 1) {
      setStep((s) => s + 1)
    }
  }, [step])

  const goBack = useCallback(() => {
    if (step > 0) {
      setStep((s) => s - 1)
    }
  }, [step])

  const handleNavigate = useCallback(
    (path: string) => {
      complete()
      navigate(path)
    },
    [complete, navigate]
  )

  if (onboardingCompleted) return null

  const last = step === TOTAL_STEPS - 1

  return (
    <Dialog open onOpenChange={(open) => !open && complete()}>
      <DialogContent className="max-w-[500px] p-0" onInteractOutside={(e) => e.preventDefault()}>
        <div className="flex min-h-[300px] items-center px-10 pb-6 pt-12">
          {step === 0 && <StepWelcome />}
          {step === 1 && <StepDashboard />}
          {step === 2 && <StepWorkflows />}
          {step === 3 && <StepCommandPalette />}
          {step === 4 && <StepReady onNavigate={handleNavigate} />}
        </div>

        <footer className="fr-dialog-foot">
          <p role="status">
            Step {step + 1} of {TOTAL_STEPS}
          </p>
          {step === 0 ? (
            <Button variant="ghost" onClick={complete}>
              Skip the tour
            </Button>
          ) : (
            <Button variant="secondary" onClick={goBack}>
              Back
            </Button>
          )}
          <Button onClick={last ? () => handleNavigate('/') : goNext} autoFocus>
            {last ? 'Start' : 'Next'}
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  )
}
