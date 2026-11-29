const {execFileSync} = require('node:child_process');
const path = require('node:path');

const compiler = path.join(process.env.WINDIR || 'C:\\Windows',
  'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
const helper = path.join(__dirname, '..', 'helper');
execFileSync(compiler, [
  '/nologo', '/optimize', '/target:exe',
  '/out:' + path.join(helper, 'snejinka-helper.exe'),
  path.join(helper, 'helper.cs')
], {stdio: 'inherit'});
