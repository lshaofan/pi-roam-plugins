# Pi Roam Plugins

A multi-plugin repository for Pi Roam (`"chord": { "plugins": ["plugins/*"] }`). Install the repository once in **Pi Roam → Plugins → Add plugin** and toggle each plugin individually.

## Included Plugins

| Plugin | ID | Description |
| --- | --- | --- |
| [**Turn Timeline**](./plugins/turn-timeline) | `lshaofan.turn-timeline` | Codex-style left-edge conversation tick rail with hover preview, bookmarks, and click-to-jump across long sessions. |

## Install

In Pi Roam, open **Plugins → Add plugin** and enter this repository's local path or Git URL, or run:

```sh
pi-roam plugin install /path/to/pi-roam-plugins
```

## Test

```sh
node --test plugins/turn-timeline/test/extract.test.ts
```
