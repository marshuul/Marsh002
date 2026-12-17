import { useState } from "react";
import { useAuth } from "../../../contexts/AuthContext";
import { Card, inputClassName, LabeledInput } from "../fields";
import SettingsPageLayout from "../SettingsPageLayout";
import LogoCard from "./LogoCard";

export default function AssistantSection() {
  const { settings, updateSettings } = useAuth();
  const { assistant, profile } = settings;
  // Names and chips may not be empty once saved, so half-typed text stays here until it is valid.
  const [name, setName] = useState(assistant.name);
  const [chips, setChips] = useState(assistant.suggestions.join("\n"));

  return (
    <SettingsPageLayout title="Assistant">
      <div className="flex flex-col gap-[10px]">
        <LogoCard />
        <Card title="Names">
          <div className="flex flex-wrap items-end gap-[10px]">
            <LabeledInput
              label="Assistant's name"
              maxLength={40}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                const next = event.target.value.trim();
                if (next)
                  updateSettings((current) => ({
                    ...current,
                    assistant: { ...current.assistant, name: next },
                  }));
              }}
              onBlur={() => setName(assistant.name)}
            />
            <LabeledInput
              label="Your name (for the greeting)"
              maxLength={60}
              value={profile.displayName}
              onChange={(event) =>
                updateSettings((current) => ({
                  ...current,
                  profile: { displayName: event.target.value },
                }))
              }
            />
          </div>
        </Card>
        <Card
          title="Instructions"
          hint="Sent with every message. This is where your assistant gets its personality and rules."
        >
          <textarea
            aria-label="Instructions"
            rows={8}
            maxLength={20_000}
            value={assistant.instructions}
            onChange={(event) =>
              updateSettings((current) => ({
                ...current,
                assistant: { ...current.assistant, instructions: event.target.value },
              }))
            }
            className={`${inputClassName} h-auto py-[10px] leading-[1.5] resize-y`}
          />
        </Card>
        <Card title="Suggestions on the start screen" hint="One per line, up to 8.">
          <textarea
            aria-label="Suggestions on the start screen"
            rows={6}
            value={chips}
            onChange={(event) => {
              setChips(event.target.value);
              const suggestions = [
                ...new Set(
                  event.target.value
                    .split("\n")
                    .map((line) => line.trim().slice(0, 80))
                    .filter(Boolean),
                ),
              ].slice(0, 8);
              updateSettings((current) => ({
                ...current,
                assistant: { ...current.assistant, suggestions },
              }));
            }}
            className={`${inputClassName} h-auto py-[10px] leading-[1.5] resize-y`}
          />
        </Card>
      </div>
    </SettingsPageLayout>
  );
}
