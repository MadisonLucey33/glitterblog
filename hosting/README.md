# Moderated diary comments

Place `api/comments.js` at the root of the GitHub project alongside `public/` and `vercel.json`. It is a server function. Keep it outside the public directory. The static blog remains independently deployable. Use `/api/comments/` with the website's trailing-slash configuration. Verify both GET and POST on a preview.

## Connect Hygraph

1. In Hygraph Studio, open the intended project and environment. Confirm the original Post and Comment models still exist. This handler expects a unique Post.slug string and Comment.name, email, comment, post (single Post relation), id, and createdAt.
2. Review Public API permissions before enabling comments. Disable unauthenticated reads and writes on Comment, including draft data. A public read rule could otherwise expose email addresses directly through the old GraphQL endpoint. Check any other client integrations before changing permissions. The restored static blog reads through the server function. Ensure no workflow automatically publishes comments.
3. Copy the Content API endpoint from Project Settings > Access > Endpoints. Create a dedicated permanent auth token with minimum rights to read published posts and comments, create a draft Comment and link it to an existing Post. Use the same environment. No publish, update or delete rights are needed. Keep the token private.
4. In Vercel project settings, add server environment variables `HYGRAPH_ENDPOINT` and `HYGRAPH_TOKEN`. If a prior integration already provides `NEXT_PUBLIC_GRAPHCMS_ENDPOINT` and `GRAPHCMS_TOKEN`, the handler accepts those when the new values are absent. Never prefix a token with NEXT_PUBLIC or place it in GitHub. Use preview secrets only for trusted code. Use a nonproduction Hygraph environment for testing when available. Redeploy the preview after adding variables.
5. Visit a matching Hygraph post's comment section. Submit a short test note. Confirm a new draft in Hygraph Studio under Content > Comment. A successful draft submission never publishes it. Review text for personal information and consent before publishing. Once approved, publish through Studio and refresh the post after cache propagation. Only approved replies are fetched. Posts created exclusively in the local editor need a corresponding published Hygraph Post with the same slug for the comment feature.
6. Configure the production variables and repeat the check when ready. The 12 original archived slugs are blog-1 through blog-12. Controls for anonymous visitors should explain that the name and comment may be published after review, and the email goes privately to the blog owner via Hygraph.

## Function contract

- GET `/api/comments/?slug=blog-1` yields enabled, comments and hasMore. Each item contains id, first name in name, comment, and createdAt. Supply `&skip=100`, then 200, etc. when hasMore is true. Redact email addresses the reader accidentally enters into the comment. Render strings with React's normal text escaping. Preserve existing archived comments when the service is unavailable. Deduplicate local copies when including the live response. A GET with no slug only checks local configuration.
- POST same-origin JSON with post (or slug), name, email, comment and a hidden blank _gotcha field. Only HTTP 201 with ok true confirms creation. The browser should preserve unsent fields on error. Limit name to 60, email to 250 and comment to 3000 characters. The request timeout should allow at least 13 seconds for both upstream operations.
- Throttling is per warm function instance and is best effort. It is not global abuse protection. Apply provider rate controls if the public endpoint receives high abuse. The handler neither records IP addresses in Hygraph nor forwards them to Hygraph. Infrastructure providers may maintain access logs. Never display raw service errors on a public page.

## Local checks

Run `node --test comments.test.cjs` from a private folder containing this file and the api subfolder. Tests use mocked fetch exclusively. They do not confirm live token access or the deployed project's schema.

## Documentation

- https://hygraph.com/docs/api-reference/basics/authorization
- https://hygraph.com/docs/api-reference/basics/caching
- https://hygraph.com/docs/getting-started/tutorial/tutorial-content-stages

Email is optional for readers. A blank or omitted address is stored as an empty string for compatibility with the original GraphCMS String! input. If the project enforces a nonempty email pattern, adjust the Comment email validation to permit an empty string.
