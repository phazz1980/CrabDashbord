#!/usr/bin/env node
/* Static schema exporter for CrabDashbord (widgets, pageProps, viewModes, grid).
 * Usage:
 *   node tools/export-manifests.js              -> writes ./dashboard.manifest.json
 *   node tools/export-manifests.js --stdout     -> prints JSON to stdout
 *   node tools/export-manifests.js --out <file> -> writes JSON to <file>
 */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var root = path.resolve(__dirname, '..');
var coreCode = fs.readFileSync(path.join(root, 'src', 'core.js'), 'utf8');
var widgetsCode = fs.readFileSync(path.join(root, 'src', 'widgets.js'), 'utf8');

var sandbox = {
  console: console,
  Math: Math,
  JSON: JSON,
  Object: Object,
  Array: Array,
  String: String,
  Number: Number,
  Boolean: Boolean,
  Date: Date,
  RegExp: RegExp,
  Error: Error,
  isFinite: isFinite,
  parseInt: parseInt,
  parseFloat: parseFloat
};
sandbox.globalThis = sandbox;
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(coreCode, sandbox, { filename: 'src/core.js' });
vm.runInContext(widgetsCode, sandbox, { filename: 'src/widgets.js' });

var schema = sandbox.CL.getSchema();
var json = JSON.stringify(schema, null, 2) + '\n';

var args = process.argv.slice(2);
if (args.indexOf('--stdout') >= 0) {
  process.stdout.write(json);
} else {
  var outIdx = args.indexOf('--out');
  var outPath = outIdx >= 0 && args[outIdx + 1]
    ? path.resolve(process.cwd(), args[outIdx + 1])
    : path.join(root, 'dashboard.manifest.json');
  fs.writeFileSync(outPath, json, 'utf8');
  console.log(
    'Exported schema v' + schema.apiVersion +
    ' (' + schema.widgets.length + ' widgets, ' +
    schema.pageProps.length + ' pageProps, ' +
    schema.viewModes.length + ' viewModes) -> ' + outPath
  );
}
