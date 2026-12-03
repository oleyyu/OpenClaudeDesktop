// Checks the 4.16336.0 Cowork folder picker graph (scripts/extract-composer-folder-picker-v4.mjs ->
// src/generated/composer-folder-picker-v4) byte for byte, with its reviewed pins (cds-core manifest, root and adapter
// declarations, adapter module, linked graphs).
import { extractFolderPickerV4 } from './extract-composer-folder-picker-v4.mjs';
await extractFolderPickerV4({ check: true });
