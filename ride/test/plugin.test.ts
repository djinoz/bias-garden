import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MemorySnapshotStore,
  PluginRegistry,
  launchExperience,
  startLeakProbe,
  type ExperienceSession,
  type LaunchOptions,
} from '@fairground/runtime';
import garden from '../src/index';
import { biases, type Scene } from '../src/content';

function setup(store = new MemorySnapshotStore()) {
  const registry = new PluginRegistry();
  registry.register({ manifest: garden.manifest, load: async () => garden });
  const container = document.createElement('div');
  document.body.append(container);
  const launch = (extra: Partial<LaunchOptions> = {}) =>
    launchExperience({
      registry,
      store,
      pluginId: 'bias-garden',
      container,
      user: { kind: 'signed-in', uid: 'u1' },
      onExitRequested: () => {},
      ...extra,
    });
  return { store, container, launch };
}

const $ = (c: HTMLElement, sel: string) => c.querySelector<HTMLElement>(sel)!;
const flower = (c: HTMLElement, name: string) =>
  [...c.querySelectorAll<HTMLButtonElement>('.bias')].find((b) => b.querySelector('strong')?.textContent === name)!;
const byId = new Map(biases.map((b) => [b.id, b]));
// The scene on screen, found by its text; answers are then chosen by text, independent of the shuffle.
const shown = (c: HTMLElement, biasId: string): Scene =>
  byId.get(biasId)!.scenes.find((s) => s.text === $(c, '[data-ref="scenario"]').textContent)!;
const click = (c: HTMLElement, text: string) =>
  [...c.querySelectorAll<HTMLButtonElement>('.choice')].find((b) => b.textContent === text)!.click();
const answerWell = (c: HTMLElement, biasId: string) => click(c, shown(c, biasId).good);
const answerTempted = (c: HTMLElement, biasId: string) => click(c, shown(c, biasId).tempting);

