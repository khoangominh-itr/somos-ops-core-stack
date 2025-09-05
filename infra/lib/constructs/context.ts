import { App } from './App.js';

const AppContext = (() => {
  let app: App | undefined;

  return {
    set(input: App) {
      app = input;
    },
    get current() {
      return app;
    },
  };
})();

export function provideApp(app: App) {
  AppContext.set(app);
}
