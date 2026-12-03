// Checks the 4.16336.0 turn timeline graph (scripts/extract-cowork-timeline-v4.mjs -> src/generated/cowork-timeline-v4)
// byte for byte, with its reviewed pins (cds-core manifest, root, inner and adapter declarations, adapter module, linked areas).
import { extractCoworkTimelineV4 } from './extract-cowork-timeline-v4.mjs';
await extractCoworkTimelineV4({ check: true });
