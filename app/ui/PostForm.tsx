/** The hidden field every form carries its token in. */
export const FORM_TOKEN_FIELD = "form_token";

/**
 * A form that changes something (A10): always a POST, always carrying the form token, which the request middleware
 * checks before any action runs. Every such form on every page is this component. Without `action` it posts to the
 * page's own address, query included.
 */
export function PostForm({ formToken, action, children }: { formToken: string; action?: string; children: React.ReactNode }) {
  return (
    <form method="post" action={action}>
      <input type="hidden" name={FORM_TOKEN_FIELD} value={formToken} />
      {children}
    </form>
  );
}
