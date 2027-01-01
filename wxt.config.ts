import { defineConfig } from 'wxt';
import path from 'node:path';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],

  // Source directory
  srcDir: 'src',
  // output directory
  outDir: 'dist',

  // import alias for src directory
  alias: {
    '@': path.resolve(__dirname, 'src'),
  },

  // manifest configuration
  manifest: () => ({
    name: 'SmartForm Auto Filler',
    short_name: 'SmartForm',
    version: '2.0.0',
    description:
      'Privacy-first AI form filler with multi-profile switching, GrabMail temp email inbox, OpenRouter free models, and local BYOK endpoints.',
    permissions: [
      'storage',
      'tabs',
      'contextMenus',
      'scripting',
      'activeTab',
    ],
    author: 'Dhiraj Arya',
    homepage_url: 'https://github.com/dhirajaryaa/smartform',
    host_permissions: ['<all_urls>'],
    browser_specific_settings: {
      gecko: {
        id: 'smartform@dhirajarya.dev',
        data_collection_permissions: {
          required: ['personalCommunications'],
        },
      },
    },
  }),
});
