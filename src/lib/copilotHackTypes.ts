/** Whole-line hacked-bot commands: the d100 breach of a freighter, reads of the bots the player hacked, and orders on them. */
export type HackCommand =
  | { readonly kind: 'hack_breach' }
  | { readonly kind: 'hack_script' }
  | { readonly kind: 'hack_copy_script' }
  | { readonly kind: 'hack_disable' }
  | { readonly kind: 'hack_swap_account' }
  | { readonly kind: 'hack_skim' }
  | { readonly kind: 'hack_list' }
  | { readonly kind: 'hack_status' }
  | { readonly kind: 'hack_fault' }
  | { readonly kind: 'hack_earnings' }
  | { readonly kind: 'hack_pause' }
  | { readonly kind: 'hack_resume' };
