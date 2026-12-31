import type { PluginManifest } from '@fairground/runtime';

export const manifest: PluginManifest = {
  id: 'bias-garden',
  version: '1.0.0',
  apiVersion: '1',
  title: 'Bias Garden',
  shortDescription: 'Ten common cognitive biases. A practice space, not a personality test.',
  category: 'focus',
  icon: '🌸',
  accent: '#335c48',
  maturity: 'prototype',
  entry: 'native',
  capabilities: {
    persistence: 'cloud',
    authentication: 'optional',
    sharing: 'none',
    // Anti-shame framing (spec §8): a private practice record, never a score to compare.
    leaderboard: 'none',
    network: 'none',
    notifications: false,
    export: false,
  },
  progress: {
    schemaVersion: 1,
    unit: 'items',
    totalUnits: 11,
    unitLabel: 'flowers practised',
    completionModel: 'percentage',
    streakEnabledByDefault: false,
    supportsResume: true,
    supportsReset: true,
  },
  stateSchemaVersion: 1,
  privacy: { sensitivity: 'personal', cloudSyncDefault: 'on' },
  backend: { storage: 'shell-snapshot', callables: [], collections: [], secrets: [] },
  routes: ['/flower/:id'],
};
