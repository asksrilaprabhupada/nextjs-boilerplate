/**
 * screens.ts — What people really see of a page, in CSS pixels
 *
 * The size of the window without the browser's own bars, on the devices the
 * website is made for. "low laptop" is the owner's own screen.
 */
export const SCREENS = [
  { name: "low laptop", width: 1365, height: 600 },
  { name: "laptop with a big task bar", width: 1280, height: 559 },
  { name: "laptop", width: 1536, height: 730 },
  { name: "MacBook", width: 1440, height: 789 },
  { name: "monitor", width: 1920, height: 945 },
  { name: "monitor, whole screen", width: 1920, height: 1080 },
  { name: "large monitor", width: 2560, height: 1305 },
  { name: "very wide monitor", width: 3440, height: 1305 },
  { name: "4K", width: 3840, height: 2025 },
  { name: "tablet upright", width: 768, height: 954 },
  { name: "tablet sideways", width: 1024, height: 694 },
  { name: "small phone", width: 360, height: 560 },
  { name: "iPhone SE", width: 375, height: 547 },
  { name: "iPhone", width: 390, height: 664 },
  { name: "large phone", width: 440, height: 800 },
  { name: "phone sideways", width: 844, height: 340 },
] as const;
