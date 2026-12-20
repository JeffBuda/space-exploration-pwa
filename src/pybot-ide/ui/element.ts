import type { JSX } from 'react';

/** A rendered element is immutable, so components return it readonly (QUALITY.md, immutability rule). */
export type IdeElement = Readonly<JSX.Element>;
