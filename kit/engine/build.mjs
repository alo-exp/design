// Builds a project site into a static folder. Interface frozen in plan step 1; implemented in step 3.
//
//   build({ siteDir, siteUrl, outDir, contentDir, externalRoot }) -> Promise<{ outDir, root, base, version, pages, config }>
//
// All options are optional. siteDir defaults to the working directory (it holds site.config.yaml),
// siteUrl to $SITE_URL and then the configured url, outDir to <siteDir>/dist, contentDir to
// <siteDir>/content, and externalRoot (the repository root external doc sources are read from) to the
// repository root when contentDir is the default, otherwise none.
export async function build(options = {}) { // eslint-disable-line no-unused-vars
  throw new Error('build() is implemented in plan step 3');
}
