import type { StorybookConfig } from '@storybook/react-vite';
import type { PluginOption } from 'vite';

/** Drops vite-plugin-pwa (nested arrays included): Storybook is not an installable app. */
function withoutPwaPlugins(plugins: PluginOption[] | undefined): PluginOption[] {
  return (plugins ?? []).flatMap((plugin): PluginOption[] => {
    if (Array.isArray(plugin)) return withoutPwaPlugins(plugin);
    const name = plugin && typeof plugin === 'object' && 'name' in plugin ? plugin.name : '';
    return name.startsWith('vite-plugin-pwa') ? [] : [plugin];
  });
}

const config: StorybookConfig = {
  stories: ['../src/**/*.mdx', '../src/**/*.stories.@(js|jsx|mjs|ts|tsx)'],
  // Actions, interactions and viewport are built into Storybook core since v9.
  addons: ['@storybook/addon-a11y', '@storybook/addon-docs', '@storybook/addon-links'],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  docs: {
    autodocs: 'tag',
  },
  staticDirs: [],
  viteFinal: (viteConfig) => ({ ...viteConfig, plugins: withoutPwaPlugins(viteConfig.plugins) }),
};

export default config;
