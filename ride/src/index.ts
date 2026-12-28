// Fairground native plugin for Bias Garden (~/projects/bias-garden-prototype). Markup and
// behaviour are the original's, the scenes were rewritten (see content.ts); other changes: the practice record (latest call per flower, counts)
// is the plugin snapshot, the selected flower is a sub-route (/flower/:id), and the page-level
// header became part of the ride. No scores leave the ride: there is no leaderboard by design.
// Two views instead of one long page: the atlas (intro, flowers, garden record) and a scene on
// its own, with a way back to the atlas before and (more prominently) after answering.
import type { FairgroundPlugin, PluginSnapshot, ProgressSummary } from '@fairground/runtime';
import { biases, type Bias, type Scene } from './content';
import { biasCrossLinks } from './crosslinks';
import { manifest } from './manifest';
import { STYLE } from './style';

export { manifest };

export interface BiasGardenState {
  active: string | null;
  // Latest call per flower (bias id): true = flower, false = wilt.
  results: Record<string, boolean>;
  right: number;
  attempts: number;
}

interface Drawn {
  scene: Scene;
  // The three answers in display order, and which one is the counter-move.
  answers: string[];
  correct: number;
  variant: number;
}

const ids = new Set(biases.map((b) => b.id));
const pad = (n: number) => String(n).padStart(2, '0');

function el(tag: string, text: string, children: (Node | string)[] = []): HTMLElement {
  const node = document.createElement(tag);
  node.append(text, ...children);
  return node;
}

function stateFrom(raw: unknown): BiasGardenState {
  const r = raw as Partial<BiasGardenState> | null;
  const results: Record<string, boolean> = {};
  if (r?.results && typeof r.results === 'object') {
    for (const [id, v] of Object.entries(r.results)) if (ids.has(id) && typeof v === 'boolean') results[id] = v;
  }
  const count = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 ? (v as number) : 0);
  const attempts = count(r?.attempts);
  return {
    active: typeof r?.active === 'string' && ids.has(r.active) ? r.active : null,
    results,
    right: Math.min(count(r?.right), attempts),
    attempts,
  };
}

// Draws one of the bias's scenes (never the same one twice in a row, as in the original) and
// shuffles its three answers.
function draw(b: Bias, last: Map<string, number>, random = Math.random): Drawn {
  let n = 0;
  do {
    n = Math.floor(random() * b.scenes.length);
  } while (b.scenes.length > 1 && n === last.get(b.id));
  last.set(b.id, n);
  const scene = b.scenes[n]!;
  const answers = [scene.tempting, scene.good, scene.other];
  for (let i = answers.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [answers[i], answers[j]] = [answers[j]!, answers[i]!];
  }
  return { scene, answers, correct: answers.indexOf(scene.good), variant: n + 1 };
}

const TEMPLATE = `
<div class="wrap">
<header class="top"><div class="wordmark">bias <span>garden</span></div><div class="tiny">A practice space, not a personality test.</div></header>
<main>
<div data-ref="atlasView">
<section class="hero"><div><div class="eyebrow">Train the pause between impression and conclusion</div><h1>Notice the mind taking shortcuts.</h1><p>Ten common cognitive biases, plus one thorny calibration trap, turned into small scenes you can recognise, challenge, and remember.</p><button class="primary" data-ref="start">Enter the garden →</button></div><div class="garden-art" aria-label="Illustration of a garden with three flowers"><div class="sun"></div><div class="path"></div><div class="stem s1"></div><div class="stem s2"></div><div class="stem s3"></div><div class="flower f1"></div><div class="flower f2"></div><div class="flower f3"></div></div></section>
<section class="section" data-ref="atlas"><div class="section-head"><div><div class="eyebrow">The atlas</div><h2>Ten flowers + one thorny exception</h2></div><p>Not a ranking—just a useful starter set.</p></div><div class="grid" data-ref="grid"></div></section>
<section class="section"><aside class="card record"><div class="tiny">YOUR GARDEN</div><h2 data-ref="recordTitle">A first walk</h2><p data-ref="recordCopy">Each answer leaves a trace: a flower for a useful call, a wilt for a miss worth learning from.</p><div class="flower-record" data-ref="flowers" aria-label="Answer garden"></div><p class="tiny" data-ref="recordCount">0 scenes answered</p></aside></section>
</div>
<section class="section scene-view" data-ref="sceneView" hidden><button class="back-link" data-ref="back">← All biases</button><article class="card"><div class="section-head"><div><div class="eyebrow" data-ref="roundLabel">Scene 1</div><div class="question-cue" data-ref="question"></div></div><div class="tiny" data-ref="scoreText">0 / 0</div></div><p class="scenario" data-ref="scenario"></p><div class="choices" data-ref="choices"></div><div class="feedback" data-ref="feedback" hidden></div><div class="related-links" data-ref="relatedLinks" hidden></div><button class="primary next" data-ref="next" hidden>Next scene →</button><button class="primary return" data-ref="return" hidden>← Back to all biases</button></article></section>
</main>
<footer class="foot">Content is an educational prototype, not a diagnostic tool. Framing informed by <a href="https://www.lesswrong.com/rationality/biases-an-introduction?revision=1.0.0" target="_blank" rel="noreferrer">LessWrong’s “Biases: An Introduction”</a> and <a href="https://www.lesswrong.com/rationality" target="_blank" rel="noreferrer">Rationality: A–Z</a>. Examples are newly written for this prototype.</footer>
</div>`;

