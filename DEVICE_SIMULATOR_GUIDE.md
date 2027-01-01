# Desktop device simulator

The browser-hosted preview keeps project and embeddable external pages in independent iframe tabs. Device presets, custom dimensions, and rotation apply to the active tab. External websites that block embedding can refuse to connect; use desktop mode to retain device simulation for those sites, or choose Open in Browser to open a regular tab. Cross-origin page contents cannot be inspected or given simulated safe-area styles in browser mode.

Desktop mode loads external pages as independent Electron browser views. It keeps each tab alive, applies the selected CSS viewport dimensions and display scale, and draws the selected device cutout and home indicator. It keeps sandboxing, context isolation, certificate validation, and web security enabled. It does not remove site response headers.

Selecting Custom in Electron initializes its width and height from the current available preview area. Explicit device dimensions transferred from a browser preview are preserved.

## Launch

Start the project's normal development server first, then choose **Open in Electron** in the preview toolbar. It opens the entered address with the active device size, rotation, and cutout settings. Current device is transferred as a custom size to preserve the browser viewport dimensions. The button launches only when selected; external navigation never automatically starts Electron. Close the window before launching another from the same dev server.

The button is available in the local Vite development preview, not a published/static preview. **Open in Browser** remains available for a normal browser tab. Both actions match the toolbar styling; launch results and errors appear only when needed.

You can also launch from a terminal using the command matching the preview helper's location:

| Helper location | Command |
| --- | --- |
| `_shared/` | `node _shared/open-device-simulator.mjs` |
| Project root | `node open-device-simulator.mjs` |
| `renderer/` | `node renderer/open-device-simulator.mjs` |

The launcher reuses the project's installed Electron and derives the preview URL from its configured development port. To open another project's preview, pass its local preview URL after the command. No installer build is required.

If a project does not have Electron installed, run the helper from an Electron project and pass the other project's local preview URL. The toolbar must use a loopback development server; the pages entered in its URL box can use external http or https addresses.

## Browse

1. Choose a device or use Current device.
2. Choose + New tab, enter a website address, and choose Go. Desktop mode retains external sites inside independent device views. Browser-hosted mode loads the URL in the active responsive preview tab; Open in Browser is an explicit fallback for sites that refuse embedding.
3. Switch tabs without reloading their pages. Close a custom tab with ×.
4. Use Project to return to the application preview.
5. Use Open in Browser for a separate regular browser window, including when a site does not load in desktop mode.

The desktop simulator uses a separate browser session from Chrome. It does not import Chrome's cookies or saved credentials. Some sites can still restrict automated or embedded browsers, and browser rendering is not a replacement for checking an actual phone. External-page layout audits are unavailable. Cutouts are overlays; they do not reproduce physical hardware or browser chrome exactly.

The external-site instruction uses a wider, single-line action area. On exceptionally narrow windows, that line can scroll horizontally without widening the page.

## Keyboard navigation

Use Tab and Shift+Tab to move between controls. Keyboard focus uses a white inset ring with a dark backing so it remains visible on light and dark surfaces without being clipped by scrolling containers. Custom toggles, radio choices, file pickers and color pickers show focus on their visible frames. High-contrast mode uses the operating system’s Highlight color.
