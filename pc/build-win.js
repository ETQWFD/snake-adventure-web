/*
 * 一键打包 Windows 64 位电脑版：
 *   把网页资源（index.html / css / js）与电脑版源码合并到临时目录，再调用 electron-packager 生成 EXE。
 * 用法：cd pc && npm install --ignore-scripts && node build-win.js
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const pcDir = __dirname;
const webDir = path.resolve(pcDir, '..');
const outDir = path.join(pcDir, 'dist');
const stage = path.join(pcDir, '.stage');

fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });

for (const f of ['index.html', 'css', 'js']) {
  fs.cpSync(path.join(webDir, f), path.join(stage, f), { recursive: true });
}
fs.copyFileSync(path.join(pcDir, 'main.js'), path.join(stage, 'main.js'));
fs.copyFileSync(path.join(pcDir, 'server.js'), path.join(stage, 'server.js'));

const pkg = JSON.parse(fs.readFileSync(path.join(pcDir, 'package.json'), 'utf8'));
pkg.main = 'main.js';
delete pkg.devDependencies;
delete pkg.scripts;
fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify(pkg, null, 2));

fs.mkdirSync(path.join(stage, 'node_modules'), { recursive: true });
fs.cpSync(path.join(pcDir, 'node_modules', 'ws'), path.join(stage, 'node_modules', 'ws'), { recursive: true });

const packager = path.join(pcDir, 'node_modules', '@electron', 'packager', 'bin', 'electron-packager.js');
const electronVersion = require(path.join(pcDir, 'node_modules', 'electron', 'package.json')).version;

execFileSync(process.execPath, [
  packager, stage, '贪吃蛇冒险之旅',
  '--platform=win32', '--arch=x64',
  '--out=' + outDir, '--overwrite', '--asar', '--prune=true',
  '--electron-version=' + electronVersion,
  '--win32metadata.ProductName=贪吃蛇冒险之旅',
  '--win32metadata.FileDescription=贪吃蛇冒险之旅 电脑版',
  '--win32metadata.CompanyName=ETQWFD',
], { stdio: 'inherit', cwd: pcDir });

fs.rmSync(stage, { recursive: true, force: true });
console.log('打包完成：' + path.join(outDir, '贪吃蛇冒险之旅-win32-x64'));
