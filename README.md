# Snejinka | Interactive Desktop Snow for Windows

Snejinka is a Windows desktop snow overlay. Snow collects on window edges and the taskbar, where you can sweep it away, roll snowballs, or stack three to build a snowman.

![Snejinka's English weather settings panel](docs/screenshot.png)

## Download

Get the Windows x64 installer or portable executable from [GitHub Releases](https://github.com/3arthFac3/snejinka-desktop-snow/releases/latest). The installer runs for the current Windows user without administrator elevation.

## Features

- Snow accumulation on windows and the taskbar, with adjustable intensity, size, and wind.
- Drag and stack snowballs, roll your own with **Ctrl**, or let the mini excavator collect snow.
- Seasonal blossoms, butterflies, and autumn leaves, plus optional rain, lightning, and thunder.
- Tray controls for pausing, clearing the screen, and starting with Windows.

## Run from source

On Windows x64 with Node.js and npm installed:

```powershell
npm ci
npm start
```

Run `npm run dist` to compile the local C# window helper and build the Windows installer and portable release. The helper uses Windows APIs to locate visible windows and read the pointer and modifier state needed by the overlay.
