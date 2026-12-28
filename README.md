# Fastfetch widget for Serpantinum

A desktop widget for the [Serpantinum](https://github.com/ilyamiro/serpantinum) shell that renders your own `fastfetch` output (including your `~/.config/fastfetch/config.jsonc` modules, ASCII logo, Nerd Font icons, and ANSI colors) directly on the desktop.

## Features

- **Uses your real `fastfetch` config:** automatically respects `~/.config/fastfetch/config.jsonc` (or a custom config path in plugin settings).
- **Full ANSI color parser:** converts 16-color, 256-color, and 24-bit TrueColor SGR codes to safe HTML-escaped rich text, optionally mapped to your active Serpantinum theme palette.
- **Auto-scaling desktop widget:** scales cleanly to fit any widget size with zero overflow, supports blurred card background (`WallpaperBlur`) or transparent floating text directly over the wallpaper, and refreshes on click.
- **Configurable refresh:** defaults to 60 seconds, or set to `0` for zero background polling (refresh on startup, click, or IPC).

## IPC

```bash
serpantinum plugin ipc eclipsefatima.fastfetch-widget refresh
```

## Permissions

- `exec`: runs `fastfetch --pipe false` to collect your system information.

## License

MIT
