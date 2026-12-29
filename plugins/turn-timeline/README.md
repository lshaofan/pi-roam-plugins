# Turn Timeline

Codex-style left-edge conversation timeline rail for Pi Roam (`lshaofan.turn-timeline`): hover to preview any turn's prompt and reply, bookmark important turns, and click to jump straight to any historical turn across long sessions.

## Features

- **Left-edge tick rail with Dock-style magnification**: Displays one subtle horizontal tick per user turn along the left gutter of the conversation pane, smoothly widening near the pointer.
- **Hover preview card**: Shows your prompt, the assistant's reply summary, turn number, timestamp, and a bookmark toggle.
- **Native deep-jump**: Uses Pi Roam's `TranscriptEntryLink` (`revealEntry`) so clicking a tick jumps directly to that turn even if it is hundreds of messages back and not yet rendered in the DOM.
- **Zero extra API cost**: Extracts concise previews directly from Durable conversation entries on the session worker and updates incrementally as new turns arrive.
- **Persistent per-conversation bookmarks**: Stored in a Durable conversation document (`scope: "conversation"`, `fork: "initial"`).
