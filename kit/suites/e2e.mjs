// The shared browser checks a site runs in its own `npm run test:browser`. Interface frozen in plan step 1.
//
//   e2eSuite({ test, expect, siteDir }) -> void     (registers Playwright tests; `test` and `expect` are injected)
export function e2eSuite(options) { // eslint-disable-line no-unused-vars
  throw new Error('e2eSuite() is implemented in a later plan step');
}
