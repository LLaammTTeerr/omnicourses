import type { RouteRecordRaw } from 'vue-router';
import { APP_PAGE } from '../route-meta.js';
import { GENERATOR_MESSAGES } from './generator-messages.js';

export const planRoutes: RouteRecordRaw[] = [
  {
    path: '/plans',
    meta: APP_PAGE,
    children: [
      {
        path: '',
        name: 'plans',
        component: () => import('./PlannerEntry.vue'),
        meta: { menu: { icon: 'columns', label: { vi: 'Lộ trình', en: 'Plans' }, group: 'elec', section: 'main', phoneTab: 2 } },
      },
      { path: 'all', name: 'plan-list', component: () => import('./PlansView.vue') },
      {
        path: 'generate',
        name: 'plan-generate',
        component: () => import('./GeneratePlanView.vue'),
        meta: { menu: { icon: 'flag', label: { vi: GENERATOR_MESSAGES.vi.menu, en: GENERATOR_MESSAGES.en.menu }, group: 'elec', section: 'main' } },
      },
      { path: ':id', name: 'plan', component: () => import('./PlanEditorView.vue'), props: true },
    ],
  },
];