export const plugin: FairgroundPlugin = {
  manifest,

  create(ctx, initialSnapshot) {
    let state = stateFrom(initialSnapshot?.state);
    const lastScenario = new Map<string, number>();
    let current: Drawn | null = null;
    let answered = false;
    let root: HTMLElement | undefined;
    let refresh = () => {};
    let resetView = () => {};

    const progressOf = (): ProgressSummary => {
      const done = Object.keys(state.results).length;
      return {
        status: state.attempts === 0 ? 'not-started' : done >= biases.length ? 'complete' : 'in-progress',
        percent: Math.round((done / biases.length) * 100),
        label: `${done} of ${biases.length} flowers practised`,
        completedUnits: done,
        totalUnits: biases.length,
      };
    };

    const changed = () => {
      ctx.progress.report(progressOf());
      ctx.storage.requestSave();
    };

    return {
      mount(container) {
        root = document.createElement('div');
        root.className = 'fg-bias';
        root.innerHTML = `<style>${STYLE}</style>${TEMPLATE}`;
        container.append(root);
        const q = <T extends HTMLElement>(ref: string) => root!.querySelector<T>(`[data-ref="${ref}"]`)!;
        const grid = q('grid');
        const choices = q('choices');
        const feedback = q('feedback');
        const relatedLinks = q('relatedLinks');
        const next = q('next');
        const returnButton = q('return');

        const activeIndex = () => biases.findIndex((b) => b.id === state.active);

        const renderGrid = () => {
          grid.innerHTML = biases
            .map((b, i) => `<button class="bias ${b.id === state.active ? 'active' : ''}" data-i="${i}"><div class="dot"></div><small>${pad(i + 1)} · ${b.tag}</small><strong>${b.name}</strong></button>`)
            .join('');
        };

        const renderRecord = () => {
          q('flowers').innerHTML = biases
            .map((b) => {
              const v = state.results[b.id];
              const label = v === undefined ? 'not answered' : v ? 'correct' : 'incorrect';
              return `<span class="flower-slot ${v === undefined ? 'empty' : v ? '' : 'wilted'}" title="${label[0]!.toUpperCase()}${label.slice(1)}" aria-label="${b.name}: ${label}">${v === undefined ? '·' : v ? '🌸' : '🥀'}</span>`;
            })
            .join('');
          const visited = Object.keys(state.results).length;
          if (state.attempts > 0) {
            q('scoreText').textContent = `${state.right} correct / ${state.attempts} attempts`;
            q('recordCount').textContent = `${state.right} flowers · ${state.attempts} attempts`;
            q('recordTitle').textContent = visited === biases.length ? 'Garden in bloom' : 'A living record';
            q('recordCopy').textContent =
              visited === biases.length
                ? 'You have visited every flower. Return when you catch one in the wild.'
                : 'Flowers mark the latest call for each bias; choose a flower again to retest it.';
          }
        };

        const select = (i: number, scroll = true) => {
          const b = biases[i]!;
          state.active = b.id;
          answered = false;
          renderGrid();
          current = draw(b, lastScenario);
          q('roundLabel').textContent = `Scene ${pad(i + 1)} · Retest ${current.variant}/${b.scenes.length}`;
          q('question').textContent = current.scene.question;
          q('scenario').textContent = current.scene.text;
          feedback.hidden = true;
          const links = biasCrossLinks[b.id] ?? [];
          relatedLinks.hidden = links.length === 0;
          relatedLinks.replaceChildren(
            ...(links.length
              ? [
                  el('div', 'Related lenses'),
                  ...links.map((link) => {
                    const anchor = document.createElement('a');
                    anchor.href = link.href;
                    anchor.className = 'related-link';
                    anchor.textContent = link.label;
                    anchor.dataset.relation = link.relation;
                    return anchor;
                  }),
                ]
              : []),
          );
          next.hidden = true;
          returnButton.hidden = true;
          q('atlasView').hidden = true;
          q('sceneView').hidden = false;
          choices.replaceChildren(
            ...current.answers.map((a, j) => {
              const btn = document.createElement('button');
              btn.className = 'choice';
              btn.dataset.j = String(j);
              btn.textContent = a;
              return btn;
            }),
          );
          ctx.navigation.setSubRoute(`/flower/${b.id}`);
          if (scroll) root!.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
        };

        // Back to the atlas; the garden record there shows any flower just grown.
        const showAtlas = (scroll = true) => {
          current = null;
          answered = false;
          q('sceneView').hidden = true;
          q('atlasView').hidden = false;
          ctx.navigation.setSubRoute('');
          if (scroll) q('atlas').scrollIntoView?.({ behavior: 'smooth', block: 'start' });
        };

        const answer = (j: number) => {
          if (answered || !current) return;
          answered = true;
          const b = biases[activeIndex()]!;
          const ok = j === current.correct;
          state = {
            ...state,
            results: { ...state.results, [b.id]: ok },
            right: state.right + (ok ? 1 : 0),
            attempts: state.attempts + 1,
          };
          choices.querySelectorAll<HTMLButtonElement>('.choice').forEach((x, k) => {
            x.disabled = true;
            if (k === current!.correct) x.classList.add('correct');
            if (k === j && !ok) x.classList.add('wrong');
          });
          feedback.hidden = false;
          feedback.replaceChildren(
            el('b', ok ? 'Useful call.' : 'Useful miss to examine.'),
            el('div', '', [el('strong', `Mainly: ${b.name}`)]),
            el('p', current.scene.why),
            el('p', '', [el('strong', 'Also worth checking: '), current.scene.also ?? 'none needed']),
            el('p', '', [el('strong', 'Counter-move: '), b.move]),
            el('small', `Scene ${current.variant} of ${b.scenes.length}; choose this flower again to draw another.`),
          );
          renderRecord();
          next.hidden = false;
          returnButton.hidden = false;
          changed();
        };

        grid.addEventListener('click', (e) => {
          const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.bias');
          if (btn) select(Number(btn.dataset.i));
        });
        choices.addEventListener('click', (e) => {
          const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.choice');
          if (btn) answer(Number(btn.dataset.j));
        });
        next.addEventListener('click', () => select((activeIndex() + 1) % biases.length));
        q('back').addEventListener('click', () => showAtlas());
        returnButton.addEventListener('click', () => showAtlas());
        // The original scrolled to the atlas, then opened the first scene; the scene is now its own view.
        q('start').addEventListener('click', () => select(0));

        refresh = () => {
          renderGrid();
          renderRecord();
        };
        resetView = () => showAtlas(false);
        refresh();

        // Deep link /flower/{id} opens that flower's scene without scrolling the page.
        const linked = /^\/flower\/([a-z-]+)$/.exec(ctx.navigation.subRoute)?.[1];
        const linkedIndex = biases.findIndex((b) => b.id === linked);
        if (linkedIndex >= 0) select(linkedIndex, false);
        ctx.progress.report(progressOf());

        return () => {
          root?.remove();
          root = undefined;
          refresh = () => {};
          resetView = () => {};
        };
      },

      getSnapshot(): PluginSnapshot {
        return {
          schemaVersion: manifest.stateSchemaVersion,
          savedAt: new Date().toISOString(),
          state: structuredClone(state),
          progress: progressOf(),
        };
      },

      restore(snapshot) {
        state = stateFrom(snapshot.state);
        // Reset/conflict: the record changes, so any open scene is closed.
        resetView();
        if (root) {
          const q = (ref: string) => root!.querySelector<HTMLElement>(`[data-ref="${ref}"]`)!;
          q('scoreText').textContent = '0 / 0';
          q('recordTitle').textContent = 'A first walk';
          q('recordCopy').textContent = 'Each answer leaves a trace: a flower for a useful call, a wilt for a miss worth learning from.';
          q('recordCount').textContent = '0 scenes answered';
        }
        refresh();
        ctx.progress.report(progressOf());
      },
    };
  },
};

export default plugin;
