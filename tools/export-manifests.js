/* Exports the widget manifests (type, tag slots, props with defaults, SVG icon) as JSON,
 * so an editor, an MCP server or an AI can build panels without guessing the format.
 *   node tools/export-manifests.js [out.json]   (default: widgets.manifest.json) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = {};
vm.createContext(sandbox);
for (const name of ['core.js', 'widgets.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8'), sandbox, { filename: name });
}
const CL = sandbox.CL;
const out = {
  formatVersion: CL.FORMAT_VERSION,
  columns: CL.COLS,
  rows: CL.ROWS,
  cell: CL.CELL,
  widgets: CL.getManifests(),
};
const file = process.argv[2] || path.join(__dirname, '..', 'widgets.manifest.json');
fs.writeFileSync(file, JSON.stringify(out, null, 2));
console.log('wrote', file, '(' + out.widgets.length + ' widgets)');
