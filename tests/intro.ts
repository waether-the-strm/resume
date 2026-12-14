/**
 * The opening question (#236) covers the page when it starts at the top, and the tests that look
 * at the page behind it (the blob, the rail, the keys, scene 0) come in by an address with a place
 * in it, as a reader who follows a link does: the page does not ask its question then. The
 * place does not exist, so the page does not scroll.
 */
export const withoutIntro = (path: string): string => `${path}#start`
