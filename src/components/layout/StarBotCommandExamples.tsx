import { StatusBadge } from '@/components/elements/StatusBadge';
import {
  commandExampleGroups,
  type CommandExample,
  type CommandExampleGroup,
} from '@/starbot/reference/commandExamples';

const EXAMPLE_GROUPS = commandExampleGroups();

function CommandExampleItem({ command }: { command: CommandExample }) {
  return (
    <li className="space-y-1.5">
      <p className="text-xs font-medium text-foreground">
        {command.name}
        {command.after === undefined ? null : (
          <span className="font-normal text-muted-foreground"> (send {command.after} first)</span>
        )}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {command.phrases.map((phrase) => (
          <StatusBadge key={phrase} compact>
            {phrase}
          </StatusBadge>
        ))}
      </div>
    </li>
  );
}

function CommandExampleGroupList({ group }: { group: CommandExampleGroup }) {
  return (
    <section aria-label={group.group} className="space-y-2">
      <h4 className="text-xs font-semibold text-secondary-foreground">{group.group}</h4>
      <ul className="space-y-2.5">
        {group.commands.map((command) => (
          <CommandExampleItem key={command.name} command={command} />
        ))}
      </ul>
    </section>
  );
}

/** Every phrase StarBot understands, grouped by intent, for the StarBot sub-tab help. */
export function StarBotCommandExamples() {
  return (
    <section aria-label="StarBot command examples" className="space-y-3">
      <div className="space-y-1">
        <h3 className="text-xs font-semibold text-secondary-foreground">
          StarBot command examples
        </h3>
        <p className="text-xs text-muted-foreground">
          Every phrase StarBot understands, grouped by what you want to do. Some only work on the
          right screen.
        </p>
      </div>
      {EXAMPLE_GROUPS.map((group) => (
        <CommandExampleGroupList key={group.group} group={group} />
      ))}
    </section>
  );
}
