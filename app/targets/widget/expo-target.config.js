/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'widget',
  name: 'KemChoWidget',
  displayName: 'Mishti Vaat',
  icon: '../../assets/icon.png',
  deploymentTarget: '17.0',
  colors: {
    $widgetBackground: { light: '#FBF5EC', dark: '#241A2C' },
    $accent: { light: '#C8283D', dark: '#F3586C' },
    Ink: { light: '#2B1B2E', dark: '#F7EEE6' },
    Muted: { light: '#7D6B74', dark: '#B7A6B3' },
    Gujarati: { light: '#B87405', dark: '#F7C766' },
    Bengali: { light: '#C8283D', dark: '#FF7C8D' },
  },
  entitlements: {
    'com.apple.security.application-groups': config.ios.entitlements['com.apple.security.application-groups'],
  },
});
