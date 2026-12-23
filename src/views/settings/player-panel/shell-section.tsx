import { PLAYER_SHELLS } from "@/lib/player-shells/registry";
import { useSettings } from "@/lib/settings";
import { ChoiceRow } from "../shared";

export function ShellSection() {
  const { settings, update } = useSettings();
  return (
    <div className="flex flex-col gap-2.5">
      {PLAYER_SHELLS.map((shell) => (
        <ChoiceRow
          key={shell.id}
          label={shell.name}
          sub={shell.description}
          selected={settings.playerShellId === shell.id}
          onSelect={() => update({ playerShellId: shell.id })}
        />
      ))}
    </div>
  );
}
