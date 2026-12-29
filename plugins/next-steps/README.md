# Next Steps

Native Pi Roam plugin (`lshaofan.next-steps`) that displays 1–2 clickable next-step suggestion chips right above the composer.

## Features

- **Zero extra model calls**: Injects a fixed prompt section via `HarnessPlugins` so the active agent calls the direct tool `suggest_next_steps` at the end of a turn, terminating the turn immediately (`control: { terminate: true }`).
- **Send, edit in composer, or dismiss**:
  - Click the chip body to send the prompt directly to the active conversation (`AgentConversation.submit`) and dismiss the batch.
  - Click the right-side pencil icon to insert the prompt into the composer for editing (`insert` + `focus`) without sending.
  - Click the top-right `×` to dismiss the suggestions without sending.
- **Persistent, real-time & isolated per conversation**:
  - Stored in a Durable conversation document (`scope: "conversation"`, `fork: "initial"`), synced live to open clients via Chord (`NextStepsFeed`).
  - Dismissing a batch or sending any manual reply (`beforeRequest` hook) expires the batch immediately across tabs/devices with zero polling.

## Install

Install the [`lshaofan/pi-roam-plugins`](https://github.com/lshaofan/pi-roam-plugins) repository once in **Pi Roam → Plugins → Add plugin**:

```text
git:github.com/lshaofan/pi-roam-plugins
```

Or from a terminal:

```sh
pi-roam plugin install git:github.com/lshaofan/pi-roam-plugins
```
