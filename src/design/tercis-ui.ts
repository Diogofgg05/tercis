import tokens from './tercis-ui.tokens.json';
/** Authoritative values for JavaScript consumers; CSS uses generated variables. */
export const tercisUI=tokens;
export const uiColor=(name:keyof typeof tokens.color)=>`var(--tc-color-${name})`;
export const uiDuration={fast:tokens.duration.fast/1000,normal:tokens.duration.normal/1000,slow:tokens.duration.slow/1000};
