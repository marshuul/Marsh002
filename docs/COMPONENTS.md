# UI components

Reusable building blocks in `apps/web/src/components/msh`, imported from one place:

```tsx
import { MshDropdown, MshModal, MshTooltip, MshMarqueeText, candybar } from "./components/msh";
```

They use the design tokens in `styles.css` (`--solid`, `--border`, `--color` and friends), so they follow
the light and dark themes and the accent color automatically.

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
  <input data-autofocus />
</MshModal>;
```

Put `data-autofocus` on the control that should get initial focus.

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

## candybar

Small notification bars. Render `<MshCandybarHost />` once near the root, then call from anywhere:

```ts
candybar.show({ message: "Settings saved" });
candybar.show({ message: "Something failed", theme: "colored", duration: null });
```

Bars swipe away, count down with a ring, pause on hover, collapse identical messages into a stack hint
and show at most three at a time. Escape dismisses them all.

## MshMarqueeText

Text that scrolls sideways forever when it does not fit, instead of ending in "…". Pass `animate` to
control when it moves (for example only while a row is hovered). Respects `prefers-reduced-motion`.

```tsx
<MshMarqueeText text={title} animate={hovered} />;
```
