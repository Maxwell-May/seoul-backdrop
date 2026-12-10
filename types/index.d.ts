// The minute the clocks last drew, so a tick redraws only them.
export type Minute = number

declare module 'claude-code' {
  interface PluginState {
    'seoul-backdrop': { minute: Minute }
  }
}
