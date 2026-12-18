import * as expressions from './exprBuilders';
import * as statements from './stmtBuilders';

/** The node builders the generated grammar calls through `options.build` (grammar/pybot.peggy). */
export const BUILD = Object.freeze({ ...expressions, ...statements });
