import { createOmniCourseApp } from './app.js';
import { reloadOnPreloadError } from './router.js';

window.addEventListener('vite:preloadError', (event) => reloadOnPreloadError(event));

createOmniCourseApp().mount('#app');
