const {execFileSync} = require('node:child_process');
const path = require('node:path');

const netDir = path.join(process.env.WINDIR || 'C:\\Windows',
  'Microsoft.NET', 'Framework64', 'v4.0.30319');
const compiler = path.join(netDir, 'csc.exe');
const wpfDir = path.join(netDir, 'WPF');
const helper = path.join(__dirname, '..', 'helper');

execFileSync(compiler, [
  '/nologo', '/optimize', '/target:exe',
  '/r:' + path.join(wpfDir, 'WindowsBase.dll'),
  '/r:' + path.join(wpfDir, 'UIAutomationClient.dll'),
  '/r:' + path.join(wpfDir, 'UIAutomationTypes.dll'),
  '/out:' + path.join(helper, 'snejinka-helper.exe'),
  path.join(helper, 'helper.cs')
], {stdio: 'inherit'});
