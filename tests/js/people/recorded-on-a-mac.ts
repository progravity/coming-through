// Node leaves ** to the operating system's math library, and macOS now and then rounds the last bit differently from Linux on the
// same processor. The recordings of people's shapes and movement were made on Macs, so only a Mac can match them.

/** Options for a test that needs a Mac. CI runs these tests on one. */
export const RECORDED_ON_A_MAC = { skip: process.platform === 'darwin' ? false : 'macOS rounds ** differently, so this is checked on a Mac' };
