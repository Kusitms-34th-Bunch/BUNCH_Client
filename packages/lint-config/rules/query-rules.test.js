import { RuleTester } from 'eslint';
import { noLocationAssignRelative } from './no-location-assign-relative.js';
import { queryFnReturns } from './query-fn-returns.js';

const ruleTester = new RuleTester();

ruleTester.run('query-fn-returns', queryFnReturns, {
  valid: [
    'useQuery({ queryFn: () => fetch(url) })',
    'useQuery({ queryFn: async () => { const r = await get(); return r.data; } })',
    'useQuery({ queryFn: () => { if (a) return null; return 1; } })',
    'useQuery({ queryKey: ["a"], select: () => {} })',
    'useQuery({ queryFn })',
    'useQuery({ queryFn: id ? ({ signal }) => get(id, signal) : skipToken })',
    'useQuery({ [queryFn]: () => {} })',
  ].map((code) => ({ code })),
  invalid: [
    'useQuery({ queryFn: () => {} })',
    'useQuery({ queryFn: async () => { await save(); } })',
    'useQuery({ queryFn: () => { items.forEach((i) => { return i; }); } })',
    'useQuery({ queryFn: () => { return; } })',
    'useQuery({ queryFn: () => void load() })',
    'useQuery({ queryFn: function () { load(); } })',
    'useQuery({ queryFn: id ? async () => { await load(id); } : skipToken })',
    'useQuery({ queryFn: () => { return undefined; } })',
    "useQuery({ ['queryFn']: () => {} })",
  ].map((code) => ({ code, errors: [{ messageId: 'noValue' }] })),
});

ruleTester.run('no-location-assign-relative', noLocationAssignRelative, {
  valid: [
    "location.assign('https://example.com')",
    "window.location.href = '//cdn.example.com/a'",
    "location.href = 'mailto:a@b.c'",
    "const location = { assign() {} }; location.assign('/x')",
    'location.assign(url)',
    "let u = '/x'; u = 'https://a.b'; location.href = u",
    "router.push('/home')",
  ].map((code) => ({ code })),
  invalid: [
    "location.assign('/home')",
    "window.location.assign('/home')",
    "window.location.href = '/bunch'",
    'globalThis.location.href = `/bunch/${id}`',
    "location.href = '/a' + id",
    "const next = '/feed'; location.href = next",
    "let u = 'https://a.b'; u = '/x'; location.href = u",
    "location['assign']('/x')",
  ].map((code) => ({ code, errors: [{ messageId: 'relative' }] })),
});
