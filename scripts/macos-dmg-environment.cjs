const path = require('node:path');

function downloadDmgBuildBundle() {
  const arch = process.arch === 'arm64' ? 'arm64' : 'x86_64';
  const { downloadBuilderToolset } = require('app-builder-lib/out/util/electronGet');
  return downloadBuilderToolset({
    releaseName: 'dmg-builder@1.2.5',
    filenameWithExt: `dmgbuild-bundle-${arch}-75c8a6c.tar.gz`,
    checksums: {
      'dmgbuild-bundle-arm64-75c8a6c.tar.gz': '793404d0c96687e27d5ee40a668d498c92e36a64d6c2906df511031adb33cbeb',
      'dmgbuild-bundle-x86_64-75c8a6c.tar.gz': '1664972f9cc2d6e8fce3b63e42cd30078aff602669c5856939c4519921200433',
    },
  });
}

async function macosDmgEnvironment() {
  const root = process.env.MCR_DMGBUILD_ROOT || await downloadDmgBuildBundle();
  return {
    ...process.env,
    CUSTOM_DMGBUILD_PATH: path.join(__dirname, 'macos-dmgbuild.sh'),
    MCR_DMGBUILD_ROOT: root,
  };
}
module.exports = { macosDmgEnvironment };
