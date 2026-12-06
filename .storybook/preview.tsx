import type { Decorator, Preview } from '@storybook/react';
import '../src/index.css';

/**
 * @storybook/addon-viewport 8.x (legacy API) keys the toolbar by plain string ids stored in
 * `globals.viewport` and sizes the canvas iframe from `styles.width/height`. The Storybook 9
 * shape (`{ value, isRotated }` globals, numeric width/height) is silently ignored here,
 * which is why the viewport select used to have no effect.
 */
const MOBILE_VIEWPORT = 'iphone14';

/** Phone frame: only the iPhone viewport gets the 430px column + iOS safe-area insets. */
const withPhoneFrame: Decorator = (Story, context) => {
  const viewport = context.globals.viewport as string | undefined;
  if (viewport && viewport !== MOBILE_VIEWPORT) return <Story />;
  return (
    <div
      style={{
        maxWidth: '430px',
        margin: '0 auto',
        minHeight: '100dvh',
        overflowX: 'hidden',
        paddingTop: 'env(safe-area-inset-top, 44px)',
        paddingBottom: 'env(safe-area-inset-bottom, 34px)',
        paddingLeft: 'env(safe-area-inset-left, 44px)',
        paddingRight: 'env(safe-area-inset-right, 44px)',
      }}
    >
      <Story />
    </div>
  );
};

const preview: Preview = {
  parameters: {
    viewport: {
      viewports: {
        [MOBILE_VIEWPORT]: {
          name: 'iPhone 14',
          styles: { width: '390px', height: '844px' },
          type: 'mobile',
        },
        desktop1440: {
          name: 'Desktop 1440×900',
          styles: { width: '1440px', height: '900px' },
          type: 'desktop',
        },
        desktop1280: {
          name: 'Desktop 1280×800',
          styles: { width: '1280px', height: '800px' },
          type: 'desktop',
        },
      },
      // Stories open on the phone; desktop stories override this with their own default.
      defaultViewport: MOBILE_VIEWPORT,
    },
    backgrounds: {
      default: 'space',
      values: [{ name: 'space', value: 'hsl(var(--background))' }],
    },
    layout: 'fullscreen',
  },
  initialGlobals: {
    viewport: MOBILE_VIEWPORT,
    viewportRotated: false,
  },
  decorators: [withPhoneFrame],
};

export default preview;
