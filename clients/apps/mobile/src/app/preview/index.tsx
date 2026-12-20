import type { ComponentType } from 'react';

// `require` inside a __DEV__ check keeps the sample data out of release builds.
const Screen: ComponentType = __DEV__ ? (require('../../preview/Inventory') as { default: ComponentType }).default : () => null;

export default Screen;