describe('bias-garden plugin', () => {
  let session: ExperienceSession | undefined;
  afterEach(async () => {
    await session?.exit();
    session = undefined;
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  it('opens on the atlas: eleven flowers, an empty garden, nothing started', async () => {
    const { launch, container } = setup();
    session = await launch();
    expect(container.querySelectorAll('.bias')).toHaveLength(biases.length);
    expect(container.querySelectorAll('.flower-slot.empty')).toHaveLength(biases.length);
    expect(session.status().progress).toMatchObject({ status: 'not-started', label: `0 of ${biases.length} flowers practised` });
  });

  it('a scene offers the counter-move among three answers; a useful call grows a flower', async () => {
    const onSubRouteChange = vi.fn();
    const { launch, container } = setup();
    session = await launch({ onSubRouteChange });
    flower(container, 'Anchoring').click();
    expect(onSubRouteChange).toHaveBeenLastCalledWith('/flower/anchoring');
    const scene = shown(container, 'anchoring');
    expect(scene).toBeDefined();
    expect($(container, '[data-ref="question"]').textContent).toBe(scene.question);
    const answers = [...container.querySelectorAll('.choice')].map((b) => b.textContent).sort();
    expect(answers).toEqual([scene.good, scene.tempting, scene.other].sort());

    answerWell(container, 'anchoring');
    expect($(container, '.feedback').hidden).toBe(false);
    expect($(container, '.feedback').textContent).toContain('Useful call.');
    // The explanation is the one written for this exact scene.
    expect($(container, '.feedback').textContent).toContain(scene.why);
    expect(container.querySelectorAll('.choice:disabled')).toHaveLength(3);
    expect(container.querySelector('[aria-label="Anchoring: correct"]')?.textContent).toBe('🌸');
    expect(session.status().progress.label).toBe(`1 of ${biases.length} flowers practised`);
  });

  it('a miss leaves a wilt, framed as worth examining, and the record keeps only the latest call', async () => {
    const { launch, container } = setup();
    session = await launch();
    flower(container, 'Sunk-cost fallacy').click();
    answerTempted(container, 'sunk');
    expect($(container, '.feedback').textContent).toContain('Useful miss to examine.');
    expect(container.querySelector('[aria-label="Sunk-cost fallacy: incorrect"]')?.textContent).toBe('🥀');

    flower(container, 'Sunk-cost fallacy').click();
    answerWell(container, 'sunk');
    expect(container.querySelector('[aria-label="Sunk-cost fallacy: correct"]')).not.toBeNull();
    expect($(container, '[data-ref="recordCount"]').textContent).toBe('1 flowers · 2 attempts');
  });

  it('choosing a flower shows only its scene; back returns to the atlas', async () => {
    const onSubRouteChange = vi.fn();
    const { launch, container } = setup();
    session = await launch({ onSubRouteChange });
    expect($(container, '[data-ref="sceneView"]').hidden).toBe(true);
    flower(container, 'Base-rate neglect').click();
    expect($(container, '[data-ref="atlasView"]').hidden).toBe(true);
    expect($(container, '[data-ref="sceneView"]').hidden).toBe(false);
    expect($(container, '[data-ref="return"]').hidden).toBe(true);

    $(container, '[data-ref="back"]').click();
    expect($(container, '[data-ref="atlasView"]').hidden).toBe(false);
    expect($(container, '[data-ref="sceneView"]').hidden).toBe(true);
    expect(onSubRouteChange).toHaveBeenLastCalledWith('');
    expect(session.status().progress.status).toBe('not-started');
  });

  it('after answering, a prominent button returns to the atlas, where the new flower shows', async () => {
    const { launch, container } = setup();
    session = await launch();
    flower(container, 'Conjunction fallacy').click();
    answerWell(container, 'conjunction');
    expect($(container, '[data-ref="next"]').hidden).toBe(false);
    expect($(container, '[data-ref="return"]').hidden).toBe(false);

    $(container, '[data-ref="return"]').click();
    expect($(container, '[data-ref="atlasView"]').hidden).toBe(false);
    expect($(container, '[data-ref="sceneView"]').hidden).toBe(true);
    expect(container.querySelector('[aria-label="Conjunction fallacy: correct"]')).not.toBeNull();
  });

  it('retesting a flower never draws the same scene twice in a row', async () => {
    const { launch, container } = setup();
    session = await launch();
    let previous = '';
    for (let i = 0; i < 12; i++) {
      flower(container, 'Availability bias').click();
      const scene = $(container, '.scenario').textContent!;
      expect(scene).not.toBe(previous);
      previous = scene;
    }
  });

  it('the practice record restores in a new session, and a deep link opens that flower', async () => {
    const store = new MemorySnapshotStore();
    const first = setup(store);
    session = await first.launch();
    flower(first.container, 'Planning fallacy').click();
    answerWell(first.container, 'planning');
    await session.exit();
    document.body.replaceChildren();

    const second = setup(store);
    session = await second.launch({ subRoute: '/flower/status' });
    expect(second.container.querySelector('[aria-label="Planning fallacy: correct"]')).not.toBeNull();
    expect($(second.container, '[data-ref="recordTitle"]').textContent).toBe('A living record');
    expect(flower(second.container, 'Status-quo bias').classList.contains('active')).toBe(true);
    expect(shown(second.container, 'status')).toBeDefined();
  });

  it('shows curated cross-app lenses for availability bias', async () => {
    const { launch, container } = setup();
    session = await launch({ subRoute: '/flower/availability' });
    const links = [...container.querySelectorAll<HTMLAnchorElement>('.related-link')];
    expect(links.map((link) => link.textContent)).toEqual([
      'Relevance realization',
      'Salience Landscape',
      'Cognitive Fluency',
      'Epistemology',
      'Explore the Great Idea: Truth (94)',
    ]);
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/x/vervaeke-translate/term/relevance-realization',
      '/x/vervaeke-translate/term/salience-landscape',
      '/x/vervaeke-translate/term/cognitive-fluency',
      '/x/philosophy-mindmap/topic/epistemology',
      '/x/syntopicon-explorer/idea/truth',
    ]);
  });

  it('visiting every flower brings the garden into bloom', async () => {
    const { launch, container } = setup();
    session = await launch();
    for (const b of biases) {
      flower(container, b.name).click();
      answerWell(container, b.id);
    }
    expect($(container, '[data-ref="recordTitle"]').textContent).toBe('Garden in bloom');
    expect(session.status().progress.status).toBe('complete');
  });

  it('reset clears the garden', async () => {
    const { launch, container } = setup();
    session = await launch();
    flower(container, 'Overconfidence').click();
    answerWell(container, 'overconfidence');
    await session.reset();
    expect(container.querySelectorAll('.flower-slot.empty')).toHaveLength(biases.length);
    expect($(container, '[data-ref="recordCount"]').textContent).toBe('0 scenes answered');
    expect(session.status().progress.status).toBe('not-started');
    // The fresh garden reopens at the current sub-route, with a new, unanswered scene.
    expect(container.querySelectorAll('.choice:disabled')).toHaveLength(0);
    expect($(container, '[data-ref="return"]').hidden).toBe(true);
  });

  it('ignores malformed saved state', async () => {
    const store = new MemorySnapshotStore();
    await store.save(
      'bias-garden',
      '1.0.0',
      {
        schemaVersion: 1,
        savedAt: '',
        state: { active: 'gone', results: { gone: true, anchoring: 'yes', base: false }, right: 9, attempts: 2 },
        progress: { status: 'in-progress', label: '' },
      },
      0,
    );
    const { launch, container } = setup(store);
    session = await launch();
    expect(container.querySelectorAll('.flower-slot:not(.empty)')).toHaveLength(1);
    expect($(container, '[data-ref="recordCount"]').textContent).toBe('2 flowers · 2 attempts');
  });

  it('cleans up listeners, timers, and styles on exit', async () => {
    const probe = startLeakProbe();
    try {
      const { launch, container } = setup();
      const s = await launch();
      $(container, '[data-ref="start"]').click();
      $(container, '[data-ref="back"]').click();
      await s.exit();
      expect(probe.report()).toEqual({ listeners: [], intervals: 0, globalStyles: 0 });
      expect(document.querySelector('.fg-bias')).toBeNull();
    } finally {
      probe.dispose();
    }
  });
});
