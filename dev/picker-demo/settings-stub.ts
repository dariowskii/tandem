export const selectorOverridesItem = { setValue: async (v: unknown) => { (window as any).__saved = v; console.log('saved', v); } };
