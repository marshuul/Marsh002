# UI components

Reusable building blocks in `apps/web/src/components/ui`. They use the design tokens in `src/styles/theme.css`
(`--solid`, `--border`, `--color` and friends), so they follow the light and dark themes and the
accent color automatically.

## MshTooltip

Hover and focus tooltip rendered in a portal, so it is never clipped. It picks its position from `side`
(`top`, `bottom`, `start`, `end`, `left`, `right`) and `align`, clamps itself inside the viewport, and is
hidden on touch devices unless `touchable` is set.

```tsx
<MshTooltip label="Copy" side="top">
  <button type="button" aria-label="Copy">
    …
  </button>
</MshTooltip>;
```

Useful props: `delay`, `multiline` + `maxWidth`, `closeOnClick`, `forceHide`, `open` (controlled), `icon`.

## MshModal

Accessible dialog: focus moves in and returns on close, Tab is trapped, Escape and backdrop clicks close it
(unless `dismissible={false}`). On narrow screens it becomes a bottom sheet (`MshSheet`).

```tsx
<MshModal isOpen={open} onClose={close} title="Rename chat" footer={<button>Save</button>}>
  <input aria-label="Chat title" />
</MshModal>;
```

The first control gets the initial focus. Put `data-modal-skip-autofocus` on one that should be passed over.

## MshDropdown

Menu that opens below or above its trigger (flipping to fit), with keyboard navigation, optional search,
nested submenus (with hover intent), checkbox items, links, destructive items and separators. On narrow
screens the same items open as a bottom sheet with drill-down submenus.

```tsx
<MshDropdown
  align="end"
  trigger={(isOpen) => <button type="button">Menu</button>}
  items={[
    { key: "rename", label: "Rename", onClick: rename },
    { key: "sep", separator: true },
    { key: "delete", label: "Delete", variant: "destructive", onClick: remove },
  ]}
/>;
```

Set `searchable` for a filter box, `placement="right"` to open beside the trigger, and `background="solid"`
for an opaque surface.

## MshCandybar

Small notification bars. `<MshCandybarHost />` is rendered once near the root. Show a bar from anywhere:

```ts
import { candyBarState } from "./components/ui/candyBar/candyBarState";

candyBarState.show({ message: "Settings saved" });
candyBarState.show({ message: "Something failed", theme: "colored", duration: null });
```

Bars swipe away, count down with a ring, pause on hover, stack when the same message repeats, and show
at most three at a time.

## MshMarqueeText

Text that scrolls sideways forever when it does not fit, instead of ending in "…". Pass `animate` to
control when it moves (for example only while a row is hovered). Respects `prefers-reduced-motion`.

```tsx
<MshMarqueeText text={title} animate={hovered} />;
```

## Colors and themes

| File                        | What it holds                                            |
| --------------------------- | -------------------------------------------------------- |
| `src/styles/theme.css`      | Every design token, for the light and the dark theme     |
| `src/styles/palettes.css`   | The color palettes, each with a light and a dark version |
| `src/styles/fonts.css`      | Self-hosted fonts                                        |
| `src/lib/accentPalettes.ts` | The list of palettes shown in Settings                   |
| `src/lib/customColors.ts`   | Turns a person's own eight colors into tokens            |
