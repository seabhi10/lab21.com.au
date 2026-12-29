# Lab21

This is the public site for [lab21.com.au](https://lab21.com.au). Lab21 designs websites for small businesses.

The homepage is a studio page with Services, Craft, Process, Questions and an enquiry form. Earlier Lab21 pages for About, Products and Brainy now redirect to the same paths on [abhishekjoseph.com](https://abhishekjoseph.com). Those redirects are HTML pages for the current GitHub Pages host, and `_redirects` is included for a later Cloudflare Pages host. `/fusion-corner/` is unchanged.

The enquiry form posts to the Worker in `worker/`. That Worker is deployed at `https://lab21-enquiry.abhishek-joseph.workers.dev/`. The form `action` and `data-endpoint` use that live URL; it is no longer a placeholder. `/privacy/` explains how enquiry details are used.

This repository change does not publish the site, switch DNS, deploy the Worker again, or change hosting.
