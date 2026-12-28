export interface BiasCrossLink {
  label: string;
  relation: 'explains' | 'extends' | 'practises';
  href: string;
}

// Curated conceptual links, rather than automatic name matching. Each link should
// add a different lens to the bias without implying that the concepts are synonyms.
export const biasCrossLinks: Record<string, BiasCrossLink[]> = {
  availability: [
    {
      label: 'Relevance realization',
      relation: 'explains',
      href: '/x/vervaeke-translate/term/relevance-realization',
    },
    {
      label: 'Salience Landscape',
      relation: 'explains',
      href: '/x/vervaeke-translate/term/salience-landscape',
    },
    {
      label: 'Cognitive Fluency',
      relation: 'explains',
      href: '/x/vervaeke-translate/term/cognitive-fluency',
    },
    {
      label: 'Epistemology',
      relation: 'extends',
      href: '/x/philosophy-mindmap/topic/epistemology',
    },
    {
      label: 'Explore the Great Idea: Truth (94)',
      relation: 'extends',
      href: '/x/syntopicon-explorer/idea/truth',
    },
  ],
  confirmation: [
    {
      label: 'Explore the Great Idea: Reasoning (77)',
      relation: 'extends',
      href: '/x/syntopicon-explorer/idea/reasoning',
    },
    {
      label: 'Explore the Great Idea: Dialectic (18)',
      relation: 'extends',
      href: '/x/syntopicon-explorer/idea/dialectic',
    },
    {
      label: 'Explore the Great Idea: Truth (94)',
      relation: 'extends',
      href: '/x/syntopicon-explorer/idea/truth',
    },
  ],
  anchoring: [
    {
      label: 'Explore the Great Idea: Universal And Particular (96)',
      relation: 'extends',
      href: '/x/syntopicon-explorer/idea/universal-and-particular',
    },
    {
      label: 'Explore the Great Idea: Reasoning (77)',
      relation: 'extends',
      href: '/x/syntopicon-explorer/idea/reasoning',
    },
  ],
};
