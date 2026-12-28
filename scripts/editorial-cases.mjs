import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check } from './check-editorial.mjs';

const draft = {
  files:['src/routes/blog/rose.md','static/blog/rose.svg'],
  source:'---\ntitle: "Rose"\ndescription: "Compare roses"\ndate: 2026-12-28\ntags: ["rose"]\n---\n![Rose chart](/blog/rose.svg) [Match](/) [Red](/blog/red) [A](https://example.org/a) [B](https://example.org/b)',
  graphic:'<svg viewBox="0 0 10 10"><title>Rose</title></svg>',
  existing:['red'], rejected:[]
};
test('article and diagram', () => check(draft));
for (const [name, change] of Object.entries({
  duplicate:{existing:['red','rose-20260717-2']}, declined:{rejected:['rose']},
  broken:{existing:[]}, extra:{files:[...draft.files,'package.json']},
  script:{graphic:draft.graphic.replace('<title>', '<script>')},
  metadata:{source:draft.source.replace('2026-12-28','invalid')},
  sourcing:{source:draft.source.replace('org/b','org/a')},
  code:{source:draft.source+'{run()}'}
})) test('reject '+name, () => assert.throws(() => check({...draft,...change})));
