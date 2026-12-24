/** Whole-line hacked-bot commands: the d100 breach of a freighter and the orders on the bot it hacked. */
export type HackCommand =
  | { readonly kind: 'hack_breach' }
  | { readonly kind: 'hack_script' }
  | { readonly kind: 'hack_copy_script' }
  | { readonly kind: 'hack_disable' }
  | { readonly kind: 'hack_swap_account' };
