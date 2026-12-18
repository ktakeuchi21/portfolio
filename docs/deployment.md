# Portfolio deployment

- Source: [ktakeuchi21/portfolio](https://github.com/ktakeuchi21/portfolio), public repository.
- Publishing branch: `main`.
- Hosting: GitHub Pages, using the **Validate and deploy portfolio** Actions workflow.
- Primary domain: `kaitakeuchi.com`.
- Alternate address: `www.kaitakeuchi.com`, pointing to GitHub Pages for its automatic redirect to the primary domain.
- Registrar and authoritative DNS: Cloudflare.
- Domain ownership: verified in the `ktakeuchi21` GitHub account.

## DNS configuration

| Type | Name | Value | Proxy |
| --- | --- | --- | --- |
| A | `@` | `185.199.108.153` | Proxied |
| A | `@` | `185.199.109.153` | Proxied |
| A | `@` | `185.199.110.153` | Proxied |
| A | `@` | `185.199.111.153` | Proxied |
| CNAME | `www` | `ktakeuchi21.github.io` | Proxied |
| TXT | `_github-pages-challenge-ktakeuchi21` | GitHub's verification value, retained in Cloudflare | DNS only |

The proxied website records use Cloudflare's automatic TTL. Public DNS answers contain Cloudflare edge addresses. Keep the verification TXT record to preserve GitHub's domain ownership protection. No email hosting or email-routing records were configured.

## Verification status

On November 27, 2026, all five website DNS records were switched to Cloudflare proxying. GitHub Pages continues to host the portfolio. Public DNS checks confirmed Cloudflare addresses for the apex and `www`. The apex returns HTTP 200 through Cloudflare, and `www` returns a 301 redirect to the apex. HTTP requests redirect to HTTPS.

GitHub issued a certificate for both `kaitakeuchi.com` and `www.kaitakeuchi.com`, and GitHub's HTTPS enforcement is enabled. Cloudflare's Universal SSL certificate is active, and Full (Strict) mode validates GitHub's origin certificate. Public HTTPS checks passed with certificate validation enabled.

## Cloudflare security settings

Configured and verified on November 27, 2026.

| Setting | Value |
| --- | --- |
| SSL/TLS encryption | Full (Strict) |
| Always Use HTTPS | On |
| HSTS | On, `max-age=2592000` (one month) |
| HSTS includeSubDomains | Off |
| HSTS preload | Off |
| X-Content-Type-Options | `nosniff` |
| Bot Fight Mode | On |
| AI Labyrinth | On |
| Managed security.txt | On |

Cloudflare serves `https://kaitakeuchi.com/.well-known/security.txt` with the public LinkedIn contact already used by the portfolio, preferred language `en`, and expiry `2027-11-20T12:00:00Z`. Refresh its expiry in Cloudflare Security Settings before that date. The managed file is served at the edge.

Live checks covered the homepage, Work, Projects, About, the social preview image, the security.txt file, and both hostnames' redirects and HSTS headers. Maintain valid HTTPS when changing hosting or DNS so returning browsers can satisfy the cached HSTS policy.

## Updating the site

Push validated changes to `main` and confirm the Actions run completes successfully. The workflow derives the site origin and base path from the repository's actual Pages settings. Local builds do not assume the production origin.

GitHub Pages manages the TLS certificate. If the domain or HTTPS setting changes, run the workflow again so generated canonical and social URLs use the current origin. With a custom Actions workflow, GitHub's Pages settings are authoritative; a source `CNAME` file is not required.

## Analytics configuration

The repository variable `PUBLIC_UMAMI_WEBSITE_ID` points to the portfolio's dedicated Umami website entry. The Pages workflow injects it at build time; changing the variable requires a new deployment. Removing it and redeploying disables collection. This is a public tracking identifier, not an account credential.

On September 22, 2026, the owner explicitly approved retiring Pathway's analytics and deleting its history to free the Hobby slot. The new portfolio entry uses a different ID so the old application tracker cannot contribute to the portfolio dashboard. The Pathway application itself was not changed. Dashboard access remains private; no sharing link, paid upgrade, replay, or heatmap feature was enabled.

Reference: [GitHub Pages HTTPS setup](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https).


## Applied AI in Healthcare

The course lives at [kaitakeuchi.com/applied-ai-course/](https://kaitakeuchi.com/applied-ai-course/). Its public build is checked into `public/applied-ai-course/`. Refresh those files from the course project when publishing a new edition. The standard Pages workflow verifies the links and serves both course formats. Course traffic uses the course’s own PostHog project.


## Pathway app and case study

`/projects/pathway/` is the interactive Pathway app route. The [Pathway Worker](https://github.com/ktakeuchi21/case-resolution-agent/blob/main/hosting/cloudflare-chat.md) serves the frontend and chat API directly on Cloudflare and connects to Supabase through Hyperdrive. Use the trailing slash in all demo links. Keep the Worker limited to the two HTTPS patterns `kaitakeuchi.com/projects/pathway` and `kaitakeuchi.com/projects/pathway/*` so the rest of the portfolio and project notes stay on GitHub Pages.

The portfolio retains the Pathway case study at `/project-notes/pathway/`. The project card offers separate **Case study** and **Live demo** links. The instructor page and the NovaOS demo link use the same live app. The static Pages fallback links to the case study and all projects when the Worker is unavailable. It never routes visitors to the retired Render URL or redirects to itself.

Publish the portfolio and the Pathway Worker as separate releases. After both are active, verify the interactive app, a scenario, the case-study route, and an unrelated portfolio page. The portfolio build checks both routes, their links, and the fallback’s metadata.

## Microsoft Clarity setup

Create or choose the owner’s Clarity project for `https://kaitakeuchi.com`. Keep the dashboard private. The portfolio itself requires recording permission before loading Clarity. Keep standard project cookies enabled for consented multi-page sessions, with Balanced content masking and bot detection enabled. Do not connect Microsoft Advertising.

Set the public repository variable `PUBLIC_CLARITY_PROJECT_ID` to the project ID and deploy the validated site. The project ID is not a credential. Leave it blank to keep Clarity disabled. The portfolio asks for recording permission and sends ConsentV2 with advertising storage denied. `/privacy/` contains the disclosure and preference controls.

Before reporting collection as live, verify that a visit before consent sends no Clarity request, an allowed controlled visit appears in the owner’s dashboard, and declining or revoking permission prevents further recording. Do not send automated test visits to the production project.

The portfolio project is `zpjom6728p`, named **Kai Takeuchi Portfolio**. The public build variable uses that ID. Neither Microsoft Ads nor Google Ads is connected.
