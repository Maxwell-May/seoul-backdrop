# Seoul backdrop

A theme mod for Claude Code. It sets a dark green theme over an animated Seoul skyline that runs through a full day in 12 minutes: sunrise, afternoon clouds, sunset and a lit-up night over a hanok gate, palace eaves, Namsan Tower and the Han River. Clouds, birds and small extras change every session. Two small clocks (Pacific and Korea time) float above the message box.

The animated backdrop and chat-style message layout show in the Claude desktop and mobile apps. The terminal gets the colors and clocks.

## Install

At the prompt of a terminal session:

```
/plugin install seoul-backdrop --marketplace Maxwell-May/seoul-backdrop
```

Answer `y` to add the marketplace, then pick a scope.

From a shell:

```
claude plugin install seoul-backdrop --marketplace Maxwell-May/seoul-backdrop
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `Maxwell-May/seoul-backdrop`, then Add plugin.

## What it does and does not do

- Pure SVG scene drawn by the mod. No network calls, nothing stored outside the session.
- The clocks are fixed to US Pacific and Korea time.
- `hooks/make-colors.js` is the theme helper from Claude Code's plugin-authoring guide, copied in unchanged.

## Tests

```
claude plugin test .
```
