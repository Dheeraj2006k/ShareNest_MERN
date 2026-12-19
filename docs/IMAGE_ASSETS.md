# Demo catalogue image assets

The 16 images in [client/public/images/items](../client/public/images/items) are original, AI-generated **representative product images**, not photographs of the specific items owned by demo users. They were generated for ShareNest on 2026-12-19 with OpenAI image generation, without product brands, logos, people, or third-party source photos. Four square 2×2 contact sheets were generated and their quadrants were cropped and encoded as 600×600 WebP files at quality 82. The 16 committed files total 302,244 bytes.

[OpenAI's Terms of Use](https://openai.com/policies/terms-of-use/) state that, as between the user and OpenAI and subject to applicable law, the user owns generated output. No third-party stock-photo license or attribution is involved. This is an output-rights statement, not a claim that these images are public-domain or CC0. The illustrations should not be presented as evidence of an item's actual brand, condition, or accessories.

| Demo listing | Category | Local image | Source sheet/quadrant |
| --- | --- | --- | --- |
| Cordless Drill | POWER_TOOLS | cordless-drill.webp | 1 / top left |
| Garden Spade | GARDENING | garden-spade.webp | 1 / top right |
| Pressure Washer | CLEANING | pressure-washer.webp | 1 / bottom left |
| Stand Mixer | KITCHEN | stand-mixer.webp | 1 / bottom right |
| Circular Saw | POWER_TOOLS | circular-saw.webp | 2 / top left |
| Hedge Trimmer | GARDENING | hedge-trimmer.webp | 2 / top right |
| Steam Cleaner | CLEANING | steam-cleaner.webp | 2 / bottom left |
| Camping Stove | OUTDOOR | camping-stove.webp | 2 / bottom right |
| Socket Wrench Set | HAND_TOOLS | socket-wrench-set.webp | 3 / top left |
| Ladder | HOUSEHOLD | ladder.webp | 3 / top right |
| Leaf Blower | GARDENING | leaf-blower.webp | 3 / bottom left |
| Food Processor | KITCHEN | food-processor.webp | 3 / bottom right |
| Electric Sander | POWER_TOOLS | electric-sander.webp | 4 / top left |
| Pruning Shears | GARDENING | pruning-shears.webp | 4 / top right |
| Vacuum Cleaner | CLEANING | vacuum-cleaner.webp | 4 / bottom left |
| Camping Lantern | OUTDOOR | camping-lantern.webp | 4 / bottom right |

Each source sheet used the same prompt structure: "four distinct photorealistic product photographs, exact equal quadrants, no gutters, borders, labels, text, logos, people, or watermarks; each specified object alone, centered and fully visible; natural daylight on a warm off-white studio background." The four groups and quadrant order are listed above. Only optimized WebP crops are committed; generated source sheets are not required to serve the application.

Vite serves these files from its public directory at /images/items/*.webp in development. The production build copies them into client/dist, which Express serves from the same paths. The API accepts those exact local WebP paths or valid HTTPS image URLs; arbitrary local paths, HTTP URLs, and traversal are rejected.
