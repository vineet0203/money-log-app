// Xcode 27 only supports iOS deployment targets 15.0+, but some pods still declare
// older ones (9.0 - 13.4) and fail to build. Raise every pod target to a minimum.
// Re-applied on every `expo prebuild`, so it survives `--clean`.
const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const MARKER = '# [withPodsMinDeploymentTarget]';
const MIN_TARGET = '15.1';

const SNIPPET = `
    ${MARKER}
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |bc|
        current = bc.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
        if current.nil? || Gem::Version.new(current) < Gem::Version.new('${MIN_TARGET}')
          bc.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '${MIN_TARGET}'
        end
      end
    end
`;

module.exports = function withPodsMinDeploymentTarget(config) {
  return withDangerousMod(config, [
    'ios',
    async (c) => {
      const file = path.join(c.modRequest.platformProjectRoot, 'Podfile');
      let src = fs.readFileSync(file, 'utf8');
      if (src.includes(MARKER)) return c;
      const re = /(react_native_post_install\([\s\S]*?\n\s*\)\n)/;
      if (!re.test(src)) {
        throw new Error('withPodsMinDeploymentTarget: react_native_post_install block not found');
      }
      src = src.replace(re, `$1${SNIPPET}`);
      fs.writeFileSync(file, src);
      return c;
    },
  ]);
};
