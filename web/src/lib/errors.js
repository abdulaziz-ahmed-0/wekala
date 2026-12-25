/**
 * The words for a failed action.
 *
 * The API's own message when it sent one, and the shop's own line for the one failure that
 * never reaches the API: the network. Toasts use this so every error says the same thing in
 * the visitor's language instead of leaking "network" from the client.
 */
export function errorText(err, t) {
  if (!err) return t('error.generic');
  if (err.status === 0) return t('error.network');
  return err.message || t('error.generic');
}
