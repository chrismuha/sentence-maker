# Development preview release notes

## Current - TBD

### Browser tabs

- Add a URL box with Go, independent page tabs, a Project shortcut, and Open in browser for sites that block embedding.
- Add desktop simulator mode with independent sandboxed browser views so external websites can load without iframe embedding.
- Added an Open in Electron preview action that carries the active website, device size, rotation, and cutout into the desktop simulator.
- Defaulted Electron Custom screen dimensions to the current preview area while preserving explicit transferred device sizes.
- Keep device cutouts and safe-area checks attached to the active tab while preserving inactive pages.
- Kept external pages in responsive preview tabs, preserved typed addresses during page loads, and matched Open in Browser and Electron actions to the toolbar with one brief external-link requirement.
- Kept the external-site preview instruction on one line in a wider action area without forcing page-wide horizontal overflow.

### Display cutouts

- Keep notches, islands, camera holes, and home indicators visible over scrolling content in applicable device previews.
- Pass all four simulated safe-area insets to same-origin app documents and report controls or headings overlapping a cutout.
- Preserve the selected device and rotate its cutout and safe areas together.

### Preview frames

- Keep the device scale consistent between portrait and landscape without changing the app's CSS viewport dimensions.
- Mask the composited screen fringe outside the embedded frame so rounded standard previews have no light outline without changing viewport dimensions.
- Remove light device outlines and white iframe backings from standard device previews.
- Remove the black shell backing and clipped heavy shadow from standard device previews while retaining display cutouts and home indicators.
