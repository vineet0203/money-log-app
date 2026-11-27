import type { TextStyle } from 'react-native';

// iOS single-line TextInputs clip the bottom of the text (descenders such as
// "p", "g", "y") when a fixed lineHeight from a text-* utility class is applied.
// Clearing lineHeight lets iOS size and center the text naturally.
export const inputBaseStyle: TextStyle = {
  lineHeight: undefined,
};

// For inputs that fill a fixed-height row (flex-1 + zero padding): let the input
// take the full row height so the text is vertically centered and never clipped.
export const inputFillStyle: TextStyle = {
  lineHeight: undefined,
  height: '100%',
  paddingVertical: 0,
};
