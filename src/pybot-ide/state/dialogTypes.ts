export type IdeDialog =
  | { readonly kind: 'rename'; readonly draft: string }
  | { readonly kind: 'import'; readonly problem: string | null }
  | { readonly kind: 'forkSave'; readonly problem: string | null }
  | { readonly kind: 'closeTab'; readonly id: string };
