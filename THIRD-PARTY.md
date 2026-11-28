# Third-party software and demo data

ARKUS News CMS uses Next.js, Payload, React, SQLite through the Payload adapter, Sharp, parse5, Zod, and TinyMCE. The reproducible dependency versions are listed in `package-lock.json`. Each installed dependency retains its publisher's license and notices. The product archive contains project source and does not redistribute installed npm packages or generated editor binaries.

TinyMCE is obtained separately from npm. Consult Tiny's documentation for selecting the GPLv2-or-later or commercial mode and obtaining the commercial license key manager if needed. [TinyMCE license key documentation](https://www.tiny.cloud/docs/tinymce/latest/license-key/)

The eight demo articles are fictional. Their cover illustrations were generated for this package, and the demo feed and import fixtures use reserved example domains. The included ARKUS wordmark and icons are the provided ARKUS branding assets, with a replaceable publication logo in Site Settings. Google, Meta, OpenAI, YouTube, and other integration names identify compatible services.

The three silent News Video demos in `public/demo-videos` use those original illustrations and captions from the fictional articles.

## Demo illustration prompt

The built-in ImageGen tool produced one contact sheet. Its six tiles were exported individually as WebP files in `demo/images`.

> A clean 3 by 2 contact sheet of SIX separate wide landscape editorial news illustrations, all equal size and exactly edge-to-edge, zero gutters and borders. Total wide landscape image with each of the six panels independent. An attractive contemporary editorial screen print style with muted rich mid-century newspaper colors, natural textures and realistic scenes, no typography, letters, watermarks, logos, or dividers. Upper left: people crossing a new pedestrian bridge above a blue urban river, green riverbank, sunny afternoon. Upper center: a compact weather station with solar panels and crops at a rural community farm, golden light. Upper right: artists and a projection wall in a repurposed brick railway depot at dusk. Lower left: customers buying vegetables from stalls at an outdoor produce market, jade and orange colors. Lower center: runners at the beginning of a park trail beside a lake at sunrise. Lower right: rows of bikes in a neighborhood repair workshop, tools and warm lamps. Keep focal subjects centered within each exact grid cell. No bleed between different scenes.
