# StoryBoard

StoryBoard is an offline visual editor for video game dialogue. Double-click **StoryBoard.exe** on 64-bit Windows to start. The executable bundles the editor and uses Microsoft Edge WebView2 Runtime and .NET Framework. You can move the executable on its own.

You can also open **index.html** in a current desktop browser. Keep the JavaScript, CSS, and assets beside it. Both versions work offline.

The first project starts empty. Use the project name in the top bar to rename it, start a new project, open JSON, or switch between saved projects. The included **base.json** file is a blank project you can import at any time.

## Write and connect

1. Add a **Start** node. Drag its right socket into empty space and choose **Dialogue**.
2. Pick a speaker or create a new character in the speaker list. Write one line per dialogue node. The Characters panel manages names and colors across the project.
3. Connect a right socket to a left socket by dragging, or click both sockets in turn. You can also choose destinations in the node editor. Several incoming links can share a destination.
4. Use **Player choice** for a decision the player makes. Enter an optional prompt and at least two responses. Add more with **Add option**. Each response has its own output.
5. Use **Condition** for an event or game state. Write what must be true and connect the True and False outputs separately. Preview asks you to supply the outcome. The condition is descriptive text and has no game engine dependency.
6. Finish each path with **End**. Open a node’s three-dot menu to preview from that point. A missing destination reports an unlinked path in Preview.

Click text to edit it or a character name to change speakers. Select a character in the sidebar to change their name or color. Choose one of eight swatches or click the rainbow button to open the color wheel. Use the brightness slider or type a six-digit hex color.

Click a wire to highlight it. Press **Backspace** or **Delete** to remove just that connection. You can also reconnect it or insert a node using its menu. To delete a node, click an empty part of its header or its three-dot button, then press **Backspace** or **Delete**. A node deletion removes its incoming and outgoing connections. Undo restores them together.

## Organize the canvas

Add an **Interaction** frame behind a conversation. Resize it from any corner. Drag the header to move the frame and every node centered inside it. A smaller overlapping frame takes precedence. Clicking the title renames the frame. Removing a frame keeps its contents. Duplicating it copies the enclosed nodes and their internal connections.

Drag open space to pan. Scroll or pinch to zoom. Click the minimap to navigate. The bottom toolbar has selection, pan, zoom, and fit controls.

| Shortcut | Action |
| --- | --- |
| V / H | Select or pan |
| Space + drag | Pan temporarily |
| F | Fit the board |
| + / − | Zoom |
| Enter | Edit the selected node |
| Backspace or Delete | Remove the selected wire or node |
| Ctrl+D | Duplicate the selected node or interaction |
| Ctrl+Z | Undo |
| Ctrl+Y or Ctrl+Shift+Z | Redo |
| Ctrl+S | Download a complete JSON project |
| Esc | Cancel a connection, drag, menu, or dialog |
| ? | Open help |

On macOS, use Command in place of Ctrl.

## Save and export

The Windows app saves projects in its WebView2 profile under `%LOCALAPPDATA%\StoryBoard\Profile`. The browser version saves to that browser’s local storage. The two libraries are separate. To move a project between them, export JSON and choose **Open JSON file…** in the other version. Keep JSON backups before clearing browser or app data. Edit in one window at a time.

Use **Export** for the whole project or a single interaction. When exporting one interaction, connections leaving it are unlinked in the exported copy.

| Format | Contents |
| --- | --- |
| Plain text (.txt) | UTF-8 script with numbered destinations, branches, answer text, and interaction headings |
| StoryBoard JSON (.json) | Editable project with characters, positions, frames, node IDs, options, and links |
| CSV (.csv) | UTF-8 spreadsheet with one row per node or per player response. Responses share a node ID and each has a Next destination. Conditions use True and False destination columns. |

**Open JSON file…** in the project menu imports a StoryBoard JSON file as a new project. Text and CSV use export-specific numbers to reference shared paths and loops without duplicating their dialogue. CSV cells that look like formulas receive a leading apostrophe for spreadsheet safety.

## Development

The editor uses plain JavaScript. The page loads `icons.js`, `model.js`, `colors.js`, `canvas.js`, and `app.js` in order. Inter is bundled locally with its license in `assets/Inter-LICENSE.txt`.

After changing the editor, close the Windows app and run `desktop\build.ps1` from PowerShell to rebuild **StoryBoard.exe**. The build uses the Windows .NET Framework C# compiler and downloads a pinned WebView2 SDK from NuGet on its first run. The executable places its WebView2 libraries and third-party license files in `%LOCALAPPDATA%\StoryBoard\Runtime`.

The optional browser tests use Python, Playwright, and Google Chrome. With Chrome installed, run these commands in a Python virtual environment from the project folder.

```powershell
python -m pip install playwright
python tests/test_editor.py -v
```

Each test opens a fresh browser context with separate storage.
