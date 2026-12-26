# Desktop device simulator

The browser preview uses iframe tabs. Websites can refuse to be embedded, so a URL box alone cannot display every external site.

Desktop mode loads external pages as independent Electron browser views. It keeps each tab alive, applies the selected CSS viewport dimensions and display scale, and draws the selected device cutout and home indicator. It keeps sandboxing, context isolation, certificate validation, and web security enabled. It does not remove site response headers.

## Launch

Start the project's normal development server first. From the project root, use the command matching the preview helper's location:

| Helper location | Command |
| --- | --- |
| `_shared/` | `node _shared/open-device-simulator.mjs` |
| Project root | `node open-device-simulator.mjs` |
| `renderer/` | `node renderer/open-device-simulator.mjs` |

The launcher reuses the project's installed Electron and derives the preview URL from its configured development port. To open another project's preview, pass its local preview URL after the command. No installer build is required.

If a project does not have Electron installed, run the helper from an Electron project and pass the other project's local preview URL. The toolbar must use a loopback development server; the pages entered in its URL box can use external http or https addresses.

## Browse

1. Choose a device or use Current device.
2. Choose + New tab, enter a website address, and choose Go.
3. Switch tabs without reloading their pages. Close a custom tab with ×.
4. Use Project to return to the application preview.
5. Use Open in browser for a separate regular browser window.

The desktop simulator uses a separate browser session from Chrome. It does not import Chrome's cookies or saved credentials. Some sites can still restrict automated or embedded browsers, and browser rendering is not a replacement for checking an actual phone. External-page layout audits are unavailable. Cutouts are overlays; they do not reproduce physical hardware or browser chrome exactly.
