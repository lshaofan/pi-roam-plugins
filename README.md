# Pi Roam Plugins

A multi-plugin repository for Pi Roam (`"chord": { "plugins": ["plugins/*"] }`). Install the repository once in **Pi Roam → Plugins → Add plugin** and toggle each plugin individually.

## Included Plugins

| Plugin | ID | Description |
| --- | --- | --- |
| [**Next Steps**](./plugins/next-steps) | `lshaofan.next-steps` | Interactive next-step suggestion chips above the composer: click to send directly, or insert into the composer to edit. Zero extra API cost. |
| [**Turn Timeline**](./plugins/turn-timeline) | `lshaofan.turn-timeline` | Codex-style left-edge conversation tick rail with hover preview, bookmarks, and click-to-jump across long sessions. |

## Install

In Pi Roam, open **Plugins → Add plugin** and enter:

```text
git:github.com/lshaofan/pi-roam-plugins
```

Or run from a terminal on your Pi host:

```sh
pi-roam plugin install git:github.com/lshaofan/pi-roam-plugins
```

## Test

```sh
node --test plugins/next-steps/test/normalize.test.ts plugins/turn-timeline/test/extract.test.ts
```
