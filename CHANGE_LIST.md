# sentence-maker Change List

## 1.0.0 — TBD

### Accessibility

- Standardized keyboard focus with a white inset indicator, dark contrast backing, visible custom-control frames, and operating-system high-contrast colors.


### Development previews

- Added an Open in Electron preview action that carries the active website, device size, rotation, and cutout into the desktop simulator.
- Kept external pages in responsive preview tabs, preserved typed addresses during page loads, and matched Open in Browser and Electron actions to the toolbar with one brief external-link requirement.

### Help and support

- Added a compact Bug Report button with a bug icon inside Help that opens the issue-report instructions and email template.
- Added a Fixed section in Help Known issues with How we fixed it explanations and user-facing notes for completed fixes.

### Installer

- Standardized the macOS installer with a gray background and a centered app, drag arrow, and Applications shortcut, using the standard mounted-drive icon and keeping layout metadata hidden even when Finder shows hidden files.

## November 4, 2026 — Help access

- Kept Help in its existing inline location and added support for compact edge placement to the shared Help component.
- Updated the shared Help access guide while preserving Contact us, Report an issue, Known issues, Coming soon, and Tips & troubleshooting.

## October 29, 2026 — Current Device Web Preview

- Add Current device as the default screen tester preset, filling the available browser area without a simulated device frame.
- Keep fixed device presets, rotation, and custom sizing available when selected.
- Refresh preview dimensions automatically on browser resizing and clear simulated safe-area overrides when returning to Current device.

## October 7, 2026 — App Icon Framing

- Match ProfitPulse’s macOS icon dimensions and placement in both the app bundle and running Dock; retain each app’s artwork.
- Keep source artwork separate so repeated icon generation does not accumulate padding.

## 2026-11-06: foldable preview profiles

- Foldable preview presets now use iPhone Duo sizes: 890 × 626 CSS pixels open and 466 × 678 closed. Separate Galaxy Z Fold7 presets provide 750 × 832 open and 412 × 960 closed. These replace the generic foldable presets; application layouts and controls are unchanged.
- Device presets are alphabetized, with Current device first and Custom last. Galaxy Z Flip8 adds a 360 × 840 open-display preset and a 349 × 316 closed-cover test preset. iPhone Duo and Galaxy Z Fold7 keep their separate open and closed sizes.
