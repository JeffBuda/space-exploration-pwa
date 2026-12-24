import { useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { HACK_BOT_PRESETS, HACK_GUIDE_TIPS, type HackBotPreset } from '@/lib/hackBotPresets';

export interface HackBotGuidePanelProps {
  onInject: (preset: HackBotPreset) => void;
}

/** A collapsible guide with one-click snippets; the editor decides where an injected snippet lands. */
export function HackBotGuidePanel({ onInject }: HackBotGuidePanelProps) {
  const [open, setOpen] = useState(false);
  return (
    <section aria-label="Hack guide" className="space-y-2">
      <ActionButton
        variant="outline"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? 'Hide Hack Guide' : 'Show Hack Guide'}
      </ActionButton>
      {open ? <GuideContent onInject={onInject} /> : null}
    </section>
  );
}

function GuideContent({ onInject }: HackBotGuidePanelProps) {
  return (
    <div className="space-y-3 rounded-md border border-border p-3">
      <ul className="space-y-2">
        {HACK_GUIDE_TIPS.map((tip) => (
          <li key={tip.title}>
            <p className="text-sm font-medium">{tip.title}</p>
            <p className="text-xs text-muted-foreground">{tip.body}</p>
          </li>
        ))}
      </ul>
      <ul className="space-y-2" aria-label="Snippets">
        {HACK_BOT_PRESETS.map((preset) => (
          <li key={preset.id} className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm">{preset.label}</p>
              <p className="truncate text-xs text-muted-foreground">{preset.summary}</p>
            </div>
            <ActionButton
              size="sm"
              variant="secondary"
              aria-label={`Inject ${preset.label}`}
              onClick={() => onInject(preset)}
            >
              Inject
            </ActionButton>
          </li>
        ))}
      </ul>
    </div>
  );
}
