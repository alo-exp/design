// The shared unit checks a site runs in its own `npm test`. Interface frozen in plan step 1.
//
//   unitSuite({ siteDir, describe, test, before }) -> void     (registers node:test tests)
export function unitSuite(options) { // eslint-disable-line no-unused-vars
  throw new Error('unitSuite() is implemented in plan step 3');
}
