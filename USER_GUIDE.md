# Sentence Maker User Guide

## Break text

Type or paste text into the editor, then choose Break. The editor is replaced with the split output. Copy the result into the document or app where you need it; there is no document save/export workflow. Clear empties the editor.

## Sentence endings and incomplete text

Settings lets you enable period, semicolon, question mark, exclamation mark, colon, and quote endings, plus custom ending characters. At least one selected ending must occur before Break can run. Completed sentences are separated; fragments without a selected ending are retained and highlighted for correction. Correct them and run Break again. This is punctuation-based splitting, not a grammar parser.

## Spacing, ordering, and paste

Insert blank lines between broken sentences is on by default. Sort alphabetically sorts completed sentences A–Z when enabled. Preserve paste formatting controls rich-text paste, but running Break rebuilds the output as text with line breaks and incomplete-fragment highlighting.

## Keyboard shortcut

In Settings focus the trigger-key control and press the desired shortcut. Clear or an empty shortcut removes it. A lone letter, number, or symbol is rejected; supported combinations can include two keys and modifiers. Shift+Shift is rejected. If Enter, Space, or Backspace is assigned, it triggers Break instead of its normal editing action. The hint beneath the editor shows the active shortcut.

## Settings, information tips, and storage

Settings saves preferences immediately. Configure information tips, hover/focus behavior, click pinning, outside-click closing, and delay there. Browse changes the desktop settings folder; Reset to Default returns its standard location. Reset Settings restores built-in preferences. The writable settings.json defaults to Desktop and a settings-location.json pointer in app data remembers its folder. These files save preferences, not your editor text. Copy needed text before closing.

## Foldable preview profiles

In the development preview, choose a named device from Device:

| Device | Open (CSS pixels) | Closed (CSS pixels) |
| --- | --- | --- |
| iPhone Duo | 890 × 626 | 466 × 678 |
| Galaxy Z Flip8 | 360 × 840 | 349 × 316 (cover test) |
| Galaxy Z Fold7 | 750 × 832 | 412 × 960 |

Rotate swaps the selected width and height. These are display-sized CSS test presets; browser controls and display settings can change the usable page viewport. The iPhone Duo opens in landscape. Selecting a preset resizes the preview only; it does not rearrange application content.

Dimensions: [Apple iPhone Duo specifications](https://www.apple.com/iphone-duo/specs/) (display pixels divided by 3), [Galaxy Z Fold7 open measurement](https://www.effectiveviewport.com/devices/samsung-galaxy-z-fold7-unfolded/), and [Galaxy Z Fold7 closed measurement](https://www.effectiveviewport.com/devices/samsung-galaxy-z-fold7-folded/).

The Device list is alphabetical, with Current device first and Custom last. The Flip8 cover preset is a compact test approximation derived from Samsung’s display resolution at 3× density; usable cover-screen browser space can differ. [Samsung Galaxy Z Flip8 display specifications](https://www.samsung.com/sg/business/smartphones/galaxy-z/galaxy-z-flip8-cream-512gb-sm-f776bzwexsp/).

## Fixed issues and bug reports

Open Help → Known issues to see documented problems and the Fixed section. Each completed fix can show its version, what happened, a **How we fixed it** explanation, and **What this means for you** notes. Only verified fixes belong here; an empty section means none are currently listed. Existing unresolved issues remain under Known issues.

Use the small **🐛 Bug Report** button at the bottom of the Help window from any section. It opens Report an issue inside the same window, where you can prepare an email draft, review it, and send it from your email app. It never sends a report automatically. Close or Escape returns to the program.

## Keyboard navigation

Use Tab and Shift+Tab to move between controls. Keyboard focus uses a white inset ring with a dark backing so it remains visible on light and dark surfaces without being clipped by scrolling containers. Custom toggles, radio choices, file pickers and color pickers show focus on their visible frames. High-contrast mode uses the operating system’s Highlight color.
