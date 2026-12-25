# Web development preview

Open the project's existing web-preview command, then select a device.

- Device presets and Custom retain their selected CSS viewport dimensions. The surrounding shell scales to fit both orientations, so rotating a device does not enlarge it.
- Current device fills the available browser area at full scale, draws no simulated hardware, and uses native browser safe areas.
- Rotation preserves the selected device option, swaps its dimensions, and moves the simulated cutout to the left edge. Safe areas rotate with the hardware profile.
- Notches, islands, camera holes, and home indicators remain visible over app content while scrolling. Standard device frames have no light outline or white backing.
- The preview supplies all four `--safe-area-inset-*` and `--safe-area-*` variables to same-origin app documents. Nested frames receive only the unsafe region intersecting their viewport. The app retains its own supported layout and styling.
- The hardware status flags interactive controls or headings intersecting the cutout. Hover the warning to identify them. Cross-origin frame content cannot be audited.
- Cutout profiles are CSS-pixel simulations, not verified physical-device measurements. Verify exact hardware geometry, status bars, browser chrome, and platform behavior on a real device or platform simulator.
- Existing Custom cutout controls and game-specific cabinet behavior remain available where supported. Devices without cutouts receive no phantom notch area.

Keep `dev-preview-hardware.js` and `dev-preview-layout.js` copies identical to the portable modules maintained in Dev Tools. Game previews with their own cabinet shell use the same hardware and scale helpers.

To verify, select a notched phone, scroll the app, rotate twice, switch between devices sharing the same dimensions, try a device without cutouts and a Custom size, and return to Current device. Check that the hardware remains anchored, safe areas update, the selected profile survives rotation, and the shell keeps a consistent scale. App content may intentionally scroll within the selected viewport.
