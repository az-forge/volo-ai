import { Monitor, Moon, Sun } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { UiCopy } from "@/lib/i18n";
import type { ThemeMode } from "@/lib/theme";

function ThemeSwitch({
  theme,
  onChange,
  copy,
  compact = false,
}: {
  theme: ThemeMode;
  onChange: (theme: ThemeMode) => void;
  copy: UiCopy;
  compact?: boolean;
}) {
  const options = [
    ["light", copy.themeLight, Sun],
    ["dark", copy.themeDark, Moon],
    ["system", copy.themeSystem, Monitor],
  ] as const;
  return (
    <div className="rounded-lg border border-(--border) bg-(--surface-muted) p-0.5">
      <ToggleGroup
        multiple={false}
        value={[theme]}
        onValueChange={(value) => {
          if (value[0]) onChange(value[0] as ThemeMode);
        }}
        spacing={0}
        aria-label={copy.theme}
      >
        {options.map(([mode, label, Icon]) => (
          <ToggleGroupItem
            key={mode}
            value={mode}
            size="sm"
            className={compact ? "size-6 min-w-6 p-0" : "size-7 min-w-7 p-0"}
            aria-label={label}
            title={label}
          >
            <Icon />
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

export { ThemeSwitch };
